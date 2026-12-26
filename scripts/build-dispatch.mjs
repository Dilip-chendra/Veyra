import { execSync } from "node:child_process";

const isCloudflareCI =
  process.env.WORKERS_CI === "1" ||
  process.env.WORKERS_CI === "true" ||
  process.env.CF_PAGES === "1" ||
  process.env.CLOUDFLARE_WORKERS_BUILD === "1" ||
  Boolean(process.env.WORKERS_CI_BUILD_UUID || process.env.WORKERS_CI_BRANCH);

// Break OpenNext recursion: `opennextjs-cloudflare build` invokes `npm run build`
// with `NEXT_PRIVATE_STANDALONE=true` and `VEYRA_OPENNEXT_INNER=1` inside its child Next.js build.
const isInnerNextBuild =
  process.env.VEYRA_OPENNEXT_INNER === "1" ||
  process.env.NEXT_PRIVATE_STANDALONE === "true";

const forceCloudflare = process.argv.includes("--cloudflare");
const shouldRunCloudflareOuterBuild = (isCloudflareCI || forceCloudflare) && !isInnerNextBuild;

const cmd = shouldRunCloudflareOuterBuild
  ? "npx prisma generate && npx opennextjs-cloudflare build && node scripts/optimize-opennext-worker.mjs"
  : "npx prisma generate && npx next build";

console.log(
  `[build-dispatch] Mode=${shouldRunCloudflareOuterBuild ? "cloudflare" : "next"} (ci=${isCloudflareCI}, inner=${isInnerNextBuild}) -> ${cmd}`
);

const childEnv = {
  ...process.env,
  NODE_OPTIONS: process.env.NODE_OPTIONS || "--max-old-space-size=4096",
  ...(shouldRunCloudflareOuterBuild ? { VEYRA_OPENNEXT_INNER: "1" } : {}),
};

execSync(cmd, { stdio: "inherit", env: childEnv });
