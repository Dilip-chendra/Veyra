export const SITE_BASE_URL = "https://veyrai.world";

/**
 * Fixed content revision timestamp for static product/landing pages so <lastmod>
 * remains truthful and never mutates artificially on every HTTP request.
 */
export const STATIC_CONTENT_LASTMOD = new Date("2026-12-05T00:00:00.000Z");

export interface SitemapEntry {
  url: string;
  lastModified: Date;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
  priority: number;
}

export const STATIC_CORE_PAGES: Array<{
  path: string;
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
  priority: number;
}> = [
  { path: "", changeFrequency: "daily", priority: 1.0 },
  { path: "/ai-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interviewer", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-mock-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-practice", changeFrequency: "weekly", priority: 0.9 },
  { path: "/technical-ai-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/voice-ai-interviewer", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-for-students", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-for-developers", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-for-ai-ml-engineers", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-preparation", changeFrequency: "weekly", priority: 0.8 },
  { path: "/coding-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/system-design-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/interview-prep", changeFrequency: "weekly", priority: 0.8 },
  { path: "/product", changeFrequency: "weekly", priority: 0.8 },
  { path: "/features", changeFrequency: "weekly", priority: 0.8 },
  { path: "/how-it-works", changeFrequency: "weekly", priority: 0.8 },
  { path: "/pricing", changeFrequency: "monthly", priority: 0.8 },
  { path: "/careers", changeFrequency: "weekly", priority: 0.8 },
  { path: "/careers/agentic-ai-engineer-intern", changeFrequency: "weekly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "weekly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.6 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/resume-based-interview-practice", changeFrequency: "weekly", priority: 0.9 },
  { path: "/resume-intelligence", changeFrequency: "weekly", priority: 0.9 },
  { path: "/developers", changeFrequency: "weekly", priority: 0.9 },
  { path: "/behavioral-ai-interview", changeFrequency: "weekly", priority: 0.9 },
  { path: "/ai-interview-feedback", changeFrequency: "weekly", priority: 0.8 },
  { path: "/interview-readiness-checklist", changeFrequency: "weekly", priority: 0.9 },
  { path: "/jobs", changeFrequency: "daily", priority: 0.9 },
  { path: "/refer-and-earn", changeFrequency: "weekly", priority: 0.9 },
  { path: "/students", changeFrequency: "weekly", priority: 0.9 },
  { path: "/business", changeFrequency: "weekly", priority: 0.9 },
  { path: "/white-label", changeFrequency: "weekly", priority: 0.9 },
  { path: "/white-label/demo", changeFrequency: "weekly", priority: 0.8 },
  { path: "/create-organization", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/education", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/training", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/recruitment", changeFrequency: "weekly", priority: 0.8 },
  { path: "/solutions/enterprise", changeFrequency: "weekly", priority: 0.8 },
  { path: "/partners", changeFrequency: "weekly", priority: 0.8 },
  { path: "/book-demo", changeFrequency: "monthly", priority: 0.7 },
];

export const STATIC_TOOL_PAGES: Array<{
  path: string;
  changeFrequency: "daily" | "weekly";
  priority: number;
}> = [
  { path: "/blog", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-java-compiler", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-c-compiler", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-python-compiler", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-javascript-compiler", changeFrequency: "daily", priority: 0.9 },
  { path: "/tools/online-cpp-compiler", changeFrequency: "daily", priority: 0.9 },
];

/**
 * Lightweight blog metadata index (without article bodies) so Cloudflare edge sitemaps
 * stay minimal and never bundle 100 KB of markdown prose into edge-api.mjs.
 */
export const BLOG_SITEMAP_POSTS: Array<{ slug: string; publishedDate: string }> = [
  { slug: "what-is-an-ai-interview", publishedDate: "2026-03-15" },
  { slug: "best-way-to-practice-ai-interviews", publishedDate: "2026-03-12" },
  { slug: "ai-interview-vs-mock-interview", publishedDate: "2026-03-08" },
  { slug: "how-to-prepare-for-an-ai-ml-interview", publishedDate: "2026-03-01" },
  { slug: "how-to-prepare-for-a-genai-interview", publishedDate: "2026-02-24" },
  { slug: "how-ai-interviewers-evaluate-candidates", publishedDate: "2026-02-18" },
  { slug: "how-to-practice-technical-interviews-with-ai", publishedDate: "2026-02-12" },
  { slug: "ai-interview-questions", publishedDate: "2026-02-05" },
  { slug: "common-ai-interview-mistakes", publishedDate: "2026-01-29" },
  { slug: "how-voice-ai-is-changing-interview-practice", publishedDate: "2026-01-20" },
  { slug: "java-interview-questions", publishedDate: "2026-04-02" },
  { slug: "python-interview-questions", publishedDate: "2026-04-02" },
  { slug: "javascript-interview-questions", publishedDate: "2026-04-02" },
  { slug: "sql-interview-questions", publishedDate: "2026-04-02" },
];

export function getPageSitemapEntries(): SitemapEntry[] {
  return STATIC_CORE_PAGES.map((r) => ({
    url: `${SITE_BASE_URL}${r.path}`,
    lastModified: STATIC_CONTENT_LASTMOD,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }));
}

export function getBlogSitemapEntries(): SitemapEntry[] {
  return BLOG_SITEMAP_POSTS.map((post) => ({
    url: `${SITE_BASE_URL}/blog/${post.slug}`,
    lastModified: new Date(post.publishedDate),
    changeFrequency: "monthly",
    priority: 0.8,
  }));
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function renderUrlSetXml(entries: SitemapEntry[]): string {
  const deduped = new Map<string, SitemapEntry>();
  for (const e of entries) deduped.set(e.url, e);

  const items = Array.from(deduped.values())
    .map((entry) => {
      const lastmodIso = (
        entry.lastModified instanceof Date && !isNaN(entry.lastModified.getTime())
          ? entry.lastModified
          : STATIC_CONTENT_LASTMOD
      ).toISOString();
      return [
        "  <url>",
        `    <loc>${escapeXml(entry.url)}</loc>`,
        `    <lastmod>${lastmodIso}</lastmod>`,
        `    <changefreq>${entry.changeFrequency}</changefreq>`,
        `    <priority>${entry.priority.toFixed(1)}</priority>`,
        "  </url>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    items,
    "</urlset>",
  ].join("\n");
}

export function renderSitemapIndexXml(sitemaps: Array<{ url: string; lastModified: Date }>): string {
  const items = sitemaps
    .map((s) =>
      [
        "  <sitemap>",
        `    <loc>${escapeXml(s.url)}</loc>`,
        `    <lastmod>${s.lastModified.toISOString()}</lastmod>`,
        "  </sitemap>",
      ].join("\n")
    )
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    items,
    "</sitemapindex>",
  ].join("\n");
}
