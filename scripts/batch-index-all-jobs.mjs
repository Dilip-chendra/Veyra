import "dotenv/config";
import { db } from "../src/lib/db.ts";
import { GoogleIndexingService } from "../src/lib/services/googleIndexingService.ts";

async function batchIndexAllJobs() {
  console.log("=================================================================");
  console.log("       VEYRAI GOOGLE INDEXING PIPELINE — FULL BATCH RUN");
  console.log("=================================================================\n");

  const baseUrl = "https://veyrai.world";
  const now = new Date();

  // 1. Fetch all published jobs
  const jobs = await db.job.findMany({
    where: {
      status: "PUBLISHED",
      OR: [
        { applicationDeadline: null },
        { applicationDeadline: { gte: now } },
      ],
    },
    include: {
      company: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  console.log(`Found ${jobs.length} eligible published jobs to notify.`);
  console.log("Starting paced Google Indexing API submission (400ms delay)...\n");

  const results = [];

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    const canonicalUrl = `${baseUrl}/jobs/${job.slug}`;

    console.log(`[${i + 1}/${jobs.length}] Processing: ${job.title} @ ${job.company.name}`);
    console.log(`     URL: ${canonicalUrl}`);

    try {
      const notifyResult = await GoogleIndexingService.notifyUrl(
        canonicalUrl,
        "URL_UPDATED",
        { skipVerification: false, adminEmail: "dilip.madagari@gmail.com" }
      );

      const statusDesc = notifyResult.success
        ? `HTTP ${notifyResult.status || 200} SUCCESS (notifyTime: ${notifyResult.notifyTime})`
        : `FAILED: ${notifyResult.error} (status: ${notifyResult.status})`;

      console.log(`     Result: ${statusDesc}\n`);

      results.push({
        title: job.title,
        company: job.company.name,
        slug: job.slug,
        url: canonicalUrl,
        success: notifyResult.success,
        status: notifyResult.status,
        notifyTime: notifyResult.notifyTime,
        error: notifyResult.error,
      });
    } catch (err) {
      console.error(`     Error notifying ${canonicalUrl}: ${err.message}\n`);
      results.push({
        title: job.title,
        company: job.company.name,
        slug: job.slug,
        url: canonicalUrl,
        success: false,
        status: 500,
        error: err.message,
      });
    }

    // Gentle pacing to respect Google Indexing quotas
    await new Promise((r) => setTimeout(r, 400));
  }

  console.log("=================================================================");
  console.log("                     BATCH RUN SUMMARY");
  console.log("=================================================================");
  const successCount = results.filter((r) => r.success).length;
  const failCount = results.filter((r) => !r.success).length;

  console.log(`Total Submitted:   ${results.length}`);
  console.log(`Google Confirmed:  ${successCount}`);
  console.log(`Failed:            ${failCount}`);
  console.log("=================================================================\n");

  console.log("Audit logs have been persisted into PostgreSQL (AdminAuditLog).");
  process.exit(0);
}

batchIndexAllJobs().catch((err) => {
  console.error("Batch runner failed:", err);
  process.exit(1);
});
