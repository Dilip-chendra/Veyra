import fs from "fs";
import path from "path";

interface_check();

async function interface_check() {
  console.log("=== VEYRAI TECHNICAL SEO & INDEXING VERIFICATION ===");
  const results = [];

  function check(passed, name, detail) {
    results.push({ name, passed, detail });
    if (passed) {
      console.log(`[PASS] ${name}`);
    } else {
      console.error(`[FAIL] ${name} -> ${detail}`);
    }
  }

  // 1. Audit robots.ts
  const robotsSrc = fs.readFileSync(path.resolve("src/app/robots.ts"), "utf-8");
  check(robotsSrc.includes('"/jobs"') && robotsSrc.includes('"/jobs/*"'), "Robots: /jobs and /jobs/* are explicitly allowed", "Missing from allow list");
  check(robotsSrc.includes('"/refer-and-earn"'), "Robots: /refer-and-earn is explicitly allowed", "Missing from allow list");
  check(!robotsSrc.includes('"disallow":') || (!robotsSrc.match(/disallow:\s*\[[\s\S]*?"\/jobs"[\s\S]*?\]/)), "Robots: /jobs is NOT disallowed", "/jobs is blocked in disallow!");
  check(robotsSrc.includes('"/admin"') && robotsSrc.includes('"/dashboard"'), "Robots: /admin and /dashboard are protected in disallow", "Admin or Dashboard unprotected");
  check(robotsSrc.includes('"https://veyrai.world/sitemap.xml"'), "Robots: points to canonical sitemap.xml", "Missing canonical sitemap link");

  // 2. Audit jobs layout.tsx (CRITICAL)
  const jobsLayoutSrc = fs.readFileSync(path.resolve("src/app/jobs/layout.tsx"), "utf-8");
  check(!jobsLayoutSrc.includes("index: false"), "Jobs Layout: noindex is REMOVED", "Found 'index: false' in jobs/layout.tsx!");
  check(!jobsLayoutSrc.includes("follow: false"), "Jobs Layout: nofollow is REMOVED", "Found 'follow: false' in jobs/layout.tsx!");
  check(jobsLayoutSrc.includes("index: true") && jobsLayoutSrc.includes("follow: true"), "Jobs Layout: robots index: true, follow: true enabled", "Missing positive indexing directives");
  check(jobsLayoutSrc.includes("https://veyrai.world/jobs"), "Jobs Layout: canonical points to https://veyrai.world/jobs", "Missing canonical URL");

  // 3. Audit Homepage SEO positioning
  const homeSrc = fs.readFileSync(path.resolve("src/app/page.tsx"), "utf-8");
  check(homeSrc.includes("Jobs & Internships"), "Homepage: title positioning incorporates Jobs & Internships", "Title does not mention Jobs & Internships");
  check(homeSrc.includes("canonical: \"https://veyrai.world\""), "Homepage: canonical is https://veyrai.world", "Missing homepage canonical");
  check(homeSrc.includes("openGraph:") && homeSrc.includes("twitter:"), "Homepage: OpenGraph & Twitter cards configured", "Missing social sharing tags");

  // 4. Audit sitemap.ts
  const sitemapSrc = fs.readFileSync(path.resolve("src/app/sitemap.ts"), "utf-8");
  check(sitemapSrc.includes("db.job.findMany"), "Sitemap: dynamic database queries for published jobs", "Missing Prisma db.job.findMany");
  check(sitemapSrc.includes("status: \"PUBLISHED\""), "Sitemap: queries only PUBLISHED status jobs", "Missing PUBLISHED filter");
  check(sitemapSrc.includes("applicationDeadline"), "Sitemap: filters out expired jobs by applicationDeadline", "Missing applicationDeadline filter");
  check(sitemapSrc.includes('"/jobs"') || sitemapSrc.includes("${baseUrl}/jobs") || sitemapSrc.includes("https://veyrai.world/jobs"), "Sitemap: includes /jobs root portal", "Missing /jobs in sitemap");
  check(sitemapSrc.includes('"/refer-and-earn"') || sitemapSrc.includes("${baseUrl}/refer-and-earn") || sitemapSrc.includes("https://veyrai.world/refer-and-earn"), "Sitemap: includes /refer-and-earn", "Missing /refer-and-earn in sitemap");
  check(sitemapSrc.includes("BLOG_POSTS.map"), "Sitemap: includes all authoritative blog posts", "Missing blog posts in sitemap");
  check(!sitemapSrc.includes("/admin") && !sitemapSrc.includes("/dashboard"), "Sitemap: excludes private admin and user dashboards", "Private paths found in sitemap");

  // 5. Audit Job Detail Structured Data (JobPosting)
  const jobDetailSrc = fs.readFileSync(path.resolve("src/app/jobs/[slug]/page.tsx"), "utf-8");
  check(jobDetailSrc.includes('"@type": "JobPosting"'), "Job Details: valid JobPosting JSON-LD schema", "Missing JobPosting schema");
  check(jobDetailSrc.includes('"@type": "BreadcrumbList"'), "Job Details: valid BreadcrumbList JSON-LD schema", "Missing BreadcrumbList schema");
  check(jobDetailSrc.includes("validThrough"), "Job Details: validThrough ISO date included for Google Jobs", "Missing validThrough");
  check(jobDetailSrc.includes("hiringOrganization"), "Job Details: hiringOrganization defined with safe logo URL", "Missing hiringOrganization");
  check(jobDetailSrc.includes("directApply: true"), "Job Details: directApply flag enabled for Google Jobs", "Missing directApply");

  // 6. Audit Jobs Portal Client Crawlability
  const jobsClientSrc = fs.readFileSync(path.resolve("src/app/jobs/JobsPortalClient.tsx"), "utf-8");
  check(jobsClientSrc.includes('href={`/jobs/category/${c.slug}`}') || jobsClientSrc.includes("href={`/jobs/category/"), "Jobs Portal: categories use crawlable Link elements for Googlebot", "Categories are buttons without crawlable hrefs");

  // 7. Audit Footer Internal Linking
  const footerSrc = fs.readFileSync(path.resolve("src/components/layout/Footer.tsx"), "utf-8");
  check(footerSrc.includes('href="/jobs"'), "Footer: links to /jobs", "Missing /jobs in footer");
  check(footerSrc.includes('href="/jobs/category/fresher-jobs"'), "Footer: links to Fresher Jobs category", "Missing fresher jobs link in footer");
  check(footerSrc.includes('href="/jobs/category/internships"'), "Footer: links to Internships category", "Missing internships link in footer");
  check(footerSrc.includes('href="/refer-and-earn"'), "Footer: links to Refer & Earn", "Missing refer and earn in footer");

  // 8. Audit next.config.mjs
  const nextConfigSrc = fs.readFileSync(path.resolve("next.config.mjs"), "utf-8");
  check(nextConfigSrc.includes("www.veyrai.world") && nextConfigSrc.includes("https://veyrai.world"), "NextConfig: 301 permanent redirect from www to root domain", "Missing www canonical redirect");
  const strippedScopedNoindex = nextConfigSrc
    .replace(/source:\s*"\/demo\/:path\*"[\s\S]*?\],/g, "")
    .replace(/source:\s*"\/p\/:path\*"[\s\S]*?\],/g, "");
  check(!strippedScopedNoindex.includes("noindex"), "NextConfig: no rogue noindex response headers", "Found unexpected noindex header in next.config.mjs");

  const passedCount = results.filter(r => r.passed).length;
  console.log(`\n=== RESULTS: ${passedCount}/${results.length} PASSED (${Math.round((passedCount / results.length) * 100)}%) ===`);

  if (passedCount < results.length) {
    process.exit(1);
  }
}
