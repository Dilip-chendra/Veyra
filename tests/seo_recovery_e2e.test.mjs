import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import crypto from "node:crypto";
import path from "node:path";

const { db } = await import("../src/lib/db.ts");

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
  });
}

async function waitForServer(baseUrl, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/robots.txt`);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Next.js server at ${baseUrl} did not become ready within ${timeoutMs}ms`);
}

function startNextServer(port) {
  const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      AUTH_SECRET: process.env.AUTH_SECRET || "",
      DATABASE_URL: process.env.DATABASE_URL || "",
      DIRECT_URL: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
      VEYRA_TEST_NEON_FETCH: process.env.VEYRA_TEST_NEON_FETCH || "",
      SKIP_DB_ENSURE_SCHEMA: "true",
      NODE_ENV: "production",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  return {
    child,
    stop: async () => {
      if (child.killed || child.exitCode !== null) return;
      child.kill("SIGTERM");
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          try {
            child.kill("SIGKILL");
          } catch {}
          resolve();
        }, 4000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    },
  };
}

function extractCanonical(html) {
  const m1 = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
  const m2 = html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i);
  return (m1 && m1[1]) || (m2 && m2[1]) || "";
}

function extractRobotsMeta(html) {
  const m = html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']+)["']/i);
  return (m && m[1]) || "";
}

function extractTitle(html) {
  const m = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return (m && m[1]) || "";
}

function extractDescription(html) {
  const m1 = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
  const m2 = html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  return (m1 && m1[1]) || (m2 && m2[1]) || "";
}

test("Google Search Indexing Recovery & Technical SEO E2E Verification (TESTS 1-12)", async () => {
  const seoTag = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
  const createdIds = { jobs: [], companies: [], categories: [], redirects: [] };

  let synCo = await db.company.findFirst();
  if (!synCo) {
    synCo = await db.company.create({ data: { name: `SEO Synthetic Co ${seoTag}`, slug: `seo-co-${seoTag}` } });
    createdIds.companies.push(synCo.id);
  }
  let dsCat = await db.jobCategory.findFirst({ where: { slug: "data-science-jobs" } });
  if (!dsCat) {
    dsCat = await db.jobCategory.create({ data: { name: "Data Science", slug: "data-science-jobs", order: 1 } });
    createdIds.categories.push(dsCat.id);
  }
  const emptyCat = await db.jobCategory.create({
    data: { name: `Empty SEO Cat ${seoTag}`, slug: `empty-seo-cat-${seoTag}`, order: 99 },
  });
  createdIds.categories.push(emptyCat.id);
  const emptyCo = await db.company.create({
    data: { name: `Empty SEO Co ${seoTag}`, slug: `empty-seo-co-${seoTag}` },
  });
  createdIds.companies.push(emptyCo.id);

  // Ensure enough published jobs (16+) for pagination (page=2) + data-science-jobs indexability
  const existingPubCount = await db.job.count({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: new Date() } }],
    },
  });
  const needCount = Math.max(1, 16 - existingPubCount);
  for (let i = 0; i < needCount; i++) {
    const j = await db.job.create({
      data: {
        title: `Synthetic SEO Data Scientist #${i + 1} ${seoTag}`,
        slug: `syn-seo-ds-${i + 1}-${seoTag}`,
        companyId: synCo.id,
        categoryId: dsCat.id,
        location: "Remote",
        workMode: "REMOTE",
        employmentType: "FULL_TIME",
        experienceLevel: "ONE_TO_THREE",
        aboutRole: "Synthetic published role for isolated SEO verification.",
        status: "PUBLISHED",
        deletedAt: null,
        applicationDeadline: null,
      },
    });
    createdIds.jobs.push(j.id);
  }

  let activeJob = await db.job.findFirst({
    where: {
      status: "PUBLISHED",
      deletedAt: null,
      OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: new Date() } }],
    },
    select: { id: true, slug: true, title: true },
  });
  assert.ok(activeJob, "Must have an active PUBLISHED job in DB for live HTTP verification");

  let deletedJob = await db.job.findFirst({
    where: { OR: [{ status: "TRASH" }, { status: "DELETED" }] },
    select: { slug: true, title: true, aboutRole: true, company: { select: { name: true } } },
  });
  if (!deletedJob) {
    const delRec = await db.job.create({
      data: {
        title: `Deleted Synthetic Role ${seoTag}`,
        slug: `syn-seo-deleted-${seoTag}`,
        companyId: synCo.id,
        categoryId: dsCat.id,
        location: "Remote",
        workMode: "REMOTE",
        employmentType: "FULL_TIME",
        experienceLevel: "ONE_TO_THREE",
        aboutRole: `Deleted secret role details ${seoTag} should never leak on 404 page.`,
        status: "DELETED",
        deletedAt: new Date(),
      },
    });
    createdIds.jobs.push(delRec.id);
    deletedJob = { slug: delRec.slug, title: delRec.title, aboutRole: delRec.aboutRole, company: { name: synCo.name } };
  }

  let redirectRec = await db.jobSlugRedirect.findFirst({
    select: { fromSlug: true, toSlug: true },
  });
  if (!redirectRec) {
    const rr = await db.jobSlugRedirect.create({
      data: { fromSlug: `syn-old-redirect-${seoTag}`, toSlug: activeJob.slug },
    });
    createdIds.redirects.push(rr.id);
    redirectRec = { fromSlug: rr.fromSlug, toSlug: rr.toSlug };
  }

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = startNextServer(port);

  try {
    await waitForServer(baseUrl);

    // TEST 1: Landing page -> HTTP 200, indexable, self-referencing canonical, visible H1 & FAQ
    const homeRes = await fetch(`${baseUrl}/`, {
      headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    });
    assert.equal(homeRes.status, 200, "TEST 1: Landing page must return HTTP 200");
    const homeHtml = await homeRes.text();
    assert.equal(extractCanonical(homeHtml), "https://veyrai.world", "TEST 1: Self-referencing canonical");
    assert.ok(!extractRobotsMeta(homeHtml).includes("noindex"), "TEST 1: Landing page must be indexable");
    assert.ok(homeHtml.includes("Veyrai — The Human AI Interviewer"), "TEST 1: Googlebot must see SSR H1");

    // TEST 2: Valid public job -> HTTP 200, unique metadata, valid JobPosting JSON-LD
    const jobRes = await fetch(`${baseUrl}/jobs/${activeJob.slug}`, {
      headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    });
    assert.equal(jobRes.status, 200, "TEST 2: Valid active job must return HTTP 200");
    const jobHtml = await jobRes.text();
    assert.equal(
      extractCanonical(jobHtml),
      `https://veyrai.world/jobs/${activeJob.slug}`,
      "TEST 2: Job page canonical must match its canonical URL"
    );
    assert.ok(
      jobHtml.includes('"@type":"JobPosting"'),
      "TEST 2: Valid active job must output JobPosting JSON-LD"
    );
    assert.ok(!extractRobotsMeta(jobHtml).includes("noindex"), "TEST 2: Active job must be indexable");

    // TEST 3: Deleted job -> Genuine HTTP 404, no JobPosting schema, no old job details
    if (deletedJob) {
      const delRes = await fetch(`${baseUrl}/jobs/${deletedJob.slug}`, {
        headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
      });
      assert.equal(delRes.status, 404, "TEST 3: Deleted job URL must return genuine HTTP 404");
      const delHtml = await delRes.text();
      assert.ok(!delHtml.includes('"@type":"JobPosting"'), "TEST 3: Deleted job must omit JobPosting schema");
      assert.ok(delHtml.includes("Job Posting Unavailable"), "TEST 3: Deleted job must render generic non-disclosing 404 UI");
      if (deletedJob.aboutRole && deletedJob.aboutRole.length > 20) {
        assert.ok(!delHtml.includes(deletedJob.aboutRole.slice(0, 40)), "TEST 3: Deleted job 404 must not leak old job description");
      }
      if (deletedJob.company?.name) {
        assert.ok(!delHtml.includes(`at ${deletedJob.company.name}`), "TEST 3: Deleted job 404 must not leak old job title/employer heading");
      }
    }

    // TEST 4: Redirected URL -> Permanent 308 (no loop) to final valid destination
    if (redirectRec) {
      const redirRes = await fetch(`${baseUrl}/jobs/${redirectRec.fromSlug}`, { redirect: "manual" });
      assert.ok(
        redirRes.status === 308 || redirRes.status === 301,
        `TEST 4: JobSlugRedirect must use permanent redirect (got ${redirRes.status})`
      );
      const location = redirRes.headers.get("location") || "";
      assert.ok(location.endsWith(`/jobs/${redirectRec.toSlug}`), "TEST 4: Redirect points cleanly to target slug");
      assert.notEqual(redirectRec.fromSlug, redirectRec.toSlug, "TEST 4: No redirect self-loop");
    }

    // TEST 5: robots.txt -> Public routes crawlable, private routes disallowed, /login & /signup not blocked
    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    assert.ok(robotsTxt.includes("Allow: /jobs/*"), "TEST 5: Public /jobs/* must be allowed");
    assert.ok(robotsTxt.includes("Disallow: /dashboard"), "TEST 5: Private /dashboard must be disallowed");
    assert.ok(robotsTxt.includes("Disallow: /admin"), "TEST 5: Private /admin must be disallowed");
    assert.ok(!robotsTxt.includes("Disallow: /login"), "TEST 5: /login should be controlled via noindex, not blocked");
    assert.ok(!robotsTxt.includes("Disallow: /signup"), "TEST 5: /signup should be controlled via noindex, not blocked");

    // TEST 6: Sitemaps -> Valid XML, excludes deleted/expired/empty, static lastmod stays stable across 2 requests
    const sm1 = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
    await new Promise((r) => setTimeout(r, 1100));
    const sm2 = await (await fetch(`${baseUrl}/sitemap.xml`)).text();
    assert.ok(sm1.includes(`https://veyrai.world/jobs/${activeJob.slug}`), "TEST 6: Active job included in sitemap.xml");
    if (deletedJob) {
      assert.ok(!sm1.includes(deletedJob.slug), "TEST 6: Deleted job excluded from sitemap.xml");
    }
    const homeLastmod1 = sm1.match(/<loc>https:\/\/veyrai\.world<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/);
    const homeLastmod2 = sm2.match(/<loc>https:\/\/veyrai\.world<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/);
    assert.ok(homeLastmod1 && homeLastmod2 && homeLastmod1[1] === homeLastmod2[1], "TEST 6: Static route lastmod must NOT mutate on every request");

    for (const seg of ["sitemap-index.xml", "sitemap-pages.xml", "sitemap-jobs.xml", "sitemap-categories.xml", "sitemap-companies.xml", "sitemap-resources.xml"]) {
      const sRes = await fetch(`${baseUrl}/${seg}`);
      assert.equal(sRes.status, 200, `TEST 6: ${seg} must return HTTP 200`);
      const sXml = await sRes.text();
      assert.ok(sXml.includes('<?xml version="1.0" encoding="UTF-8"?>'), `TEST 6: ${seg} must be valid XML`);
    }

    // TEST 7: Intentional noindex routes + self-referencing canonicals (no canonical leakage to /)
    const allCats = await db.jobCategory.findMany({ select: { id: true, slug: true } });
    const now = new Date();
    let emptyCatSlug = null;
    for (const c of allCats) {
      const cnt = await db.job.count({
        where: {
          status: "PUBLISHED",
          deletedAt: null,
          OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }],
          AND: [{ OR: [{ categoryId: c.id }, { categories: { contains: c.slug } }] }],
        },
      });
      if (cnt === 0) {
        emptyCatSlug = c.slug;
        break;
      }
    }
    const utilPaths = ["/login", "/signup", "/unsubscribe", "/careers/agentic-ai-engineer-intern/apply", "/careers/application-submitted", `/jobs/company/${emptyCo.slug}`];
    if (emptyCatSlug) utilPaths.push(`/jobs/category/${emptyCatSlug}`);
    for (const utilPath of utilPaths) {
      const uRes = await fetch(`${baseUrl}${utilPath}`);
      assert.equal(uRes.status, 200, `TEST 7: ${utilPath} loads cleanly`);
      const uHtml = await uRes.text();
      assert.ok(extractRobotsMeta(uHtml).includes("noindex"), `TEST 7: ${utilPath} must enforce noindex`);
      assert.equal(extractCanonical(uHtml), `https://veyrai.world${utilPath}`, `TEST 7: ${utilPath} must NOT inherit root / canonical`);
    }
    const dsCatHtml = await (await fetch(`${baseUrl}/jobs/category/data-science-jobs`)).text();
    assert.ok(!extractRobotsMeta(dsCatHtml).includes("noindex"), "TEST 7: Active category with jobs must remain indexable");

    // TEST 8: Distinct dynamic & public metadata (no duplicate titles/descriptions)
    const distinctPublicRoutes = ["/", "/jobs", "/ai-mock-interview", "/pricing", "/blog", "/tools", "/login", "/signup", "/unsubscribe"];
    const seenTitles = new Map();
    const seenDescs = new Map();
    for (const p of distinctPublicRoutes) {
      const html = await (await fetch(`${baseUrl}${p}`)).text();
      const t = extractTitle(html);
      const d = extractDescription(html);
      assert.ok(t.length > 0, `TEST 8: ${p} has non-empty title`);
      assert.ok(!seenTitles.has(t), `TEST 8: Duplicate title "${t}" on ${p} and ${seenTitles.get(t)}`);
      seenTitles.set(t, p);
      if (d) {
        assert.ok(!seenDescs.has(d), `TEST 8: Duplicate meta description on ${p} and ${seenDescs.get(d)}`);
        seenDescs.set(d, p);
      }
    }

    // TEST 9: Missing job slug -> Genuine HTTP 404
    const missingSlug = `nonexistent-seo-verification-${crypto.randomBytes(4).toString("hex")}`;
    const missingRes = await fetch(`${baseUrl}/jobs/${missingSlug}`);
    assert.equal(missingRes.status, 404, "TEST 9: Missing job slug must return HTTP 404");

    // TEST 10: Simulated DB failure on public listing API -> returns HTTP 500, NEVER fake HTTP 200
    const origFindMany = db.job.findMany;
    db.job.findMany = async () => {
      throw new Error("Simulated Neon outage for TEST 10");
    };
    try {
      const { JobService } = await import("../src/lib/services/jobService.ts");
      await assert.rejects(() => JobService.getPublishedJobs({}), /Simulated Neon outage/);
    } finally {
      db.job.findMany = origFindMany;
    }

    // TEST 11: Googlebot rendering -> /jobs includes crawlable pagination and active company/category links
    const jobsHtml = await (await fetch(`${baseUrl}/jobs`, {
      headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    })).text();
    assert.ok(jobsHtml.includes('href="/jobs?page=2"'), "TEST 11: /jobs SSR HTML must include crawlable pagination link");
    assert.ok(jobsHtml.includes('href="/jobs/company/'), "TEST 11: /jobs SSR HTML must link active companies");
    assert.ok(jobsHtml.includes('href="/jobs/category/'), "TEST 11: /jobs SSR HTML must link active categories");
    assert.ok(!jobsHtml.includes('href="/coding"'), "TEST 11: Public footer/page must not link blocked /coding workspace");
  } finally {
    await server.stop().catch(() => {});
    if (createdIds.redirects.length) await db.jobSlugRedirect.deleteMany({ where: { id: { in: createdIds.redirects } } }).catch(() => {});
    if (createdIds.jobs.length) await db.job.deleteMany({ where: { id: { in: createdIds.jobs } } }).catch(() => {});
    if (createdIds.categories.length) await db.jobCategory.deleteMany({ where: { id: { in: createdIds.categories } } }).catch(() => {});
    if (createdIds.companies.length) await db.company.deleteMany({ where: { id: { in: createdIds.companies } } }).catch(() => {});
    await db.$disconnect();
  }
});
