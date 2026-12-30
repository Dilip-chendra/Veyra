import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("SEO & Discovery: Canonical production domain is veyrai.world", () => {
  const layoutPath = path.join(ROOT, "src/app/layout.tsx");
  const layoutContent = fs.readFileSync(layoutPath, "utf-8");
  
  assert.match(layoutContent, /new URL\("https:\/\/veyrai\.world"\)/, "metadataBase must be https://veyrai.world");
  assert.match(layoutContent, /https:\/\/veyrai\.world/, "Canonical URL must reference veyrai.world");
  assert.match(layoutContent, /Veyrai — AI Interviewer & Interview Practice Platform/, "Default title must establish Veyrai brand");
});

test("SEO & Discovery: JSON-LD Schemas present for Organization, WebSite, and SoftwareApplication", () => {
  const layoutPath = path.join(ROOT, "src/app/layout.tsx");
  const layoutContent = fs.readFileSync(layoutPath, "utf-8");

  assert.ok(layoutContent.includes('"@type": "Organization"'), "Must include Organization schema");
  assert.ok(layoutContent.includes('"name": "Veyrai"'), "Organization must be named Veyrai");
  assert.ok(layoutContent.includes('"@type": "WebSite"'), "Must include WebSite schema");
  assert.ok(layoutContent.includes('"@type": "SoftwareApplication"'), "Must include SoftwareApplication schema");
  assert.ok(layoutContent.includes('application/ld+json'), "Must render application/ld+json script tag");
});

test("SEO & Discovery: sitemap.ts contains all canonical public pages", () => {
  const sitemapPath = path.join(ROOT, "src/app/sitemap.ts");
  const sitemapContent = fs.readFileSync(sitemapPath, "utf-8");
  
  const expectedPaths = [
    'path: ""',
    'path: "/ai-interview"',
    'path: "/ai-interviewer"',
    'path: "/ai-mock-interview"',
    'path: "/ai-interview-practice"',
    'path: "/technical-ai-interview"',
    'path: "/voice-ai-interviewer"',
    'path: "/ai-interview-for-students"',
    'path: "/ai-interview-for-developers"',
    'path: "/ai-interview-for-ai-ml-engineers"',
    'path: "/ai-interview-preparation"',
    'path: "/coding-interview"',
    'path: "/system-design-interview"',
    'path: "/interview-prep"',
    'path: "/product"',
    'path: "/features"',
    'path: "/how-it-works"',
    'path: "/pricing"',
    'path: "/careers"',
    'path: "/about"',
    'path: "/faq"',
    'path: "/contact"',
    'path: "/privacy"',
    'path: "/terms"',
    'path: "/blog"',
  ];

  assert.match(sitemapContent, /baseUrl\s*=\s*"https:\/\/veyrai\.world"/, "Base URL must be https://veyrai.world");
  for (const exp of expectedPaths) {
    assert.ok(sitemapContent.includes(exp), `Sitemap missing expected canonical path: ${exp}`);
  }
});

test("SEO & Discovery: robots.ts correctly specifies allow, disallow, sitemap and host", () => {
  const robotsPath = path.join(ROOT, "src/app/robots.ts");
  const robotsContent = fs.readFileSync(robotsPath, "utf-8");

  assert.match(robotsContent, /sitemap:\s*"https:\/\/veyrai\.world\/sitemap\.xml"/, "Robots sitemap directive must match canonical domain");
  assert.match(robotsContent, /host:\s*"https:\/\/veyrai\.world"/, "Robots host directive must match canonical domain");

  const requiredDisallows = [
    '"/dashboard"',
    '"/interviews/"',
    '"/profile"',
    '"/progress"',
    '"/sessions"',
    '"/settings"',
    '"/admin"',
    '"/onboarding"',
    '"/forgot-password"',
    '"/reset-password"',
  ];

  for (const d of requiredDisallows) {
    assert.ok(robotsContent.includes(d), `Robots must disallow private route: ${d}`);
  }
});

test("SEO & Discovery: Private routes enforce robots noindex and nofollow", () => {
  const privateLayoutDirs = [
    "dashboard",
    "interviews",
    "profile",
    "progress",
    "sessions",
    "settings",
    "admin",
    "onboarding",
    "company",
    "panel",
    "practice",
    "forgot-password",
    "reset-password",
    "coding",
    "system-design",
    "projects",
    "resumes",
    "skills",
  ];

  for (const dir of privateLayoutDirs) {
    const layoutFile = path.join(ROOT, "src/app", dir, "layout.tsx");
    assert.ok(fs.existsSync(layoutFile), `Layout file missing for private route: ${dir}`);
    const content = fs.readFileSync(layoutFile, "utf-8");
    assert.match(content, /index:\s*false/, `${dir}/layout.tsx must specify index: false`);
    assert.match(content, /follow:\s*false/, `${dir}/layout.tsx must specify follow: false`);
  }
});

test("SEO & Discovery: Public Jobs portal permits indexing and follow", () => {
  const layoutFile = path.join(ROOT, "src/app/jobs/layout.tsx");
  assert.ok(fs.existsSync(layoutFile), "Layout file missing for public route: jobs");
  const content = fs.readFileSync(layoutFile, "utf-8");
  assert.match(content, /index:\s*true/, "jobs/layout.tsx must specify index: true");
  assert.match(content, /follow:\s*true/, "jobs/layout.tsx must specify follow: true");
});

test("SEO & Discovery: Homepage H1 contains Veyrai talent positioning", () => {
  const heroPath = path.join(ROOT, "src/components/landing/HeroExperience.tsx");
  const heroContent = fs.readFileSync(heroPath, "utf-8");

  assert.match(heroContent, /<h1[\s\S]*?VEYRAI[\s\S]*?SKILLS[\s\S]*?SPEAK[\s\S]*?<\/h1>/, "H1 must contain brand title and SKILLS SPEAK headline");
});

test("SEO & Discovery: OpenGraph card exists and is non-empty", () => {
  const ogPath = path.join(ROOT, "public/og-image.png");
  assert.ok(fs.existsSync(ogPath), "public/og-image.png must exist");
  const stats = fs.statSync(ogPath);
  assert.ok(stats.size > 5000, `og-image.png must be a valid non-empty image (size=${stats.size})`);
});

test("SEO & Discovery: Zero stale references to old domains or ports in src/", () => {
  function scanDir(dir) {
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const f of files) {
      const full = path.join(dir, f.name);
      if (f.isDirectory()) {
        scanDir(full);
      } else if (/\.(tsx|ts|js|mjs|jsx|json)$/.test(f.name)) {
        const text = fs.readFileSync(full, "utf-8");
        assert.ok(!text.includes("veyrai.xyz"), `Found stale domain 'veyrai.xyz' in ${full}`);
      }
    }
  }

  scanDir(path.join(ROOT, "src"));
});

test("SEO & Discovery: Homepage uniquely holds priority 1.0 and Navbar renders crawlable dropdown links", () => {
  const sitemapCore = fs.readFileSync(path.join(ROOT, "src/lib/seo/sitemapCore.ts"), "utf-8");
  const sitemapTs = fs.readFileSync(path.join(ROOT, "src/app/sitemap.ts"), "utf-8");

  const coreTopPriority = [...sitemapCore.matchAll(/priority:\s*1\.0/g)];
  const appTopPriority = [...sitemapTs.matchAll(/priority:\s*1\.0/g)];
  assert.equal(coreTopPriority.length, 1, "Only homepage should have priority 1.0 in sitemapCore.ts");
  assert.equal(appTopPriority.length, 1, "Only homepage should have priority 1.0 in sitemap.ts");

  const navbarSrc = fs.readFileSync(path.join(ROOT, "src/components/layout/Navbar.tsx"), "utf-8");
  assert.ok(!navbarSrc.includes('{publicMenuOpen === "platform" &&'), "Navbar platform dropdown links must stay mounted in SSR HTML for crawlers");
  assert.ok(!navbarSrc.includes('{publicMenuOpen === "solutions" &&'), "Navbar solutions dropdown links must stay mounted in SSR HTML for crawlers");
  assert.ok(!navbarSrc.includes('{publicMenuOpen === "careers" &&'), "Navbar careers dropdown links must stay mounted in SSR HTML for crawlers");
});

test("SEO & Discovery: Homepage promotes Veyrai hero thumbnail and excludes third-party partner icons from snippets", () => {
  const homeSrc = fs.readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf-8");
  assert.ok(
    homeSrc.includes('thumbnail: "https://veyrai.world/hero/veyrai-skill-assessment-hero.webp"'),
    "Homepage must declare Veyrai hero visual as SERP thumbnail meta"
  );
  assert.ok(homeSrc.includes("primaryImageOfPage"), "Homepage WebPage schema must declare primaryImageOfPage");

  const orbitSrc = fs.readFileSync(path.join(ROOT, "src/components/ai/AIProviderOrbit.tsx"), "utf-8");
  assert.ok(orbitSrc.includes("data-nosnippet"), "AIProviderOrbit logo strip must use data-nosnippet so third-party icons never become SERP thumbnails");
  assert.equal(/\bpriority\b/.test(orbitSrc), false, "AIProviderOrbit must not preload third-party ecosystem icons above the Veyrai hero");
});

test("SEO & Discovery: No heading hierarchy skips, custom 404 exists, and no broken blog preview image", () => {
  const heroSrc = fs.readFileSync(path.join(ROOT, "src/components/landing/HeroExperience.tsx"), "utf-8");
  assert.equal(/<h4\b/.test(heroSrc), false, "HeroExperience must not skip h2 -> h4");

  const mdSrc = fs.readFileSync(path.join(ROOT, "src/components/ui/MarkdownRenderer.tsx"), "utf-8");
  assert.ok(mdSrc.includes('trimmed.startsWith("### ")') && mdSrc.includes("<h2"), "MarkdownRenderer must render top-level blog sections as h2");

  const bannerSrc = fs.readFileSync(path.join(ROOT, "src/components/promotions/FoundingAccessBanner.tsx"), "utf-8");
  assert.equal(/<h3\b/.test(bannerSrc), false, "FoundingAccessBanner must not skip h1 -> h3 on pricing page");

  const blogSlugSrc = fs.readFileSync(path.join(ROOT, "src/app/blog/[slug]/page.tsx"), "utf-8");
  assert.equal(blogSlugSrc.includes("veyrai-preview.png"), false, "Blog posts must not reference legacy veyrai-preview.png");

  const notFoundSrc = fs.readFileSync(path.join(ROOT, "src/app/not-found.tsx"), "utf-8");
  assert.ok(notFoundSrc.includes("index: false"), "Custom 404 page must declare noindex");

  const llmsSrc = fs.readFileSync(path.join(ROOT, "public/llms.txt"), "utf-8");
  assert.ok(llmsSrc.includes("/api/system/public-metrics"), "llms.txt must cite live telemetry endpoint");
});
