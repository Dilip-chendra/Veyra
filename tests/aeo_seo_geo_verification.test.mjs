import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("AEO & GEO: Robots.txt configures dedicated rules for modern AI & search crawlers", () => {
  const robotsPath = path.join(ROOT, "src/app/robots.ts");
  const content = fs.readFileSync(robotsPath, "utf-8");

  // Verify dedicated crawler User-Agents
  const requiredCrawlers = [
    'userAgent: "*"',
    'userAgent: "Googlebot"',
    'userAgent: "Bingbot"',
    'userAgent: "OAI-SearchBot"',
    'userAgent: "ChatGPT-User"',
    'userAgent: "PerplexityBot"',
    'userAgent: "Applebot"',
  ];

  for (const crawler of requiredCrawlers) {
    assert.ok(content.includes(crawler), `robots.ts missing crawler: ${crawler}`);
  }

  // Canonical directives
  assert.ok(content.includes('sitemap: "https://veyrai.world/sitemap.xml"'), "Must specify canonical sitemap");
  assert.ok(content.includes('host: "https://veyrai.world"'), "Must specify canonical host");
  assert.ok(content.includes('"/llms.txt"'), "Must allow /llms.txt");
  assert.ok(content.includes('"/llms-full.txt"'), "Must allow /llms-full.txt");
});

test("AEO & Schema: Global layout includes Sitelinks SearchAction and Founder entity schema", () => {
  const layoutPath = path.join(ROOT, "src/app/layout.tsx");
  const content = fs.readFileSync(layoutPath, "utf-8");

  // WebSite Sitelinks Searchbox
  assert.ok(content.includes('"@type": "SearchAction"'), "WebSite must include SearchAction schema for Google Sitelinks Searchbox");
  assert.ok(content.includes('https://veyrai.world/jobs?q={search_term_string}'), "SearchAction must query Veyrai Jobs");

  // Organization Founder Schema
  assert.ok(content.includes('"Dilip Chendra"'), "Organization must specify founder Dilip Chendra");
  assert.ok(content.includes('"Founder & CEO"'), "Organization must specify founder job title");
  assert.ok(content.includes('"foundingDate": "2026"'), "Organization must specify foundingDate");
});

test("AEO: FAQ page answers core questions and renders FAQPage + BreadcrumbList schema", () => {
  const faqPath = path.join(ROOT, "src/app/faq/page.tsx");
  const content = fs.readFileSync(faqPath, "utf-8");

  // 8 Mandatory AEO questions
  const expectedQuestions = [
    "What is Veyrai?",
    "How does Veyrai AI interview practice work?",
    "Can students practise interviews for free?",
    "Does Veyrai support voice interviews?",
    "Can candidates practise coding interviews?",
    "Does Veyrai support system design interviews?",
    "Where can freshers find internships?",
    "How can candidates improve their interview performance?",
  ];

  for (const q of expectedQuestions) {
    assert.ok(content.includes(q), `FAQ page missing essential AEO query: ${q}`);
  }

  // Schema & Components
  assert.ok(content.includes('"@type": "FAQPage"'), "FAQ page must include FAQPage schema");
  assert.ok(content.includes('"@type": "BreadcrumbList"'), "FAQ page must include BreadcrumbList schema");
  assert.ok(content.includes('<JsonLd'), "FAQ page must render JsonLd component");
  assert.ok(!content.includes("<head>"), "FAQ page must not contain invalid <head> tag inside App Router component");
});

test("AEO: Homepage integrates accessible FAQ section and FAQPage structured data", () => {
  const homePath = path.join(ROOT, "src/app/page.tsx");
  const content = fs.readFileSync(homePath, "utf-8");

  assert.ok(content.includes("LandingFaqSection"), "Landing page must import and render LandingFaqSection");
  assert.ok(content.includes("homeFaqSchema"), "Landing page must define homeFaqSchema");
  assert.ok(content.includes('"@type": "FAQPage"'), "Landing page must include FAQPage schema");

  const componentPath = path.join(ROOT, "src/components/landing/LandingFaqSection.tsx");
  assert.ok(fs.existsSync(componentPath), "LandingFaqSection component file must exist");
});

test("GEO & Trust: About and Contact pages render Schema.org structured data", () => {
  const aboutPath = path.join(ROOT, "src/app/about/page.tsx");
  const aboutContent = fs.readFileSync(aboutPath, "utf-8");
  assert.ok(aboutContent.includes('"@type": "AboutPage"'), "About page must include AboutPage schema");
  assert.ok(aboutContent.includes('"Dilip Chendra"'), "About page must include founder Dilip Chendra schema");

  const contactPath = path.join(ROOT, "src/app/contact/page.tsx");
  const contactContent = fs.readFileSync(contactPath, "utf-8");
  assert.ok(contactContent.includes('"@type": "ContactPage"'), "Contact page must include ContactPage schema");
  assert.ok(contactContent.includes('"ContactPoint"'), "Contact page must include ContactPoint schema");
});

test("GEO: Machine context files (llms.txt and llms-full.txt) exist and contain authoritative facts", () => {
  const llmsPath = path.join(ROOT, "public/llms.txt");
  const llmsFullPath = path.join(ROOT, "public/llms-full.txt");

  assert.ok(fs.existsSync(llmsPath), "public/llms.txt must exist");
  assert.ok(fs.existsSync(llmsFullPath), "public/llms-full.txt must exist");

  const text1 = fs.readFileSync(llmsPath, "utf-8");
  const text2 = fs.readFileSync(llmsFullPath, "utf-8");

  assert.ok(text1.includes("https://veyrai.world"), "llms.txt must reference canonical domain");
  assert.ok(text1.includes("Dilip Chendra"), "llms.txt must reference founder Dilip Chendra");
  assert.ok(text1.includes("700+ registered accounts"), "llms.txt must include verified database member metrics");
  assert.ok(text1.includes("140+ AI interviews evaluated"), "llms.txt must include verified database interview metrics");
  assert.ok(text1.includes("Jobs & Internships Hub"), "llms.txt must document Jobs Hub");
  assert.ok(text1.includes("Online Compilers"), "llms.txt must document online compilers");

  assert.ok(text2.includes("https://veyrai.world"), "llms-full.txt must reference canonical domain");
  assert.ok(text2.includes("Elena Rostova"), "llms-full.txt must document Elena Rostova persona");
  assert.ok(text2.includes("Marcus Vance"), "llms-full.txt must document Marcus Vance persona");
});

test("IndexNow & Bing Quality: Key file is hosted at root and metadata lengths satisfy search guidelines", () => {
  const keyPath = path.join(ROOT, "public/aba0f6d003a7494398d42609ff3e17a7.txt");
  assert.ok(fs.existsSync(keyPath), "IndexNow key file must exist in public/ directory");
  const keyContent = fs.readFileSync(keyPath, "utf-8").trim();
  assert.equal(keyContent, "aba0f6d003a7494398d42609ff3e17a7", "Key file must contain exact API key");

  // Verify robots.ts allows the key file
  const robotsPath = path.join(ROOT, "src/app/robots.ts");
  const robotsContent = fs.readFileSync(robotsPath, "utf-8");
  assert.ok(
    robotsContent.includes("/aba0f6d003a7494398d42609ff3e17a7.txt"),
    "robots.ts must allow the IndexNow verification key file"
  );

  // Check critical URLs for Bing description bounds (25 <= length <= 160)
  const filesToCheck = [
    "src/app/jobs/page.tsx",
    "src/app/pricing/page.tsx",
    "src/app/faq/page.tsx",
    "src/app/about/page.tsx",
    "src/app/contact/page.tsx",
    "src/app/page.tsx",
  ];

  for (const f of filesToCheck) {
    const content = fs.readFileSync(path.join(ROOT, f), "utf-8");
    const descMatch = content.match(/description:\s*["'`]([\s\S]*?)["'`]/);
    assert.ok(descMatch, `${f} must have meta description`);
    const cleanDesc = descMatch[1].replace(/\n/g, " ").replace(/\s+/g, " ").trim();
    assert.ok(
      cleanDesc.length >= 25 && cleanDesc.length <= 160,
      `${f} description length (${cleanDesc.length}) violates search limits (25-160): "${cleanDesc}"`
    );

    const titleMatch = content.match(/title:\s*["'`]([^"'`]+)["'`]/);
    if (titleMatch) {
      const cleanTitle = titleMatch[1].trim();
      assert.ok(
        cleanTitle.length <= 60,
        `${f} title length (${cleanTitle.length}) exceeds 60 characters: "${cleanTitle}"`
      );
    }
  }
});

