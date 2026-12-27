import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { STATIC_CORE_PAGES } from "../src/lib/seo/sitemapCore.ts";

const ROOT = process.cwd();

const NEW_PUBLIC_ROUTES = [
  { route: "/students", file: "src/app/students/page.tsx", html: "students.html" },
  { route: "/business", file: "src/app/business/page.tsx", html: "business.html" },
  { route: "/white-label", file: "src/app/white-label/page.tsx", html: "white-label.html" },
  { route: "/white-label/demo", file: "src/app/white-label/demo/page.tsx", html: "white-label/demo.html" },
  { route: "/solutions/education", file: "src/app/solutions/education/page.tsx", html: "solutions/education.html" },
  { route: "/solutions/training", file: "src/app/solutions/training/page.tsx", html: "solutions/training.html" },
  { route: "/solutions/recruitment", file: "src/app/solutions/recruitment/page.tsx", html: "solutions/recruitment.html" },
  { route: "/solutions/enterprise", file: "src/app/solutions/enterprise/page.tsx", html: "solutions/enterprise.html" },
  { route: "/partners", file: "src/app/partners/page.tsx", html: "partners.html" },
  { route: "/book-demo", file: "src/app/book-demo/page.tsx", html: "book-demo.html" },
];

test("Phase 1 Public Routes: all 10 commercial & white-label pages exist, are force-static, and included in sitemap + static allowlist", () => {
  const staticPaths = new Set(STATIC_CORE_PAGES.map((p) => p.path));
  const optimizerSrc = fs.readFileSync(path.join(ROOT, "scripts/optimize-opennext-worker.mjs"), "utf8");

  for (const item of NEW_PUBLIC_ROUTES) {
    const absPath = path.join(ROOT, item.file);
    assert.ok(fs.existsSync(absPath), `Missing page file ${item.file}`);
    const src = fs.readFileSync(absPath, "utf8");
    assert.ok(src.includes('export const dynamic = "force-static"'), `${item.file} must use force-static`);
    assert.ok(
      src.includes(`https://veyrai.world${item.route}`),
      `${item.file} must declare canonical URL https://veyrai.world${item.route}`
    );
    assert.ok(staticPaths.has(item.route), `STATIC_CORE_PAGES must include ${item.route}`);
    assert.ok(
      optimizerSrc.includes(`"${item.html}"`),
      `PUBLIC_STATIC_HTML_ALLOWLIST must include ${item.html}`
    );
  }
});

test("InteractiveBrandingStudio: enforces non-SVG upload, URL cleanup, explicit disclaimer, zero jargon, and demo handoff", () => {
  const studioSrc = fs.readFileSync(
    path.join(ROOT, "src/components/whitelabel/InteractiveBrandingStudio.tsx"),
    "utf8"
  );

  assert.ok(studioSrc.includes("image/svg+xml"), "Must explicitly detect and reject image/svg+xml uploads");
  assert.ok(studioSrc.includes("URL.revokeObjectURL"), "Must clean up temporary object URLs");
  assert.ok(studioSrc.includes("2 * 1024 * 1024"), "Must enforce 2 MB max upload size");
  assert.ok(
    studioSrc.includes("Demonstration preview only — this does not create a live platform automatically."),
    "Must show clear preview-only disclaimer"
  );
  assert.ok(!/white[\s-]label/i.test(studioSrc), "Customer-facing Brand Studio must avoid White Label jargon");
  assert.ok(studioSrc.includes("/book-demo?"), "Must pass customized config to /book-demo");
  assert.ok(!studioSrc.includes("fetch("), "Branding Studio must run purely client-side without persistence API calls");
});

test("Your Studio Page: uses optimized supplied intelligence artwork and plain-English headings", () => {
  const studioExp = fs.readFileSync(
    path.join(ROOT, "src/components/studio/YourStudioExperience.tsx"),
    "utf8"
  );
  assert.ok(studioExp.includes("/images/studio/veyrai-studio-intelligence.webp"));
  assert.ok(studioExp.includes("YOUR OWN AI PLATFORM."));
  assert.ok(studioExp.includes("Powered by Veyrai."));
  assert.ok(studioExp.includes("You grow your business. We take care of the technology."));
  assert.ok(studioExp.includes("YOUR OWN AI PLATFORM,"));
  assert.ok(studioExp.includes("FROM YOUR IDEA TO"));
  assert.ok(fs.existsSync(path.join(ROOT, "public/images/studio/veyrai-studio-intelligence.webp")));
  assert.ok(fs.existsSync(path.join(ROOT, "public/images/studio/veyrai-studio-intelligence-md.webp")));
  assert.ok(fs.existsSync(path.join(ROOT, "public/images/studio/veyrai-studio-intelligence-sm.webp")));
});

test("Public UI Components: eliminate White Label jargon across customer-facing pages & nav", () => {
  for (const rel of [
    "src/components/layout/Navbar.tsx",
    "src/components/layout/Footer.tsx",
    "src/components/landing/AudiencePathwaysSection.tsx",
    "src/components/landing/WhiteLabelShowcaseSection.tsx",
    "src/components/whitelabel/LandingBrandingPreviewSection.tsx",
    "src/app/white-label/page.tsx",
    "src/app/white-label/demo/page.tsx",
    "src/app/business/page.tsx",
    "src/app/book-demo/page.tsx",
    "src/app/partners/page.tsx",
    "src/app/pricing/page.tsx",
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    // Strip URL paths / route imports / internal identifiers so we only test visible copy
    const visibleTextCheck = src
      .replace(/\/white-label(\/demo)?/g, "")
      .replace(/WHITE_LABEL_ENQUIRY/g, "")
      .replace(/WhiteLabel[A-Za-z]*/g, "")
      .replace(/whiteLabel[A-Za-z]*/g, "");
    assert.ok(
      !/white[\s-]label/i.test(visibleTextCheck),
      `Visible copy in ${rel} should use clear Brand Studio / Your Own Platform naming without 'White Label'`
    );
  }
});

test("Homepage Hero & Commercial Sections: preserve existing SEO/OAuth contracts and expose new pathways", () => {
  const heroSrc = fs.readFileSync(path.join(ROOT, "src/components/landing/HeroExperience.tsx"), "utf8");
  const homeSrc = fs.readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf8");

  assert.ok(heroSrc.includes("Veyrai — The Human AI Interviewer"), "Hero H1 contract must remain intact");
  assert.ok(heroSrc.includes('window.location.replace("/dashboard")'), "Candidate redirect must remain intact");
  assert.ok(heroSrc.includes("AIProviderOrbit"), "Hero 9-logo AI ecosystem orbit must remain intact");
  assert.equal(heroSrc.includes("StartupProgramSupporters"), false, "Hero must not duplicate Footer StartupProgramSupporters");
  assert.ok(heroSrc.includes('href="/business"'), "Hero must expose business pathway CTA");
  assert.ok(heroSrc.includes('href="/white-label/demo"'), "Hero must expose interactive branding studio CTA");

  assert.ok(homeSrc.includes("<AudiencePathwaysSection />"), "Homepage must render AudiencePathwaysSection");
  assert.ok(homeSrc.includes("<WhiteLabelShowcaseSection />"), "Homepage must render WhiteLabelShowcaseSection");
  assert.ok(homeSrc.includes("<LandingBrandingPreviewSection />"), "Homepage must render LandingBrandingPreviewSection");
});

test("Navbar & Footer: preserve interview suppression, Founder/Co-Founder RBAC, and add commercial navigation", () => {
  const navbarSrc = fs.readFileSync(path.join(ROOT, "src/components/layout/Navbar.tsx"), "utf8");
  const footerSrc = fs.readFileSync(path.join(ROOT, "src/components/layout/Footer.tsx"), "utf8");

  assert.ok(
    navbarSrc.includes('pathname.includes("/live") || pathname === "/edge-shell/interview-live"'),
    "Navbar must stay suppressed inside live interview & edge shell routes"
  );
  assert.ok(navbarSrc.includes('href="/white-label"'), "Navbar must link to /white-label");
  assert.ok(navbarSrc.includes('href="/business"'), "Navbar must link to /business");
  assert.ok(navbarSrc.includes('href="/book-demo"'), "Navbar must link to /book-demo");
  assert.ok(navbarSrc.includes('href="/students"'), "Navbar must link to /students");

  assert.ok(footerSrc.includes('href="/white-label/demo"'), "Footer must link to /white-label/demo");
  assert.ok(footerSrc.includes('href="/solutions/education"'), "Footer must link to /solutions/education");
  assert.ok(footerSrc.includes('href="/partners"'), "Footer must link to /partners");
});

test("Contact API: supports commercial demo categories, metadata, and honeypot protection without DB migration", () => {
  const contactSrc = fs.readFileSync(path.join(ROOT, "src/app/api/contact/route.ts"), "utf8");
  assert.ok(contactSrc.includes('"WHITE_LABEL_ENQUIRY"'));
  assert.ok(contactSrc.includes('"BUSINESS_DEMO"'));
  assert.ok(contactSrc.includes('"PARTNER_PROGRAM"'));
  assert.ok(contactSrc.includes("honeypot"), "Contact API must support anti-spam honeypot field");
  assert.ok(contactSrc.includes("db.auditEvent.create"), "Must continue logging into existing AuditEvent table");
});

test("Dynamic Sitemap Routes: explicitly marked force-dynamic for DB-free CI build safety", () => {
  for (const file of [
    "src/app/sitemap-categories.xml/route.ts",
    "src/app/sitemap-jobs.xml/route.ts",
    "src/app/sitemap-companies.xml/route.ts",
  ]) {
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    assert.ok(src.includes('export const dynamic = "force-dynamic"'), `${file} must be force-dynamic`);
  }
});
