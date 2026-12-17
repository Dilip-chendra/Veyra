import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("SEOptimer Audit Fix 1: Title Tag is between 50 and 60 characters", () => {
  const pageContent = fs.readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf8");
  const titleMatch = pageContent.match(/title:\s*["']([^"']+)["']/);
  assert.ok(titleMatch, "Page metadata must define title");

  const title = titleMatch[1];
  assert.ok(
    title.length >= 50 && title.length <= 60,
    `Title length must be between 50 and 60 characters. Got ${title.length} ("${title}")`
  );
  assert.ok(title.includes("Veyrai"), "Title must contain brand name Veyrai");
});

test("SEOptimer Audit Fix 2: Meta Description is between 120 and 160 characters", () => {
  const pageContent = fs.readFileSync(path.join(ROOT, "src/app/page.tsx"), "utf8");
  const descMatch = pageContent.match(/description:\s*\n?\s*["']([^"']+)["']/);
  assert.ok(descMatch, "Page metadata must define description");

  const desc = descMatch[1].replace(/\s+/g, " ").trim();
  assert.ok(
    desc.length >= 120 && desc.length <= 160,
    `Meta description length must be between 120 and 160 characters. Got ${desc.length} ("${desc}")`
  );
  assert.ok(desc.includes("Veyrai"), "Meta description must contain Veyrai");
});

test("SEOptimer Audit Fix 3: Heading Structure has no skipped heading levels (H1 -> H2 -> H3 -> H4)", () => {
  const reportPreviewContent = fs.readFileSync(
    path.join(ROOT, "src/components/landing/ReportPreview.tsx"),
    "utf8"
  );
  // Verify that tabs inside ReportPreview use h3 (not h4) and roadmap steps use h4 (not h5)
  assert.ok(
    reportPreviewContent.includes("<h3 className=\"text-base font-bold text-slate-900\">{turns[selectedTurn].topic}</h3>"),
    "Turn topic must use h3"
  );
  assert.ok(
    reportPreviewContent.includes("<h3 className=\"text-base font-bold text-slate-900 mb-4\">Granular Technical Matrix</h3>"),
    "Technical matrix must use h3"
  );
  assert.ok(
    reportPreviewContent.includes("<h3 className=\"text-base font-bold text-slate-900\">Your Tailored 7-Day Sprint Curriculum</h3>"),
    "Sprint curriculum must use h3"
  );
  assert.ok(
    reportPreviewContent.includes("<h4 className=\"text-sm font-bold text-slate-900 mb-1\">{step.title}</h4>"),
    "Curriculum step must use h4"
  );
  assert.ok(!reportPreviewContent.includes("<h5"), "ReportPreview must not contain h5");
});

test("SEOptimer Audit Fix 4: llms.txt and llms-full.txt files exist in public/ for GEO", () => {
  const llmsTxtPath = path.join(ROOT, "public/llms.txt");
  const llmsFullTxtPath = path.join(ROOT, "public/llms-full.txt");

  assert.ok(fs.existsSync(llmsTxtPath), "public/llms.txt must exist");
  assert.ok(fs.existsSync(llmsFullTxtPath), "public/llms-full.txt must exist");

  const llmsTxt = fs.readFileSync(llmsTxtPath, "utf8");
  assert.ok(llmsTxt.includes("# Veyrai"), "llms.txt must include # Veyrai");
  assert.ok(llmsTxt.includes("https://veyrai.world/ai-mock-interview"), "llms.txt must link key hubs");

  const robotsTxt = fs.readFileSync(path.join(ROOT, "src/app/robots.ts"), "utf8");
  assert.ok(robotsTxt.includes('"/llms.txt"'), "robots.ts must allow /llms.txt");
});

test("SEOptimer Audit Fix 5: Footer links active social profiles (LinkedIn, X, YouTube) and disables unlinked profiles (Instagram, GitHub)", () => {
  const footerContent = fs.readFileSync(path.join(ROOT, "src/components/layout/Footer.tsx"), "utf8");

  assert.ok(footerContent.includes("https://www.linkedin.com/company/veyrai369"), "Footer must link LinkedIn to veyrai369");
  assert.ok(footerContent.includes("https://x.com/Dilipchendra369"), "Footer must link X to Dilipchendra369");
  assert.ok(footerContent.includes("https://www.youtube.com/channel/UCa6Y_7i7XSMeP7noyN-_rDw"), "Footer must link YouTube to channel");

  // Verify Instagram and GitHub are unclickable spans
  assert.ok(footerContent.includes('aria-label="Veyrai on Instagram (Unlinked)"'), "Instagram button must be unlinked");
  assert.ok(footerContent.includes('aria-label="Veyrai on GitHub (Unlinked)"'), "GitHub button must be unlinked");
  assert.ok(!footerContent.includes('href="https://www.instagram.com/'), "Footer must not contain clickable Instagram href");
  assert.ok(!footerContent.includes('href="https://github.com/Dilip-chendra/Veyra"'), "Footer must not contain clickable GitHub href");
});

test("SEOptimer Audit Fix 6: Business Address and Phone number are present on site and in schema", () => {
  const footerContent = fs.readFileSync(path.join(ROOT, "src/components/layout/Footer.tsx"), "utf8");
  assert.ok(footerContent.includes("Hyderabad, Telangana"), "Footer must display location/address");
  assert.ok(footerContent.includes("founder@veyrai.world"), "Footer must display contact email");
  assert.ok(footerContent.includes("+91 70754 64029"), "Footer must display phone number");

  const layoutContent = fs.readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
  assert.ok(layoutContent.includes('"@type": "LocalBusiness"'), "JSON-LD must include LocalBusiness schema");
  assert.ok(layoutContent.includes('"telephone": "+91-7075464029"'), "JSON-LD must include telephone");
  assert.ok(layoutContent.includes('"contactPoint"'), "JSON-LD must include contactPoint");
});

test("SEOptimer Audit Fix 7: Analytics tool (Google Analytics) is implemented via GoogleAnalyticsConsent in layout.tsx", () => {
  const layoutContent = fs.readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
  const gaContent = fs.readFileSync(
    path.join(ROOT, "src/components/analytics/GoogleAnalyticsConsent.tsx"),
    "utf8"
  );
  assert.ok(layoutContent.includes("<GoogleAnalyticsConsent"), "Layout must mount GoogleAnalyticsConsent");
  assert.ok(gaContent.includes("googletagmanager.com/gtag/js"), "GoogleAnalyticsConsent must load Google Analytics gtag.js");
  assert.ok(gaContent.includes("window.dataLayer = window.dataLayer || [];"), "GoogleAnalyticsConsent must initialize dataLayer");
});

test("SEOptimer Audit Fix 8: Cumulative Layout Shift (CLS) prevention in HeroExperience.tsx", () => {
  const heroContent = fs.readFileSync(path.join(ROOT, "src/components/landing/HeroExperience.tsx"), "utf8");
  // Ensure headlineText is pre-populated with initial phrase so SSR has full height immediately
  assert.ok(
    heroContent.includes("useState(TYPEWRITER_PHRASES[0])"),
    "Hero headlineText must initialize with first phrase to prevent CLS"
  );
  assert.ok(
    !heroContent.includes("const [headlineText, setHeadlineText] = useState(\"\");"),
    "Hero headlineText must not initialize empty"
  );
  // Ensure probeText is initialized non-empty
  assert.ok(
    !heroContent.includes("const [probeText, setProbeText] = useState(\"\");"),
    "Hero probeText must not initialize empty"
  );
});
