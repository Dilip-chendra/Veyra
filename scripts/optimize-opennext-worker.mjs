import fs from "fs";
import path from "path";
import * as esbuild from "esbuild";

const ROOT = process.cwd();
const NEXT_APP_DIR = path.join(ROOT, ".next", "server", "app");
const OPEN_NEXT_DIR = path.join(ROOT, ".open-next");
const ASSETS_DIR = path.join(OPEN_NEXT_DIR, "assets");
const WORKER_JS = path.join(OPEN_NEXT_DIR, "worker.js");

// Strictly verified public static HTML pages safe for Cloudflare Static Assets (0 ms Worker CPU).
// Excludes all authenticated workspaces (/dashboard, /admin, /settings, /profile, /resumes, /projects,
// /progress, /sessions, /onboarding, /interviews/*), dynamic /jobs/*, dynamic sitemaps, and /api/*.
const PUBLIC_STATIC_HTML_ALLOWLIST = new Set([
  "index.html",
  "about.html",
  "ai-interview.html",
  "ai-interviewer.html",
  "ai-interview-feedback.html",
  "ai-interview-for-ai-ml-engineers.html",
  "ai-interview-for-developers.html",
  "ai-interview-for-students.html",
  "ai-interview-practice.html",
  "ai-interview-preparation.html",
  "ai-mock-interview.html",
  "behavioral-ai-interview.html",
  "blog.html",
  "careers.html",
  "careers/agentic-ai-engineer-intern.html",
  "careers/agentic-ai-engineer-intern/apply.html",
  "careers/application-submitted.html",
  "coding.html",
  "coding-interview.html",
  "company.html",
  "contact.html",
  "faq.html",
  "features.html",
  "forgot-password.html",
  "how-it-works.html",
  "interview-prep.html",
  "interview-readiness-checklist.html",
  "login.html",
  "panel.html",
  "practice.html",
  "pricing.html",
  "privacy.html",
  "product.html",
  "refer-and-earn.html",
  "resume-based-interview-practice.html",
  "signup.html",
  "skills.html",
  "system-design.html",
  "system-design-interview.html",
  "technical-ai-interview.html",
  "terms.html",
  "tools.html",
  "tools/online-c-compiler.html",
  "tools/online-cpp-compiler.html",
  "tools/online-java-compiler.html",
  "tools/online-javascript-compiler.html",
  "tools/online-python-compiler.html",
  "voice-ai-interviewer.html",
]);

const STATIC_ROUTE_BODY_MAP = {
  "robots.txt.body": "robots.txt",
  "manifest.webmanifest.body": "manifest.webmanifest",
  "sitemap-pages.xml.body": "sitemap-pages.xml",
  "sitemap-resources.xml.body": "sitemap-resources.xml",
};

function copyPublicStaticHtml() {
  if (!fs.existsSync(NEXT_APP_DIR) || !fs.existsSync(ASSETS_DIR)) {
    throw new Error("Missing .next/server/app or .open-next/assets. Run OpenNext build first.");
  }

  let copiedCount = 0;

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      const rel = path.relative(NEXT_APP_DIR, full).replace(/\\/g, "/");
      if (rel.startsWith("blog/") && rel.endsWith(".html")) {
        const dest = path.join(ASSETS_DIR, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(full, dest);
        copiedCount++;
      } else if (PUBLIC_STATIC_HTML_ALLOWLIST.has(rel)) {
        const dest = path.join(ASSETS_DIR, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(full, dest);
        copiedCount++;
      } else if (STATIC_ROUTE_BODY_MAP[rel]) {
        const dest = path.join(ASSETS_DIR, STATIC_ROUTE_BODY_MAP[rel]);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(full, dest);
        copiedCount++;
      }
    }
  }

  walk(NEXT_APP_DIR);
  console.log(`[optimize-opennext] Offloaded ${copiedCount} verified public static files to .open-next/assets/`);
}

async function buildEdgeApiModule() {
  const entry = path.join(ROOT, "src", "cloudflare", "edgeApiRouter.ts");
  const outfile = path.join(OPEN_NEXT_DIR, "edge-api.mjs");

  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: "esm",
    platform: "browser",
    conditions: ["workerd", "browser", "import"],
    target: "es2022",
    minify: true,
    outfile,
  });

  const sizeKiB = (fs.statSync(outfile).size / 1024).toFixed(2);
  console.log(`[optimize-opennext] Built lightweight .open-next/edge-api.mjs (${sizeKiB} KiB)`);
}

function patchOpenNextWorker() {
  const src = fs.readFileSync(WORKER_JS, "utf8");
  if (src.includes("handleEdgeApi")) {
    console.log("[optimize-opennext] .open-next/worker.js already hooked.");
    return;
  }

  const importLine = `import { handleEdgeApi } from "./edge-api.mjs";\n`;
  const fetchAnchor = "async fetch(request, env, ctx) {";
  if (!src.includes(fetchAnchor)) {
    throw new Error("Unexpected .open-next/worker.js format; missing fetch anchor.");
  }

  const patched =
    importLine +
    src.replace(
      fetchAnchor,
      `${fetchAnchor}\n        const edgeResponse = await handleEdgeApi(request, env, ctx);\n        if (edgeResponse) {\n            return edgeResponse;\n        }`
    );

  fs.writeFileSync(WORKER_JS, patched, "utf8");
  console.log("[optimize-opennext] Hooked lightweight Edge API fast-path into .open-next/worker.js");
}

copyPublicStaticHtml();
await buildEdgeApiModule();
patchOpenNextWorker();
