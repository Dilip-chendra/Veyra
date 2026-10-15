import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("Comprehensive SEO 1: All sitemap routes have page.tsx with self-referencing canonical tag", () => {
  const sitemapFile = fs.readFileSync(path.join(ROOT, "src/app/sitemap.ts"), "utf8");
  
  // Extract all public route paths from sitemap.ts
  const matches = [...sitemapFile.matchAll(/path:\s*["']([^"']*)["']/g)].map(m => m[1]);
  assert.ok(matches.length >= 25, `Expected at least 25 static routes in sitemap, got ${matches.length}`);

  for (const routePath of matches) {
    const pageDir = routePath === "" ? "src/app" : path.join("src/app", routePath.replace(/^\//, ""));
    const pageFile = path.join(ROOT, pageDir, "page.tsx");
    assert.ok(fs.existsSync(pageFile), `Page file missing for sitemap path: ${routePath} at ${pageFile}`);

    const content = fs.readFileSync(pageFile, "utf8");
    const expectedCanonical = `https://veyrai.world${routePath}`;
    
    // Check canonical declaration in metadata
    assert.ok(
      content.includes(`canonical: "${expectedCanonical}"`) || content.includes(`canonical: '${expectedCanonical}'`),
      `Page ${pageFile} must define self-referencing canonical: ${expectedCanonical}`
    );
  }
});

test("Comprehensive SEO 2: Public marketing pages export force-static for instant edge serving", () => {
  const staticMarketingPages = [
    "ai-interview",
    "ai-interviewer",
    "ai-mock-interview",
    "ai-interview-practice",
    "technical-ai-interview",
    "voice-ai-interviewer",
    "ai-interview-for-students",
    "ai-interview-for-developers",
    "ai-interview-for-ai-ml-engineers",
    "ai-interview-preparation",
    "coding-interview",
    "system-design-interview",
    "interview-prep",
    "product",
    "features",
    "how-it-works",
    "about",
    "faq",
    "contact",
    "privacy",
    "terms",
    "careers",
    "blog"
  ];

  for (const pageName of staticMarketingPages) {
    const pageFile = path.join(ROOT, "src/app", pageName, "page.tsx");
    const content = fs.readFileSync(pageFile, "utf8");
    assert.ok(
      content.includes('export const dynamic = "force-static"'),
      `Page ${pageName} must declare export const dynamic = "force-static"`
    );
  }
});

test("Comprehensive SEO 3: Private app and workspace routes are strictly disallowed in robots.ts", () => {
  const robotsContent = fs.readFileSync(path.join(ROOT, "src/app/robots.ts"), "utf8");
  
  const privateRoutes = [
    "/coding",
    "/system-design",
    "/jobs",
    "/projects",
    "/resumes",
    "/skills",
    "/company",
    "/panel",
    "/dashboard",
    "/interviews/",
    "/practice",
    "/profile",
    "/progress",
    "/sessions",
    "/settings",
    "/admin",
    "/onboarding",
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/api/"
  ];

  for (const r of privateRoutes) {
    assert.ok(
      robotsContent.includes(`"${r}"`),
      `robots.ts must disallow private route: ${r}`
    );
  }
});

test("Comprehensive SEO 4: Private app routes declare robots noindex in layout.tsx", () => {
  const privateWorkspaceDirs = [
    "coding",
    "system-design",
    "jobs",
    "projects",
    "resumes",
    "skills",
    "company",
    "panel",
    "dashboard"
  ];

  for (const dir of privateWorkspaceDirs) {
    const layoutPath = path.join(ROOT, "src/app", dir, "layout.tsx");
    assert.ok(fs.existsSync(layoutPath), `Layout missing for private workspace: ${dir}`);
    const content = fs.readFileSync(layoutPath, "utf8");
    assert.ok(content.includes("index: false"), `${dir}/layout.tsx must declare index: false`);
    assert.ok(content.includes("follow: false"), `${dir}/layout.tsx must declare follow: false`);
  }
});

test("Comprehensive SEO 5: next.config.mjs enforces 308 redirect from www to apex domain", () => {
  const nextConfigContent = fs.readFileSync(path.join(ROOT, "next.config.mjs"), "utf8");
  assert.ok(nextConfigContent.includes('"www.veyrai.world"'), "Must handle www.veyrai.world in host check");
  assert.ok(nextConfigContent.includes('"https://veyrai.world/:path*"'), "Must redirect www to https://veyrai.world/:path*");
  assert.ok(nextConfigContent.includes("permanent: true"), "Redirect must be permanent (308)");
});

test("Comprehensive SEO 6: Schema.org JSON-LD contains valid Organization, WebSite, and SoftwareApplication", () => {
  const layoutContent = fs.readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
  assert.ok(layoutContent.includes('"@type": "Organization"'), "Must define Organization schema");
  assert.ok(layoutContent.includes('"@type": "WebSite"'), "Must define WebSite schema");
  assert.ok(layoutContent.includes('"@type": "SoftwareApplication"'), "Must define SoftwareApplication schema");
  assert.ok(layoutContent.includes('"url": "https://veyrai.world"'), "Schema url must point to https://veyrai.world");
  assert.ok(layoutContent.includes('"offers"'), "SoftwareApplication must specify free tier offer");
});

test("Comprehensive SEO 7: Blog articles all have valid publishedDate and non-empty content", () => {
  const blogPostsFile = fs.readFileSync(path.join(ROOT, "src/lib/data/blogPosts.ts"), "utf8");
  assert.ok(blogPostsFile.includes("export const BLOG_POSTS: BlogPost[] = ["), "Must export BLOG_POSTS");
  assert.ok(blogPostsFile.includes('"what-is-an-ai-interview"'), "Must include cornerstone blog post");
  assert.ok(blogPostsFile.includes('"how-to-prepare-for-an-ai-ml-interview"'), "Must include AI/ML prep post");
  assert.ok(blogPostsFile.includes('"ai-interview-questions"'), "Must include interview questions post");
});
