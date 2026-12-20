// Run on the authorized Windows operations workstation, never inside the Worker.
// node --env-file=.env.local scripts/neon-infrastructure-maintenance.mjs [--backup]
import fs from "node:fs";
import path from "node:path";
import dns from "node:dns";
import https from "node:https";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { neon, neonConfig } from "@neondatabase/serverless";

const resolver = new dns.Resolver();
resolver.setServers(["8.8.8.8", "1.1.1.1"]);
neonConfig.fetchFunction = (url, init = {}) => new Promise((resolve, reject) => {
  const target = new URL(url);
  if (!target.hostname.endsWith(".neon.tech") || target.protocol !== "https:") {
    reject(new Error("Unexpected Neon HTTP endpoint")); return;
  }
  const request = https.request(target, {
    method: init.method || "POST", headers: init.headers,
    lookup(hostname, options, callback) {
      resolver.resolve4(hostname, (error, addresses) => {
        if (error || !addresses.length) callback(error || new Error("Neon DNS unavailable"));
        else if (options?.all) callback(null, addresses.map(address => ({ address, family: 4 })));
        else callback(null, addresses[0], 4);
      });
    },
  }, response => {
    const chunks = [];
    response.on("data", chunk => chunks.push(chunk));
    response.on("end", () => resolve(new Response(Buffer.concat(chunks), {
      status: response.statusCode, headers: response.headers,
    })));
  });
  request.setTimeout(60_000, () => request.destroy(new Error("Neon request timeout")));
  request.on("error", reject);
  request.end(init.body);
});

const projects = [
  ["misty-glade-00843390", "CORE_PRIMARY", "ep-green-tree-b50u9l0u", "neondb"],
  ["green-firefly-25912106", "CORE_SECONDARY", "ep-plain-resonance-bnfwnmcw", "neondb"],
  ["noisy-lab-09330277", "ASSESSMENTS", "ep-delicate-dust-bo9if7hx", "neondb"],
  ["long-dust-58480995", "ANALYTICS", "ep-calm-rice-boyozplh", "neondb"],
  ["proud-glitter-19363674", "STAGING_CORE", "ep-fancy-haze-bop64s6i", "veyrai_staging_core"],
];
const quota = 5 * 1024 ** 3;
const backupDir = path.join(process.env.USERPROFILE, ".veyrai-prod-backups");
const now = new Date().toISOString();
function connection(key, endpoint, database) {
  const url = new URL(process.env[key + "_DIRECT_URL"] || "");
  if (url.hostname.split(".")[0] !== endpoint || url.pathname !== "/" + database) {
    throw new Error("Unexpected database identity");
  }
  return neon(url.href);
}
const clients = new Map(projects.map(([id, key, endpoint, database]) =>
  [id, connection(key, endpoint, database)]));
function officialProject(id) {
  const p = JSON.parse(execFileSync("neon.cmd", ["api", "/projects/" + id, "--profile", "rf-verify"], {
    shell: true, encoding: "utf8", timeout: 25_000,
  })).project;
  const transfer = typeof p.data_transfer_bytes === "number" ? p.data_transfer_bytes : null;
  const ratio = transfer === null ? null : transfer / quota;
  return {
    source: "NEON_API_OFFICIAL",
    dataTransferBytes: transfer,
    computeTimeSeconds: p.compute_time_seconds ?? null,
    quotaRatioPct: ratio === null ? null : Math.round(ratio * 10000) / 100,
    alertLevel: ratio === null ? "UNKNOWN" : ratio >= 1 ? "100%_EXHAUSTED" : ratio >= .9 ? "90%" : ratio >= .75 ? "75%" : ratio >= .5 ? "50%" : "OK",
    consumptionPeriodStart: p.consumption_period_start,
    consumptionPeriodEnd: p.consumption_period_end,
  };
}
function latestArchive() {
  const files = fs.readdirSync(backupDir).filter(n => n.endsWith("_verification.json") && !n.includes("secondary_restore"));
  return files.map(n => {
    try {
      const info = JSON.parse(fs.readFileSync(path.join(backupDir, n), "utf8"));
      return info.roundtripVerified && info.sourceProject === projects[0][0] &&
        fs.existsSync(path.join(backupDir, n.replace("_verification.json", ".json.enc"))) ? info : null;
    } catch { return null; }
  }).filter(Boolean).sort((a,b) => b.createdAt.localeCompare(a.createdAt))[0];
}
function dpapi(value, protect) {
  const method = protect ? "Protect" : "Unprotect";
  try { return execFileSync("powershell.exe", ["-NoProfile", "-Command",
    `Add-Type -AssemblyName System.Security; $v=[Convert]::FromBase64String('${value}'); $r=[System.Security.Cryptography.ProtectedData]::${method}($v,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($r))`],
    { encoding: "utf8", timeout: 20_000 }).trim(); }
  catch { throw new Error("Windows backup encryption operation failed"); }
}
async function backupCore(official) {
  // A full snapshot above 90% of the free transfer allowance risks interrupting Core.
  if (!official || official.dataTransferBytes === null || official.dataTransferBytes >= quota * .9) return "DEFERRED_TRANSFER_LIMIT";
  const recent = latestArchive();
  if (recent && Date.now() - Date.parse(recent.createdAt) < 72 * 3600_000) return "RECENT_ARCHIVE";
  const sql = clients.get(projects[0][0]);
  const tables = (await sql("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).map(r => r.tablename);
  if (!tables.length || tables.some(t => !/^\w+$/.test(t))) throw new Error("Invalid catalog");
  const data = await sql.transaction(tables.map(t => sql('SELECT row_to_json(t)::text AS row FROM "' + t + '" t')), { readOnly: true, isolationLevel: "RepeatableRead" });
  const createdAt = new Date().toISOString();
  const archive = { createdAt, sourceProject: projects[0][0], format: "postgres-row-json-text-v1",
    tables: Object.fromEntries(tables.map((t,i) => [t, data[i].map(row => row.row)])),
    counts: Object.fromEntries(tables.map((t,i) => [t, data[i].length])) };
  const raw = Buffer.from(JSON.stringify(archive));
  const key = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(raw), cipher.final()]);
  const packed = Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
  const base = path.join(backupDir, "ep_green_tree_" + createdAt.replace(/[^0-9]/g, "") + "_scheduled_exact_dr");
  const protectedKey = dpapi(key.toString("base64"), true);
  fs.writeFileSync(base + ".json.enc", packed, { flag: "wx" });
  fs.writeFileSync(base + ".key.dpapi", protectedKey, { flag: "wx" });
  const recovered = Buffer.from(dpapi(protectedKey, false), "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", recovered, packed.subarray(0,12));
  decipher.setAuthTag(packed.subarray(12,28));
  const decoded = Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]);
  const hash = value => crypto.createHash("sha256").update(value).digest("hex");
  if (hash(decoded) !== hash(raw)) throw new Error("Backup verification mismatch");
  fs.writeFileSync(base + "_verification.json", JSON.stringify({
    createdAt, sourceProject: archive.sourceProject, counts: archive.counts, tableCount: tables.length,
    totalRows: data.reduce((n, rows) => n + rows.length, 0), roundtripVerified: true,
    plaintextSha256: hash(raw), format: archive.format, transactionIsolation: "RepeatableRead"
  }, null, 2), { flag: "wx" });
  return "ARCHIVE_CREATED";
}

const results = new Map();
for (const [id] of projects) {
  let official = null;
  try { official = officialProject(id); } catch { /* Leave the provider value unavailable. */ }
  let connectivityStatus = "DISCONNECTED", storageBytes = null, tableCount = null, readOnly = null;
  try {
    const [row] = await clients.get(id)("SELECT pg_database_size(current_database())::bigint AS bytes, (SELECT COUNT(*)::int FROM pg_tables WHERE schemaname='public') AS tables, current_setting('transaction_read_only') AS readonly");
    connectivityStatus = "CONNECTED"; storageBytes = Number(row.bytes); tableCount = row.tables; readOnly = row.readonly === "on";
  } catch { /* Report observed unavailability, continue other projects. */ }
  results.set(id, { official, connectivityStatus, storageBytes, tableCount, readOnly });
}
const stageObservation = results.get(projects[4][0]);
for (const [key, database] of [
  ["STAGING_ASSESSMENTS", "veyrai_staging_assessments"],
  ["STAGING_ANALYTICS", "veyrai_staging_analytics"],
]) {
  try {
    const client = connection(key, "ep-fancy-haze-bop64s6i", database);
    const [row] = await client("SELECT pg_database_size(current_database())::bigint AS bytes, (SELECT COUNT(*)::int FROM pg_tables WHERE schemaname='public') AS tables");
    if (stageObservation.storageBytes !== null) stageObservation.storageBytes += Number(row.bytes);
    if (stageObservation.tableCount !== null) stageObservation.tableCount += row.tables;
  } catch {
    stageObservation.connectivityStatus = "PARTIAL";
    stageObservation.storageBytes = null;
    stageObservation.tableCount = null;
  }
}
const backupResult = process.argv.includes("--backup") ? await backupCore(results.get(projects[0][0]).official) : "NOT_REQUESTED";
const restore = fs.readdirSync(backupDir)
  .filter(file => file.endsWith("_secondary_restore_verification.json"))
  .map(file => JSON.parse(fs.readFileSync(path.join(backupDir, file), "utf8")))
  .filter(report => report.targetProject === projects[1][0] && report.sourceProject === projects[0][0] &&
    report.contentDigestsMatched && /^ep_green_tree_[a-zA-Z0-9_]+$/.test(report.archive))
  .sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt))[0];
if (!restore) throw new Error("No verified Core Secondary recovery manifest");
const restoredArchive = JSON.parse(fs.readFileSync(path.join(backupDir, restore.archive + "_verification.json"), "utf8"));
async function verifyRecoverySnapshot() {
  const base = path.join(backupDir, restore.archive);
  const manifest = JSON.parse(fs.readFileSync(base + "_verification.json", "utf8"));
  const encrypted = fs.readFileSync(base + ".json.enc");
  const key = Buffer.from(dpapi(fs.readFileSync(base + ".key.dpapi", "utf8").trim(), false), "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, encrypted.subarray(0,12));
  decipher.setAuthTag(encrypted.subarray(12,28));
  const raw = Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]);
  if (crypto.createHash("sha256").update(raw).digest("hex") !== manifest.plaintextSha256) return false;
  const archive = JSON.parse(raw);
  const tables = Object.keys(archive.tables);
  if (!tables.length || tables.some(t => !/^\w+$/.test(t))) return false;
  const hash = value => crypto.createHash("md5").update(value).digest("hex");
  const sql = clients.get(projects[1][0]);
  const checks = await sql.transaction(tables.map(t => sql(
    `SELECT '${t}' AS tbl,COUNT(*)::int AS n,md5(COALESCE(string_agg(md5(row_to_json(t)::text),'' ORDER BY md5(row_to_json(t)::text)),'')) AS digest FROM "${t}" t`
  )), { readOnly: true, isolationLevel: "RepeatableRead" });
  return checks.flat().every(row => row.n === manifest.counts[row.tbl] &&
    row.digest === hash(archive.tables[row.tbl].map(hash).sort().join("")));
}
let recoveryVerified = restore.contentDigestsMatched;
let verificationAt = restore.verifiedAt;
if (process.argv.includes("--backup") || process.argv.includes("--verify-recovery")) {
  try { recoveryVerified = await verifyRecoverySnapshot(); }
  catch { recoveryVerified = false; }
  if (recoveryVerified) verificationAt = now;
}
const lastArchive = latestArchive();
results.get(projects[1][0]).backupStatus = {
  status: recoveryVerified && results.get(projects[1][0]).readOnly ? "VERIFIED_POINT_IN_TIME" : "CHECK_REQUIRED",
  backupAt: restoredArchive.createdAt, verifiedAt: verificationAt, verifiedRows: restore.verifiedRows,
  latestArchiveAt: lastArchive?.createdAt ?? null, backupResult,
  archiveFreshness: lastArchive && Date.now() - Date.parse(lastArchive.createdAt) < 7 * 86400_000 ? "CURRENT" : "STALE_OR_MISSING",
};
async function observe(sql, id, metrics) {
  await sql.transaction([sql(`INSERT INTO "VeyraiInfrastructureObservation" ("projectId","observedAt","metrics")
    VALUES ($1,$2::timestamptz,$3::jsonb) ON CONFLICT ("projectId") DO UPDATE
    SET "observedAt"=EXCLUDED."observedAt","metrics"=EXCLUDED."metrics"
    WHERE "VeyraiInfrastructureObservation"."observedAt" < EXCLUDED."observedAt"`, [id,now,JSON.stringify(metrics)]),
    sql(`INSERT INTO "VeyraiInfrastructureDaily" ("projectId","day","observedAt","metrics")
         VALUES ($1,($2::timestamptz AT TIME ZONE 'UTC')::date,$2::timestamptz,$3::jsonb)
         ON CONFLICT ("projectId","day") DO UPDATE SET "observedAt"=EXCLUDED."observedAt","metrics"=EXCLUDED."metrics"
         WHERE "VeyraiInfrastructureDaily"."observedAt" < EXCLUDED."observedAt"`, [id,now,JSON.stringify(metrics)])]);
}
const analytics = clients.get(projects[3][0]);
for (const [id, metrics] of results) await observe(analytics, id, metrics);
const stagingAnalytics = connection("STAGING_ANALYTICS", "ep-fancy-haze-bop64s6i", "veyrai_staging_analytics");
await observe(stagingAnalytics, projects[4][0], results.get(projects[4][0]));
console.log(JSON.stringify({ observedAt: now, observedProjects: results.size, backupResult }));
