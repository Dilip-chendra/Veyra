import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import crypto from "node:crypto";
import path from "node:path";

const { db } = await import("../src/lib/db.ts");
const { createSessionToken, hashPassword } = await import("../src/lib/auth.ts");
const { SessionSecurityService } = await import("../src/lib/services/sessionSecurityService.ts");
const { JobService } = await import("../src/lib/services/jobService.ts");
const {
  getRecentJobCacheInvalidations,
  isJobAcceptingApplications,
  isJobDeletedRecord,
  isJobPublicDetailVisible,
} = await import("../src/lib/services/jobCacheService.ts");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
  });
}

async function waitForServer(baseUrl, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/robots.txt`);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Next.js server at ${baseUrl} did not become ready within ${timeoutMs}ms`);
}

function startNextServer(port) {
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      AUTH_SECRET: process.env.AUTH_SECRET || "",
      DATABASE_URL: process.env.DATABASE_URL || "",
      DIRECT_URL: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
      VEYRA_TEST_NEON_FETCH: process.env.VEYRA_TEST_NEON_FETCH || "",
      SKIP_DB_ENSURE_SCHEMA: "true",
      NODE_ENV: "production",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let logs = "";
  child.stdout?.on("data", (d) => {
    logs += d.toString();
  });
  child.stderr?.on("data", (d) => {
    logs += d.toString();
  });

  return {
    child,
    getLogs: () => logs,
    stop: async () => {
      if (child.killed || child.exitCode !== null) return;
      child.kill("SIGTERM");
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {}
          resolve();
        }, 4000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    },
  };
}

test("Job Deletion, Public URL HTTP 404 Invalidation, Cache Consistency & Restart Persistence (TESTS 1-10)", async (t) => {
  const founderUser = await db.user.findFirst({
    where: { email: "dilip.madagari@gmail.com" },
    select: { id: true, email: true, name: true, role: true },
  });
  assert.ok(founderUser, "Founder admin user must exist in DB");

  let company = await db.company.findFirst({ orderBy: { createdAt: "asc" } });
  let category = await db.jobCategory.findFirst({ orderBy: { order: "asc" } });
  let createdTempCompanyId = null;
  let createdTempCategoryId = null;
  if (!company) {
    company = await db.company.create({
      data: { name: "Synthetic Deletion Audit Corp", slug: `syn-del-co-${Date.now()}` },
    });
    createdTempCompanyId = company.id;
  }
  if (!category) {
    category = await db.jobCategory.create({
      data: { name: "Engineering", slug: `syn-del-cat-${Date.now()}`, order: 99 },
    });
    createdTempCategoryId = category.id;
  }
  assert.ok(company && category, "Seeded or synthetic company and jobCategory must exist");

  const runSuffix = crypto.randomBytes(4).toString("hex");
  const testEmail = `job_security_tester_${runSuffix}@example.com`;
  const candidateUser = await db.user.create({
    data: {
      email: testEmail,
      name: "Unauthorized Candidate Tester",
      passwordHash: await hashPassword("TestPass123!"),
      role: "CANDIDATE",
      emailVerified: new Date(),
    },
  });

  const adminToken = await createSessionToken({
    userId: founderUser.id,
    email: founderUser.email,
    name: founderUser.name || "Founder",
    role: "ADMIN",
  });
  await SessionSecurityService.registerSession({ userId: founderUser.id, token: adminToken });
  const adminTokenHash = SessionSecurityService.hashSessionToken(adminToken);

  const candidateToken = await createSessionToken({
    userId: candidateUser.id,
    email: candidateUser.email,
    name: candidateUser.name,
    role: "CANDIDATE",
  });
  await SessionSecurityService.registerSession({ userId: candidateUser.id, token: candidateToken });

  const adminCookie = `veyra_session=${adminToken}`;
  const candidateCookie = `veyra_session=${candidateToken}`;

  const createdJobIds = [];
  const createdSlugs = [];
  let server = null;
  let server2 = null;

  try {
    const port1 = await getFreePort();
    const baseUrl1 = `http://127.0.0.1:${port1}`;
    server = startNextServer(port1);
    await waitForServer(baseUrl1);

    // =========================================================================
    // TEST 1: Publish a job -> appears in listings, search, sitemap & URL works
    // =========================================================================
    const uniqueTitle = `Principal Quantum Reliability Engineer ${runSuffix}`;
    const secretReferralNote = `CONFIDENTIAL_REFERRAL_CODE_${runSuffix}`;
    const createRes = await fetch(`${baseUrl1}/api/admin/jobs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: adminCookie,
      },
      body: JSON.stringify({
        title: uniqueTitle,
        companyId: company.id,
        categoryId: category.id,
        location: "Bengaluru, India",
        workMode: "REMOTE",
        employmentType: "FULL_TIME",
        experienceLevel: "THREE_TO_FIVE",
        aboutRole: `Design zero-downtime distributed verification pipelines ${runSuffix}.`,
        applicationType: "EXTERNAL",
        applicationUrl: "https://example.com/careers/apply",
        applicationEmail: `hiring-${runSuffix}@example.com`,
        hasReferral: true,
        referralNote: secretReferralNote,
        status: "PUBLISHED",
      }),
    });
    assert.equal(createRes.status, 200, "Admin job creation must succeed");
    const createJson = await createRes.json();
    assert.equal(createJson.success, true);
    const job1 = createJson.job;
    createdJobIds.push(job1.id);
    createdSlugs.push(job1.slug);

    const listRes1 = await fetch(`${baseUrl1}/api/jobs?search=${encodeURIComponent(uniqueTitle)}`);
    assert.equal(listRes1.status, 200);
    const listJson1 = await listRes1.json();
    assert.ok(listJson1.jobs.some((j) => j.id === job1.id), "TEST 1: Published job must appear in public search/listings");

    const detailApi1 = await fetch(`${baseUrl1}/api/jobs/${job1.slug}`);
    assert.equal(detailApi1.status, 200, "TEST 1: Public job detail API must return 200 for published job");
    const detailPage1 = await fetch(`${baseUrl1}/jobs/${job1.slug}`);
    assert.equal(detailPage1.status, 200, "TEST 1: Public job page must return 200 for published job");
    const detailHtml1 = await detailPage1.text();
    assert.ok(detailHtml1.includes(uniqueTitle), "TEST 1: Public job HTML must render job title");

    // Verify status-specific behavior for PAUSED before deletion
    const pauseRes = await fetch(`${baseUrl1}/api/admin/jobs/${job1.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ status: "PAUSED" }),
    });
    assert.equal(pauseRes.status, 200);
    const pausedPage = await fetch(`${baseUrl1}/jobs/${job1.slug}`);
    assert.equal(pausedPage.status, 200);
    const pausedHtml = await pausedPage.text();
    assert.ok(pausedHtml.includes("Applications Paused"), "Paused job must display Applications Paused state");
    assert.ok(!pausedHtml.includes('"@type":"JobPosting"'), "Paused job must omit JobPosting JSON-LD");
    const pausedApplyRes = await fetch(`${baseUrl1}/api/jobs/${job1.slug}/apply`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: candidateCookie },
      body: JSON.stringify({ status: "APPLIED" }),
    });
    assert.equal(pausedApplyRes.status, 409, "Paused job must reject application submissions");

    // Re-publish cleanly before deletion tests
    const republishRes = await fetch(`${baseUrl1}/api/admin/jobs/${job1.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ status: "PUBLISHED" }),
    });
    assert.equal(republishRes.status, 200);

    // Also test TEST 7 BEFORE deletion: Unauthorized candidate attempt -> HTTP 403
    const unauthCandRes = await fetch(`${baseUrl1}/api/admin/jobs/${job1.id}`, {
      method: "DELETE",
      headers: { Cookie: candidateCookie },
    });
    assert.equal(unauthCandRes.status, 403, "TEST 7: Unauthorized user delete attempt must return HTTP 403");
    const noAuthRes = await fetch(`${baseUrl1}/api/admin/jobs/${job1.id}`, {
      method: "DELETE",
    });
    assert.equal(noAuthRes.status, 401, "TEST 7: Unauthenticated delete attempt must return HTTP 401");

    // Verify job remained PUBLISHED after failed unauthorized attempts
    const stillLiveRes = await fetch(`${baseUrl1}/api/jobs/${job1.slug}`);
    assert.equal(stillLiveRes.status, 200, "Job must remain live after rejected unauthorized delete");

    // =========================================================================
    // TEST 2: Delete the job -> disappears from every public listing & dashboard
    // =========================================================================
    const deleteRes = await fetch(`${baseUrl1}/api/admin/jobs/${job1.id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(deleteRes.status, 200, "TEST 2: Authorized admin delete must succeed");
    const deleteJson = await deleteRes.json();
    assert.equal(deleteJson.success, true);

    const adminListAfterDel = await fetch(`${baseUrl1}/api/admin/jobs?status=ALL&search=${encodeURIComponent(uniqueTitle)}`, {
      headers: { Cookie: adminCookie },
    });
    const adminListJson = await adminListAfterDel.json();
    assert.equal(
      adminListJson.jobs.some((j) => j.id === job1.id),
      false,
      "TEST 2: Deleted job must not appear in active admin jobs listing"
    );

    const publicListAfterDel = await fetch(`${baseUrl1}/api/jobs`);
    const publicListAfterDelJson = await publicListAfterDel.json();
    assert.equal(
      publicListAfterDelJson.jobs.some((j) => j.id === job1.id || j.slug === job1.slug),
      false,
      "TEST 2: Deleted job must disappear from public listings API"
    );

    // =========================================================================
    // TEST 3: Open old URL in fresh incognito session -> genuine HTTP 404, no leak
    // =========================================================================
    const incognitoPageRes = await fetch(`${baseUrl1}/jobs/${job1.slug}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 IncognitoBrowserCheck",
        "Cache-Control": "no-cache",
      },
      redirect: "manual",
    });
    assert.equal(incognitoPageRes.status, 404, "TEST 3: Deleted job URL must return genuine HTTP 404");
    const incognitoHtml = await incognitoPageRes.text();
    assert.ok(!incognitoHtml.includes(uniqueTitle), "TEST 3: 404 response must NOT leak deleted job title");
    assert.ok(!incognitoHtml.includes(secretReferralNote), "TEST 3: 404 response must NOT leak confidential referral details");
    assert.ok(!incognitoHtml.includes(`hiring-${runSuffix}@example.com`), "TEST 3: 404 response must NOT leak employer email");

    // =========================================================================
    // TEST 4: Call public job APIs using deleted job ID and deleted slug -> HTTP 404
    // =========================================================================
    const apiByIdRes = await fetch(`${baseUrl1}/api/jobs/${job1.id}`);
    assert.equal(apiByIdRes.status, 404, "TEST 4: GET /api/jobs/[id] must return HTTP 404 after deletion");
    const apiBySlugRes = await fetch(`${baseUrl1}/api/jobs/${job1.slug}`);
    assert.equal(apiBySlugRes.status, 404, "TEST 4: GET /api/jobs/[slug] must return HTTP 404 after deletion");
    const aiPrepRes = await fetch(`${baseUrl1}/api/jobs/${job1.slug}/ai-prep`);
    assert.equal(aiPrepRes.status, 404, "TEST 4: GET /api/jobs/[slug]/ai-prep must return HTTP 404 after deletion");
    const refPassRes = await fetch(`${baseUrl1}/api/jobs/${job1.slug}/referral-pass`);
    assert.equal(refPassRes.status, 404, "TEST 4: GET /api/jobs/[slug]/referral-pass must return HTTP 404 after deletion");
    const saveDeletedRes = await fetch(`${baseUrl1}/api/jobs/${job1.slug}/save`, {
      method: "POST",
      headers: { Cookie: candidateCookie },
    });
    assert.equal(saveDeletedRes.status, 404, "TEST 4: POST /save on deleted job must return HTTP 404");

    // =========================================================================
    // TEST 5: Refresh an already-open deleted job page & RSC Flight -> inaccessible
    // =========================================================================
    const refreshRes = await fetch(`${baseUrl1}/jobs/${job1.slug}`, {
      headers: {
        Cookie: candidateCookie,
        "Cache-Control": "no-cache",
      },
    });
    assert.equal(refreshRes.status, 404, "TEST 5: Refreshing deleted job page must return HTTP 404");
    const refreshHtml = await refreshRes.text();
    assert.ok(!refreshHtml.includes(uniqueTitle), "TEST 5: Refreshed page must NOT display deleted job title");

    const rscNavRes = await fetch(`${baseUrl1}/jobs/${job1.slug}`, {
      headers: {
        Cookie: candidateCookie,
        RSC: "1",
      },
    });
    const rscText = await rscNavRes.text();
    assert.ok(
      rscNavRes.status === 404 ||
        rscText.includes("NEXT_HTTP_ERROR_FALLBACK;404") ||
        rscText.includes("Job Posting Unavailable"),
      `TEST 5: Client-side RSC navigation must render 404 boundary (got status=${rscNavRes.status})`
    );
    assert.ok(!rscText.includes(uniqueTitle), "TEST 5: RSC payload must NOT leak deleted job details");
    assert.ok(!rscText.includes(secretReferralNote), "TEST 5: RSC payload must NOT leak confidential referral details");

    const sitemapRes = await fetch(`${baseUrl1}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.ok(!sitemapXml.includes(job1.slug), "TEST 5: Deleted job must be excluded from sitemap.xml");

    // =========================================================================
    // TEST 6: Search for deleted job -> zero results
    // =========================================================================
    const searchUniqueRes = await fetch(`${baseUrl1}/api/jobs?search=${encodeURIComponent(runSuffix)}`);
    assert.equal(searchUniqueRes.status, 200);
    const searchUniqueJson = await searchUniqueRes.json();
    assert.equal(searchUniqueJson.total, 0, "TEST 6: Search API must return 0 matches for deleted job's unique identifier");
    assert.equal(searchUniqueJson.jobs.length, 0);

    const searchRes = await fetch(`${baseUrl1}/api/jobs?search=${encodeURIComponent(uniqueTitle)}`);
    assert.equal(searchRes.status, 200);
    const searchJson = await searchRes.json();
    assert.equal(
      searchJson.jobs.some((j) => j.id === job1.id || j.slug === job1.slug),
      false,
      "TEST 6: Broad title search must not include deleted job"
    );

    const searchHtmlRes = await fetch(`${baseUrl1}/jobs?search=${encodeURIComponent(uniqueTitle)}`);
    assert.equal(searchHtmlRes.status, 200);
    const searchHtml = await searchHtmlRes.text();
    assert.ok(!searchHtml.includes(job1.slug), "TEST 6: SSR search page must not contain deleted job slug");

    // =========================================================================
    // TEST 8: Repeated deletion (soft delete again + permanent delete twice) -> idempotent
    // =========================================================================
    const secondSoftDelete = await fetch(`${baseUrl1}/api/admin/jobs/${job1.id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(secondSoftDelete.status, 200, "TEST 8: Repeated soft delete must return idempotent 200");
    const secondSoftJson = await secondSoftDelete.json();
    assert.equal(secondSoftJson.alreadyDeleted, true);

    const firstPermDelete = await fetch(`${baseUrl1}/api/admin/jobs/${job1.id}?mode=permanent`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(firstPermDelete.status, 200, "TEST 8: Permanent delete after soft delete must succeed");

    const secondPermDelete = await fetch(`${baseUrl1}/api/admin/jobs/${job1.id}?mode=permanent`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(secondPermDelete.status, 200, "TEST 8: Repeated permanent delete must be safely idempotent");
    const secondPermJson = await secondPermDelete.json();
    assert.equal(secondPermJson.alreadyDeleted, true);

    // =========================================================================
    // TEST 9: Cache invalidation headers + Concurrency guard against accidental restore
    // =========================================================================
    assert.match(apiBySlugRes.headers.get("cache-control") || "", /no-store/i, "TEST 9: Public job API must return no-store");
    assert.match(apiBySlugRes.headers.get("cdn-cache-control") || "", /no-store/i, "TEST 9: CDN-Cache-Control must be no-store");
    assert.match(incognitoPageRes.headers.get("cache-control") || "", /no-store/i, "TEST 9: Job detail page must enforce no-store");

    // Create job2 for soft-delete concurrency & post-restart persistence test
    const title2 = `Staff Distributed Systems Architect ${runSuffix}`;
    const createRes2 = await fetch(`${baseUrl1}/api/admin/jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({
        title: title2,
        companyId: company.id,
        categoryId: category.id,
        location: "Remote",
        workMode: "REMOTE",
        employmentType: "FULL_TIME",
        experienceLevel: "FIVE_PLUS",
        aboutRole: `High-consistency state machine verification ${runSuffix}`,
        applicationType: "EXTERNAL",
        applicationUrl: "https://example.com/careers/architect",
        status: "PUBLISHED",
      }),
    });
    const job2 = (await createRes2.json()).job;
    createdJobIds.push(job2.id);
    createdSlugs.push(job2.slug);

    // Soft-delete job2, then verify stale PATCH cannot republish it (HTTP 409)
    const del2 = await fetch(`${baseUrl1}/api/admin/jobs/${job2.id}`, {
      method: "DELETE",
      headers: { Cookie: adminCookie },
    });
    assert.equal(del2.status, 200);

    const stalePatchRes = await fetch(`${baseUrl1}/api/admin/jobs/${job2.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ status: "PUBLISHED", title: "Hijacked Title" }),
    });
    assert.equal(stalePatchRes.status, 409, "TEST 9: Stale/concurrent PATCH must not overwrite or republish a DELETED job");

    // Check internal lifecycle helpers & invalidation telemetry
    const invalidations = await getRecentJobCacheInvalidations();
    assert.equal(typeof invalidations, "object");
    assert.equal(isJobDeletedRecord({ status: "DELETED", deletedAt: null }), true);
    assert.equal(isJobPublicDetailVisible({ status: "DELETED", deletedAt: new Date() }), false);
    assert.equal(isJobPublicDetailVisible({ status: "DRAFT", deletedAt: null }), false);
    assert.equal(isJobAcceptingApplications({ status: "PAUSED", deletedAt: null }), false);
    assert.equal(isJobAcceptingApplications({ status: "CLOSED", deletedAt: null }), false);

    // =========================================================================
    // TEST 10: Restart application server and confirm deleted jobs stay gone (404)
    // =========================================================================
    await server.stop();
    server = null;

    const port2 = await getFreePort();
    const baseUrl2 = `http://127.0.0.1:${port2}`;
    server2 = startNextServer(port2);
    await waitForServer(baseUrl2);

    const postRestartPage1 = await fetch(`${baseUrl2}/jobs/${job1.slug}`);
    assert.equal(postRestartPage1.status, 404, "TEST 10: Permanently deleted job remains HTTP 404 after server restart");
    const postRestartPage2 = await fetch(`${baseUrl2}/jobs/${job2.slug}`);
    assert.equal(postRestartPage2.status, 404, "TEST 10: Soft-deleted job remains HTTP 404 after server restart");
    const postRestartApi2 = await fetch(`${baseUrl2}/api/jobs/${job2.id}`);
    assert.equal(postRestartApi2.status, 404, "TEST 10: Deleted job API remains HTTP 404 after server restart");
    const postRestartSearch = await fetch(`${baseUrl2}/api/jobs?search=${encodeURIComponent(runSuffix)}`);
    const postRestartSearchJson = await postRestartSearch.json();
    assert.equal(postRestartSearchJson.total, 0, "TEST 10: Neither deleted job reappears in search after restart");

    // Ensure JobService direct DB lookup matches HTTP semantics cleanly
    assert.equal(await JobService.getJobBySlug(job1.slug), null);
    assert.equal(await JobService.getJobBySlug(job2.slug), null);
  } finally {
    await server?.stop().catch(() => {});
    await server2?.stop().catch(() => {});

    // Clean up test DB artifacts cleanly so production Neon stays spotless
    for (const jid of createdJobIds) {
      await db.job.deleteMany({ where: { id: jid } }).catch(() => {});
      await db.adminAuditLog.deleteMany({ where: { targetId: jid } }).catch(() => {});
    }
    for (const sl of createdSlugs) {
      await db.deletedJobSlug.deleteMany({ where: { slug: sl } }).catch(() => {});
      await db.jobSlugRedirect.deleteMany({ where: { OR: [{ fromSlug: sl }, { toSlug: sl }] } }).catch(() => {});
    }
    await db.sessionRecord.deleteMany({ where: { userId: candidateUser.id } }).catch(() => {});
    await db.sessionRecord.deleteMany({ where: { sessionTokenHash: adminTokenHash } }).catch(() => {});
    await db.user.delete({ where: { id: candidateUser.id } }).catch(() => {});
    if (createdTempCompanyId) await db.company.deleteMany({ where: { id: createdTempCompanyId } }).catch(() => {});
    if (createdTempCategoryId) await db.jobCategory.deleteMany({ where: { id: createdTempCategoryId } }).catch(() => {});
    await db.$disconnect();
  }
});
