#!/usr/bin/env node
/**
 * Veyrai — Idempotent Global Legacy Résumé Project Cleanup & Recovery Script
 *
 * Usage:
 *   node scripts/cleanup-legacy-resume-projects.mjs --env staging --dry-run
 *   node scripts/cleanup-legacy-resume-projects.mjs --env staging --execute --backup
 *   node scripts/cleanup-legacy-resume-projects.mjs --env production --dry-run --backup
 *   node scripts/cleanup-legacy-resume-projects.mjs --env production --execute --confirm-production --backup
 *   node scripts/cleanup-legacy-resume-projects.mjs --env staging --rollback <encrypted_file>
 */

import fs from "node:fs";
import path from "node:path";
import https from "node:https";
import crypto from "node:crypto";
import dns from "node:dns/promises";
import {
  cleanupLegacyProjectsInParsedData,
  isLegacyAutoExtractedProjectRow,
} from "../src/lib/services/resumeProjectCleanupService.ts";

const BACKUP_DIR = "C:\\Users\\admin\\.veyrai-prod-backups";

function parseArgs(argv) {
  const args = new Set(argv);
  const getVal = (flag) => {
    const idx = argv.indexOf(flag);
    return idx >= 0 && idx + 1 < argv.length ? argv[idx + 1] : null;
  };
  return {
    envName: getVal("--env") || "staging",
    dryRun: !args.has("--execute"),
    execute: args.has("--execute"),
    backup: args.has("--backup") || args.has("--execute"),
    confirmProduction: args.has("--confirm-production"),
    rollbackPath: getVal("--rollback"),
  };
}

function loadEnvFiles() {
  const merged = {};
  for (const fname of [".env", ".env.local"]) {
    const fpath = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(fpath)) continue;
    for (const line of fs.readFileSync(fpath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) merged[m[1]] = m[2].replace(/^['"]|['"]$/g, "").trim();
    }
  }
  return merged;
}

async function resolveHostnameIpv4(hostname) {
  try {
    const resolver = new dns.Resolver();
    resolver.setServers(["1.1.1.1", "8.8.8.8"]);
    const addrs = await resolver.resolve4(hostname);
    if (addrs && addrs.length > 0) return addrs[0];
  } catch {}
  return hostname;
}

async function neonQuery(connStr, resolvedIp, query, params = []) {
  const u = new URL(connStr);
  const body = JSON.stringify({ query, params });
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        host: resolvedIp,
        port: 443,
        path: "/sql",
        method: "POST",
        servername: u.hostname,
        headers: {
          Host: u.hostname,
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(body),
          "Neon-Connection-String": connStr,
          "Neon-Raw-Text-Output": "false",
          "Neon-Array-Mode": "false",
        },
        timeout: 20_000,
      },
      (res) => {
        let data = "";
        res.on("data", (d) => (data += d));
        res.on("end", () => {
          try {
            const parsed = JSON.parse(data);
            if (res.statusCode && res.statusCode >= 400) {
              reject(new Error(`Neon SQL HTTP ${res.statusCode}: ${parsed?.message || data}`));
              return;
            }
            resolve(parsed);
          } catch {
            if (res.statusCode && res.statusCode >= 400) {
              reject(new Error(`Neon SQL HTTP ${res.statusCode}: ${data}`));
              return;
            }
            resolve({ rows: [] });
          }
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("Neon SQL request timeout")));
    req.on("error", reject);
    req.write(body);
    req.end();
  });
}

function writeEncryptedBackup(filepath, secretMaterial, payloadObj) {
  fs.mkdirSync(path.dirname(filepath), { recursive: true });
  const iv = crypto.randomBytes(12);
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(secretMaterial || "veyrai-backup-fallback", salt, 32);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plain = Buffer.from(JSON.stringify(payloadObj), "utf8");
  const enc = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  fs.writeFileSync(
    filepath,
    JSON.stringify({
      alg: "aes-256-gcm",
      salt: salt.toString("hex"),
      iv: iv.toString("hex"),
      tag: tag.toString("hex"),
      ciphertext: enc.toString("base64"),
    })
  );
  return filepath;
}

function readEncryptedBackup(filepath, secretMaterial) {
  const envelope = JSON.parse(fs.readFileSync(filepath, "utf8"));
  const key = crypto.scryptSync(
    secretMaterial || "veyrai-backup-fallback",
    Buffer.from(envelope.salt, "hex"),
    32
  );
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(envelope.iv, "hex")
  );
  decipher.setAuthTag(Buffer.from(envelope.tag, "hex"));
  const dec = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64")),
    decipher.final(),
  ]);
  return JSON.parse(dec.toString("utf8"));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const env = loadEnvFiles();

  if (opts.envName === "production" && opts.execute && !opts.confirmProduction) {
    console.error("REFUSING PRODUCTION EXECUTION WITHOUT EXPLICIT --confirm-production FLAG.");
    process.exit(1);
  }

  const connStr =
    opts.envName === "production"
      ? env.CORE_SECONDARY_DATABASE_URL
      : env.STAGING_CORE_DATABASE_URL || env.STAGING_DATABASE_URL;

  if (!connStr) {
    console.error(`Missing connection string for --env ${opts.envName}`);
    process.exit(1);
  }

  const parsedUrl = new URL(connStr);
  const ip = await resolveHostnameIpv4(parsedUrl.hostname);
  const backupSecret =
    env.BACKUP_ENCRYPTION_KEY || env.AUTH_SECRET || env.NEXTAUTH_SECRET || env.JWT_SECRET || parsedUrl.password;

  // Optional Rollback mode
  if (opts.rollbackPath) {
    const snap = readEncryptedBackup(opts.rollbackPath, backupSecret);
    console.log(`Restoring backup from ${opts.rollbackPath} (${snap.deletedProjects?.length || 0} projects, ${snap.resumesToClean?.length || 0} resumes)...`);
    for (const r of snap.resumesToClean || []) {
      await neonQuery(connStr, ip, `UPDATE "Resume" SET "parsedData" = $1 WHERE "id" = $2`, [r.parsedData, r.id]);
    }
    for (const p of snap.deletedProjects || []) {
      await neonQuery(
        connStr,
        ip,
        `INSERT INTO "Project" ("id","userId","name","description","repoUrl","architectureSummary","techStack","claims","createdAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT ("id") DO NOTHING`,
        [p.id, p.userId, p.name, p.description, p.repoUrl || "", p.architectureSummary || "", p.techStack || "[]", p.claims || "[]", p.createdAt]
      );
    }
    for (const iv of snap.unlinkedInterviews || []) {
      await neonQuery(connStr, ip, `UPDATE "Interview" SET "projectId" = $1 WHERE "id" = $2`, [iv.projectId, iv.id]);
    }
    console.log("Rollback completed.");
    return;
  }

  const beforeCountsRes = await neonQuery(
    connStr,
    ip,
    `SELECT
       (SELECT COUNT(*)::int FROM "User") AS users_total,
       (SELECT COUNT(*)::int FROM "Resume") AS resumes_total,
       (SELECT COUNT(*)::int FROM "Project") AS projects_total,
       (SELECT COUNT(*)::int FROM "Interview") AS interviews_total,
       (SELECT COUNT(*)::int FROM "InterviewReport") AS reports_total`
  );
  const beforeCounts = beforeCountsRes.rows[0];

  const allProjectsRes = await neonQuery(
    connStr,
    ip,
    `SELECT p."id", p."userId", p."name", p."description", p."repoUrl", p."architectureSummary", p."techStack", p."claims", p."createdAt",
            EXISTS (SELECT 1 FROM "Repository" r WHERE r."projectId" = p."id") AS "hasRepositoryLink"
     FROM "Project" p`
  );
  const allProjects = allProjectsRes.rows || [];
  const legacyProjects = allProjects.filter(
    (p) => !p.hasRepositoryLink && isLegacyAutoExtractedProjectRow(p)
  );
  const preservedProjectsCount = allProjects.length - legacyProjects.length;
  const legacyProjectIds = legacyProjects.map((p) => p.id);

  const allResumesRes = await neonQuery(
    connStr,
    ip,
    `SELECT "id", "userId", "parsedData" FROM "Resume"`
  );
  const allResumes = allResumesRes.rows || [];
  const clearedAtIso = new Date().toISOString();
  const resumesToClean = [];
  let removedResumeProjectEntries = 0;

  for (const r of allResumes) {
    const cleaned = cleanupLegacyProjectsInParsedData(r.parsedData, clearedAtIso);
    if (cleaned.changed) {
      resumesToClean.push({
        id: r.id,
        userId: r.userId,
        parsedData: r.parsedData,
        nextParsedData: cleaned.nextJson,
        removedProjectsCount: cleaned.removedProjectsCount,
      });
      removedResumeProjectEntries += cleaned.removedProjectsCount;
    }
  }

  let linkedInterviews = [];
  if (legacyProjectIds.length > 0) {
    const ivRes = await neonQuery(
      connStr,
      ip,
      `SELECT "id", "userId", "status", "projectId" FROM "Interview" WHERE "projectId" = ANY($1::text[])`,
      [legacyProjectIds]
    );
    linkedInterviews = ivRes.rows || [];
  }

  const affectedUsersSet = new Set([
    ...legacyProjects.map((p) => p.userId),
    ...resumesToClean.map((r) => r.userId),
    ...linkedInterviews.map((iv) => iv.userId),
  ]);

  let backupFile = null;
  if (opts.backup && (legacyProjects.length > 0 || resumesToClean.length > 0)) {
    const stamp = clearedAtIso.replace(/[:.]/g, "-");
    backupFile = path.join(BACKUP_DIR, `legacy_projects_pre_cleanup_${opts.envName}_${stamp}.enc.json`);
    writeEncryptedBackup(backupFile, backupSecret, {
      createdAt: clearedAtIso,
      environment: opts.envName,
      beforeCounts,
      deletedProjects: legacyProjects,
      resumesToClean: resumesToClean.map((r) => ({ id: r.id, userId: r.userId, parsedData: r.parsedData })),
      unlinkedInterviews: linkedInterviews,
    });
  }

  if (opts.execute) {
    if (linkedInterviews.length > 0) {
      await neonQuery(
        connStr,
        ip,
        `UPDATE "Interview" SET "projectId" = NULL WHERE "projectId" = ANY($1::text[])`,
        [legacyProjectIds]
      );
    }
    if (legacyProjectIds.length > 0) {
      await neonQuery(
        connStr,
        ip,
        `DELETE FROM "Project" WHERE "id" = ANY($1::text[])`,
        [legacyProjectIds]
      );
    }
    for (const r of resumesToClean) {
      await neonQuery(
        connStr,
        ip,
        `UPDATE "Resume" SET "parsedData" = $1 WHERE "id" = $2`,
        [r.nextParsedData, r.id]
      );
    }
  }

  const afterCountsRes = await neonQuery(
    connStr,
    ip,
    `SELECT
       (SELECT COUNT(*)::int FROM "User") AS users_total,
       (SELECT COUNT(*)::int FROM "Resume") AS resumes_total,
       (SELECT COUNT(*)::int FROM "Project") AS projects_total,
       (SELECT COUNT(*)::int FROM "Interview") AS interviews_total,
       (SELECT COUNT(*)::int FROM "InterviewReport") AS reports_total`
  );
  const afterCounts = afterCountsRes.rows[0];

  console.log(
    JSON.stringify(
      {
        mode: opts.execute ? "EXECUTE" : "DRY_RUN",
        environment: opts.envName,
        beforeCounts,
        afterCounts,
        affectedUsersCount: affectedUsersSet.size,
        legacyProjectRowsMatched: legacyProjects.length,
        preservedManualOrGithubProjects: preservedProjectsCount,
        resumesRequiringVersionCleanup: resumesToClean.length,
        removedParsedResumeProjectEntries: removedResumeProjectEntries,
        unlinkedInterviewReferences: linkedInterviews.length,
        backupFile,
        sampleLegacyProjectNames: legacyProjects.slice(0, 10).map((p) => p.name),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("Cleanup script failed:", err.message);
  process.exit(1);
});
