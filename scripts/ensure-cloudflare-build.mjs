import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

if (process.env.VEYRA_SKIP_WRANGLER_PREBUILD === "1") {
  process.exit(0);
}

const ROOT = process.cwd();
const wranglerPath = path.join(ROOT, "wrangler.jsonc");
if (fs.existsSync(wranglerPath)) {
  const rawWrangler = fs.readFileSync(wranglerPath, "utf8");
  const parsedWrangler = JSON.parse(rawWrangler.replace(/^\s*\/\/.*$/gm, ""));
  if (parsedWrangler.keep_vars !== true) {
    console.error("[ensure-cloudflare-build] SECURITY ABORT: wrangler.jsonc must have keep_vars: true so AUTH_SECRET and dashboard variables are never wiped.");
    process.exit(1);
  }
}
const workerPath = path.join(ROOT, ".open-next", "worker.js");
const assetsDir = path.join(ROOT, ".open-next", "assets");

function newestMtimeMs(dir) {
  let latest = 0;
  if (!fs.existsSync(dir)) return latest;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = newestMtimeMs(full);
      if (sub > latest) latest = sub;
    } else {
      const st = fs.statSync(full);
      if (st.mtimeMs > latest) latest = st.mtimeMs;
    }
  }
  return latest;
}

const hasBundle = fs.existsSync(workerPath) && fs.existsSync(assetsDir);
let isFresh = false;
if (hasBundle) {
  const workerMtime = fs.statSync(workerPath).mtimeMs;
  const srcMtime = Math.max(
    newestMtimeMs(path.join(ROOT, "src")),
    fs.existsSync(path.join(ROOT, "wrangler.jsonc")) ? fs.statSync(path.join(ROOT, "wrangler.jsonc")).mtimeMs : 0,
    fs.existsSync(path.join(ROOT, "package.json")) ? fs.statSync(path.join(ROOT, "package.json")).mtimeMs : 0
  );
  // Allow 2s tolerance
  isFresh = workerMtime >= srcMtime - 2000;
}

if (hasBundle && isFresh) {
  console.log("[ensure-cloudflare-build] .open-next/worker.js is present and up-to-date; skipping rebuild.");
  process.exit(0);
}

console.log(
  `[ensure-cloudflare-build] Building OpenNext Cloudflare bundle (hasBundle=${hasBundle}, isFresh=${isFresh})...`
);
execSync("npm run build:cloudflare", { stdio: "inherit", env: process.env });
