import "dotenv/config";
import assert from "node:assert/strict";
import { GoogleIndexingService } from "../src/lib/services/googleIndexingService.ts";
import { db } from "../src/lib/db.ts";

async function runTests() {
  console.log("=================================================================");
  console.log("       VEYRAI GOOGLE INDEXING & SEO PIPELINE — TEST SUITE");
  console.log("=================================================================\n");

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      process.stdout.write(`TEST ${total}: ${name}... `);
      await fn();
      passed++;
      console.log("PASSED ✓");
    } catch (err) {
      console.log(`FAILED ✗\n  Error: ${err.message}`);
    }
  }

  // TEST 1: Service Account Configuration
  await test("Google service account credentials configured", async () => {
    assert.equal(GoogleIndexingService.isConfigured(), true, "Credentials should be configured");
    const token = await GoogleIndexingService.getAccessToken();
    assert.ok(token && token.length > 20, "Should obtain valid OAuth2 access token");
  });

  // TEST 2: URL Safety Guard
  await test("Non-job URLs rejected per Google Indexing API policy", async () => {
    const invalidUrl = "https://veyrai.world/about";
    const res = await GoogleIndexingService.notifyUrl(invalidUrl, "URL_UPDATED");
    assert.equal(res.success, false);
    assert.match(res.error, /JobPosting/);
  });

  // TEST 3: Verification & Submission of Active Job
  await test("URL_UPDATED notification confirmed by Google (HTTP 200)", async () => {
    const testUrl = "https://veyrai.world/jobs/uber-backend-engineer-routing-dispatch";
    const res = await GoogleIndexingService.notifyUrl(testUrl, "URL_UPDATED", { skipVerification: true });
    assert.equal(res.success, true);
    assert.equal(res.status, 200);
    assert.ok(res.notifyTime, "Should return notifyTime");
  });

  // TEST 4: Google Notification Status Metadata
  await test("Query notification metadata from Google Indexing API", async () => {
    const testUrl = "https://veyrai.world/jobs/uber-backend-engineer-routing-dispatch";
    const meta = await GoogleIndexingService.getNotificationStatus(testUrl);
    assert.ok(meta, "Should return metadata object");
    assert.equal(meta.url, testUrl);
  });

  // TEST 5: Audit Log Persistence
  await test("Audit logs persisted in PostgreSQL db.adminAuditLog", async () => {
    const logs = await db.adminAuditLog.findMany({
      where: { targetType: "JOB_INDEXING" },
      orderBy: { createdAt: "desc" },
      take: 1,
    });
    assert.ok(logs.length > 0, "Should have at least 1 indexing audit log");
    assert.ok(logs[0].action.startsWith("GOOGLE_INDEXING_"), "Action should start with GOOGLE_INDEXING_");
  });

  // TEST 6: Dynamic Sitemap Alignment (queries the active target environment matching DB, never cross-checks prod sitemap against staging DB)
  await test("Dynamic sitemap aligns with all published jobs in DB", async () => {
    const now = new Date();
    const activeJobsInDb = await db.job.findMany({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        OR: [
          { applicationDeadline: null },
          { applicationDeadline: { gte: now } },
        ],
      },
      select: { slug: true },
    });

    const targetOrigin = (process.env.VEYRA_SITEMAP_TEST_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "https://veyrai.world").replace(/\/$/, "");
    const sitemapRes = await fetch(`${targetOrigin}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();

    let combinedXml = sitemapXml;
    if (sitemapXml.includes("sitemap-jobs.xml")) {
      const jobsSmRes = await fetch(`${targetOrigin}/sitemap-jobs.xml`);
      assert.equal(jobsSmRes.status, 200);
      combinedXml += "\n" + (await jobsSmRes.text());
    }

    for (const job of activeJobsInDb) {
      const expectedUrl = `https://veyrai.world/jobs/${job.slug}`;
      const stagingUrl = `${targetOrigin}/jobs/${job.slug}`;
      assert.ok(
        combinedXml.includes(expectedUrl) || combinedXml.includes(stagingUrl),
        `Sitemap must contain ${expectedUrl}`
      );
    }
  });

  console.log("\n=================================================================");
  console.log(`TEST SUMMARY: ${passed}/${total} tests passed.`);
  console.log("=================================================================\n");

  if (passed === total) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error("Test runner crashed:", err);
  process.exit(1);
});
