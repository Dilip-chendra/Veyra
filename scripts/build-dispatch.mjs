import { execSync } from "node:child_process";

const isCloudflareCI =
  process.env.WORKERS_CI === "1" ||
  process.env.WORKERS_CI === "true" ||
  process.env.CF_PAGES === "1" ||
  process.env.CLOUDFLARE_WORKERS_BUILD === "1" ||
  Boolean(process.env.WORKERS_CI_BUILD_UUID || process.env.WORKERS_CI_BRANCH);

const forceCloudflare = process.argv.includes("--cloudflare");

const cmd =
  isCloudflareCI || forceCloudflare
    ? "npx prisma generate && npx opennextjs-cloudflare build && node scripts/optimize-opennext-worker.mjs"
    : "npx prisma generate && npx next build";

console.log(`[build-dispatch] Mode=${isCloudflareCI || forceCloudflare ? "cloudflare" : "next"} -> ${cmd}`);
execSync(cmd, { stdio: "inherit", env: process.env });
