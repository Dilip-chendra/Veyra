/**
 * Version-Controlled Idempotent System Baseline Seed & Integrity Script
 *
 * Restores ONLY missing Class A system reference data (JobCategory taxonomy,
 * FoundingAccessConfig, AIPolicyConfig, LaunchOfferConfig, ReferralCampaignConfig,
 * ReferralMilestoneConfig, PartnerConfigTemplate).
 * Never touches user, organization, payment, or interview rows.
 *
 * Usage:
 *   node --env-file=.env.local scripts/seed-system-baseline.mjs --target=staging --dry-run
 *   node --env-file=.env.local scripts/seed-system-baseline.mjs --target=staging --apply
 *   node --env-file=.env.local scripts/seed-system-baseline.mjs --target=production --apply
 */

import { neon } from "@neondatabase/serverless";
import {
  inspectSystemBaselineIntegrity,
  repairSystemBaselineIntegrity,
} from "../src/lib/services/systemBaselineIntegrity.ts";

function parseArgs(argv) {
  const args = { target: "staging", apply: false };
  for (const raw of argv) {
    if (raw === "--apply") args.apply = true;
    else if (raw === "--dry-run") args.apply = false;
    else if (raw.startsWith("--target=")) args.target = raw.slice("--target=".length).toLowerCase();
  }
  return args;
}

function resolveDatabases(target) {
  const list = [];
  if (target === "staging" || target === "all") {
    if (process.env.STAGING_CORE_DATABASE_URL) {
      list.push({ name: "STAGING_CORE", url: process.env.STAGING_CORE_DATABASE_URL });
    }
  }
  if (target === "production" || target === "all") {
    const prodUrl = process.env.CORE_SECONDARY_DATABASE_URL || process.env.DATABASE_URL;
    if (prodUrl) {
      list.push({ name: "CORE_SECONDARY (ACTIVE_PROD)", url: prodUrl });
    }
  }
  return list;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dbs = resolveDatabases(args.target);

  if (dbs.length === 0) {
    console.error(`[seed-system-baseline] No configured database URLs for target="${args.target}".`);
    process.exit(1);
  }

  for (const entry of dbs) {
    const sql = neon(entry.url);
    const runner = async (q, p = []) => await sql(q, p);

    console.log(`\n=== ${entry.name} (mode: ${args.apply ? "APPLY" : "DRY_RUN"}) ===`);
    const result = await repairSystemBaselineIntegrity(runner, {
      dryRun: !args.apply,
      actorEmail: process.env.FOUNDER_ADMIN_EMAIL || "founder@veyrai.world",
    });

    console.log("Before status:", result.beforeReport.overallStatus, "| Missing items:", result.beforeReport.totalMissingReferenceItems);
    if (!args.apply) {
      console.log("Would insert counts:", JSON.stringify(result.wouldInsertCounts, null, 2));
      const checkOnly = await inspectSystemBaselineIntegrity(runner);
      console.log("Missing canonical JobCategories:", checkOnly.tables.find((t) => t.tableName === "JobCategory")?.missingItems);
    } else {
      console.log("Inserted counts:", JSON.stringify(result.insertedCounts, null, 2));
      console.log("After status:", result.afterReport?.overallStatus, "| Missing items:", result.afterReport?.totalMissingReferenceItems);
      console.log("Audit logged:", result.auditLogged);
    }
  }
}

main().catch((err) => {
  console.error("[seed-system-baseline] Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
