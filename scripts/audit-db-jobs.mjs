import "dotenv/config";
import { db } from "../src/lib/db.ts";

async function auditJobs() {
  console.log("=== VEYRAI JOB DATABASE AUDIT ===");
  const now = new Date();

  const allJobs = await db.job.findMany({
    include: {
      company: { select: { name: true, slug: true } },
      category: { select: { name: true, slug: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  console.log(`Total jobs in DB: ${allJobs.length}`);

  const byStatus = {};
  const publishedActive = [];
  const publishedExpired = [];

  for (const job of allJobs) {
    byStatus[job.status] = (byStatus[job.status] || 0) + 1;
    if (job.status === "PUBLISHED") {
      const isExpired = job.applicationDeadline && new Date(job.applicationDeadline) < now;
      if (isExpired) {
        publishedExpired.push(job);
      } else {
        publishedActive.push(job);
      }
    }
  }

  console.log("\nJobs by Status:", JSON.stringify(byStatus, null, 2));
  console.log(`Active Published Jobs (deadline valid or null): ${publishedActive.length}`);
  console.log(`Expired Published Jobs: ${publishedExpired.length}`);

  const redirects = await db.jobSlugRedirect.findMany();
  console.log(`\nJob Slug Redirects count: ${redirects.length}`);
  for (const r of redirects) {
    console.log(`  Redirect: ${r.fromSlug} -> ${r.toSlug}`);
  }

  const deletedSlugs = await db.deletedJobSlug.findMany();
  console.log(`\nDeleted Job Slugs (410 Tombstones) count: ${deletedSlugs.length}`);
  for (const d of deletedSlugs) {
    console.log(`  Tombstone: ${d.slug} (${d.jobTitle}) - Reason: ${d.reason}`);
  }

  console.log("\n=== ACTIVE PUBLISHED JOBS DETAILS ===");
  for (const j of publishedActive) {
    console.log(`- [${j.id}] ${j.title} @ ${j.company.name} (/jobs/${j.slug})`);
    console.log(`  Deadline: ${j.applicationDeadline ? j.applicationDeadline.toISOString() : "None"}`);
    console.log(`  Created: ${j.createdAt.toISOString()} | Updated: ${j.updatedAt.toISOString()}`);
  }

  if (publishedExpired.length > 0) {
    console.log("\n=== EXPIRED PUBLISHED JOBS DETAILS ===");
    for (const j of publishedExpired) {
      console.log(`- [${j.id}] ${j.title} @ ${j.company.name} (/jobs/${j.slug})`);
      console.log(`  Deadline: ${j.applicationDeadline.toISOString()}`);
    }
  }

  // Check HTTP status on production for each active published job
  console.log("\n=== PRODUCTION HTTP 200 & SCHEMA VERIFICATION ===");
  for (const j of publishedActive) {
    const url = `https://veyrai.world/jobs/${j.slug}`;
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" } });
      const html = await res.text();
      const hasJobPosting = html.includes('"@type":"JobPosting"') || html.includes('"JobPosting"');
      const hasTitle = html.includes("<title>") && html.includes(j.title.substring(0, 20));
      console.log(`[HTTP ${res.status}] ${url} | JobPosting Schema: ${hasJobPosting} | Title match: ${hasTitle}`);
    } catch (err) {
      console.error(`[FETCH ERROR] ${url}: ${err.message}`);
    }
  }

  process.exit(0);
}

auditJobs().catch((err) => {
  console.error("Audit failed:", err);
  process.exit(1);
});
