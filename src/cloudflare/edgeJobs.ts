import {
  NO_STORE_CACHE_HEADERS,
  isJobPublicDetailVisible,
  isJobAcceptingApplications,
  getJobAvailabilityState,
} from "../lib/jobs/jobVisibility.ts";
import { parseJobSections } from "../lib/data/jobSectionsParser.ts";
import { buildJobPostingLocationSchema } from "../lib/data/jobPostalAddress.ts";
import { isFounderEmail } from "../lib/auth/rbac.ts";
import { verifyEdgeSession } from "./edgeAuth.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  SESSION_COOKIE,
  getCookie,
  getSql,
  getEnvVar,
  getClientIp,
  jsonResponse,
  escapeHtml,
  safeJsonForScriptTag,
  generateId,
  sha256Hex,
} from "./edgeShared.ts";

const JOBS_FACET_TTL_MS = 120_000;
// Keep large company logo values out of repeated job responses.
const companyLogoExpression = `CASE WHEN c."logoUrl" LIKE 'data:image/%'
  THEN '/api/companies/' || c."slug" || '/logo?v=' || EXTRACT(EPOCH FROM c."updatedAt")::text
  ELSE c."logoUrl" END`;
const companyResponseExpression = `to_jsonb(c) || jsonb_build_object('logoUrl', ${companyLogoExpression})`;
const logoCache = new Map<string, { expiresAt: number; bytes: Uint8Array; contentType: string }>();
const logoCacheHeaders = {
  "Cache-Control": "public, max-age=300, s-maxage=300",
  "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
  "X-Content-Type-Options": "nosniff",
};
let cachedJobsFacets: {
  expiresAt: number;
  categories: any[];
  totalCompanies: number;
  activeCompanies: Array<{ id: string; name: string; slug: string; jobCount: number }>;
} | null = null;
const defaultJobsListCache = new Map<string, { expiresAt: number; json: string }>();
const defaultJobsListInflight = new Map<string, Promise<any>>();
const PUBLIC_JOBS_HTML_TTL_MS = 30_000;
const publicJobsHtmlCache = new Map<string, { expiresAt: number; html: string }>();

const shellHtmlCache = new Map<string, string>();

export function clearJobsEdgeCaches(): void {
  cachedJobsFacets = null;
  logoCache.clear();
  defaultJobsListCache.clear();
  publicJobsHtmlCache.clear();
}

const PUBLIC_JOBS_HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=120",
  Vary: "Cookie",
};

export async function handleCompanyLogoGet(identifier: string, env: EdgeEnv, version: string | null): Promise<Response> {
  let slug: string;
  try { slug = decodeURIComponent(identifier).toLowerCase(); }
  catch { return new Response("Invalid company", { status: 400 }); }
  if (!slug || slug.length > 200) return new Response("Not found", { status: 404 });
  const cacheKey = slug + ":" + (version || "").slice(0, 32);
  const cached = logoCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return new Response(cached.bytes as unknown as BodyInit, {
      headers: { ...logoCacheHeaders, "Content-Type": cached.contentType },
    });
  }
  const sql = getSql(env);
  if (!sql) return new Response("Database unavailable", { status: 503 });
  const rows = await sql(
    `SELECT c."logoUrl" FROM "Company" c WHERE LOWER(c."slug") = $1
     AND EXISTS (SELECT 1 FROM "Job" j WHERE j."companyId" = c."id"
                 AND j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL) LIMIT 1`,
    [slug]
  );
  const raw = String(rows[0]?.logoUrl || "");
  const match = /^data:(image\/(?:png|jpeg|webp|gif|svg\+xml|x-icon|vnd.microsoft.icon));base64,([A-Za-z0-9+/=]+)$/i.exec(raw);
  if (!match || raw.length > 1_500_000) return new Response("Logo unavailable", { status: 404 });
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(match[2]), value => value.charCodeAt(0)); }
  catch { return new Response("Invalid logo", { status: 404 }); }
  const contentType = match[1].toLowerCase();
  // A small bounded cache complements the public CDN cache on Free Workers.
  if (logoCache.size >= 24) logoCache.clear();
  if (bytes.byteLength <= 300_000) logoCache.set(cacheKey, { expiresAt: Date.now() + 300_000, bytes, contentType });
  return new Response(bytes as unknown as BodyInit, {
    headers: { ...logoCacheHeaders, "Content-Type": contentType },
  });
}

export async function loadShellHtml(
  env: EdgeEnv,
  requestUrl: string,
  shellPath: string
): Promise<string | null> {
  const embedded = (globalThis as any).__VEYRAI_EDGE_SHELLS__?.[shellPath];
  if (typeof embedded === "string" && embedded.length > 0) {
    return embedded;
  }

  const cached = shellHtmlCache.get(shellPath);
  if (cached) return cached;
  if (!env.ASSETS) return null;

  try {
    const assetUrl = new URL(shellPath, requestUrl).toString();
    const res = await env.ASSETS.fetch(new Request(assetUrl));
    if (!res.ok) return null;
    const html = await res.text();
    if (shellHtmlCache.size < 30) {
      shellHtmlCache.set(shellPath, html);
    }
    return html;
  } catch {
    return null;
  }
}

const shellHeadTemplateMap = new Map<
  string,
  { beforeHead: string; betweenHeadAndSlot: string; afterSlot: string } | { raw: string }
>();

function getPreSplitShellTemplate(shellHtml: string) {
  const existing = shellHeadTemplateMap.get(shellHtml);
  if (existing !== undefined) return existing;

  // Strip default head tags & split at </head> + <!--VEYRAI_SSR_SLOT--> once per cached template
  let stripped = shellHtml;
  stripped = stripped.replace(/<title>[\s\S]*?<\/title>/i, "");
  stripped = stripped.replace(/<meta\s+name="description"[^>]*>/gi, "");
  stripped = stripped.replace(/<meta\s+name="robots"[^>]*>/gi, "");
  stripped = stripped.replace(/<link\s+rel="canonical"[^>]*>/gi, "");
  stripped = stripped.replace(/<meta\s+property="og:(?:title|description|url|type|site_name)"[^>]*>/gi, "");
  stripped = stripped.replace(/<meta\s+name="twitter:(?:title|description|card)"[^>]*>/gi, "");

  const headIdx = stripped.indexOf("</head>");
  const slotMarker = "<!--VEYRAI_SSR_SLOT-->";
  const slotIdx = headIdx >= 0 ? stripped.indexOf(slotMarker, headIdx) : -1;

  const entry =
    headIdx >= 0 && slotIdx > headIdx
      ? {
          beforeHead: stripped.slice(0, headIdx),
          betweenHeadAndSlot: stripped.slice(headIdx, slotIdx),
          afterSlot: stripped.slice(slotIdx + slotMarker.length),
        }
      : { raw: stripped };

  if (shellHeadTemplateMap.size < 16) {
    shellHeadTemplateMap.set(shellHtml, entry);
  }
  return entry;
}

function injectEdgeDocument(
  shellHtml: string,
  opts: {
    title: string;
    description: string;
    robots: string;
    canonical: string;
    ogTitle?: string;
    ogDescription?: string;
    ogUrl?: string;
    jsonLdBlocks: Array<Record<string, any> | null>;
    edgeData: unknown;
    ssrHtml: string;
  }
): string {
  const tpl = getPreSplitShellTemplate(shellHtml);

  const jsonLdScripts = opts.jsonLdBlocks
    .filter((b): b is Record<string, any> => Boolean(b))
    .map((b) => `<script type="application/ld+json">${safeJsonForScriptTag(b)}</script>`)
    .join("\n");

  const injectedHead = [
    `<title>${escapeHtml(opts.title)}</title>`,
    `<meta name="description" content="${escapeHtml(opts.description)}"/>`,
    `<meta name="robots" content="${escapeHtml(opts.robots)}"/>`,
    `<link rel="canonical" href="${escapeHtml(opts.canonical)}"/>`,
    `<meta property="og:title" content="${escapeHtml(opts.ogTitle || opts.title)}"/>`,
    `<meta property="og:description" content="${escapeHtml(opts.ogDescription || opts.description)}"/>`,
    `<meta property="og:url" content="${escapeHtml(opts.ogUrl || opts.canonical)}"/>`,
    `<meta property="og:type" content="website"/>`,
    `<meta property="og:image" content="https://veyrai.world/veyrai-og-2026.png"/>`,
    `<meta name="twitter:card" content="summary_large_image"/>`,
    `<meta name="twitter:title" content="${escapeHtml(opts.ogTitle || opts.title)}"/>`,
    `<meta name="twitter:description" content="${escapeHtml(opts.ogDescription || opts.description)}"/>`,
    jsonLdScripts,
    `<script id="__VEYRAI_EDGE_DATA__" type="application/json">${safeJsonForScriptTag(opts.edgeData)}</script>`,
  ].join("\n");

  if ("beforeHead" in tpl) {
    return `${tpl.beforeHead}${injectedHead}\n${tpl.betweenHeadAndSlot}${opts.ssrHtml}${tpl.afterSlot}`;
  }
  return tpl.raw
    .replace("</head>", `${injectedHead}\n</head>`)
    .replace("<!--VEYRAI_SSR_SLOT-->", opts.ssrHtml);
}

function buildNotFoundHtml(title: string, heading: string, message: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(title)}</title>
  <meta name="robots" content="noindex, nofollow"/>
</head>
<body style="background:#06070d;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;">
  <main style="max-width:520px;text-align:center;background:#0f172a;border:1px solid #1e293b;border-radius:20px;padding:36px;">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.1em;color:#818cf8;text-transform:uppercase;margin-bottom:8px;">404 Not Found</div>
    <h1 style="margin:0 0 12px;font-size:24px;color:#fff;">${escapeHtml(heading)}</h1>
    <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#94a3b8;">${escapeHtml(message)}</p>
    <a href="/jobs" style="display:inline-block;background:#4f46e5;color:#fff;text-decoration:none;font-weight:600;font-size:13px;padding:10px 20px;border-radius:10px;">Browse Active Jobs</a>
  </main>
</body>
</html>`;
}

function appendCategorySqlCondition(
  categorySlug: string,
  whereParts: string[],
  params: any[]
) {
  const slug = categorySlug.toLowerCase().trim();
  const addParam = (val: string) => {
    params.push(val);
    return `$${params.length}`;
  };

  if (slug === "software-engineering" || slug === "software-engineering-jobs") {
    const pCat = addParam("%software-engineering%");
    const p1 = addParam("%software engineer%");
    const p2 = addParam("%software development engineer%");
    const p3 = addParam("%sde%");
    whereParts.push(
      `(cat."slug" IN ('software-engineering', 'software-engineering-jobs') OR j."categories" ILIKE ${pCat} OR j."title" ILIKE ${p1} OR j."title" ILIKE ${p2} OR j."title" ILIKE ${p3})`
    );
    return;
  }
  if (slug === "ai-ml-jobs" || slug === "ai-ml") {
    const pCat = addParam("%ai-ml%");
    whereParts.push(
      `(cat."slug" IN ('ai-ml-jobs', 'ai-ml') OR j."categories" ILIKE ${pCat} OR j."title" ILIKE '%AI/%' OR j."title" ILIKE '%/AI%' OR j."title" ILIKE '% AI %' OR j."title" ILIKE 'AI %' OR j."title" ILIKE '% AI' OR j."title" ILIKE '%Artificial Intelligence%' OR j."title" ILIKE '%Machine Learning%' OR j."title" ILIKE '%Deep Learning%')`
    );
    return;
  }
  if (slug === "internships" || slug === "internship") {
    const pCat = addParam("%internship%");
    whereParts.push(
      `(cat."slug" IN ('internships', 'internship') OR j."categories" ILIKE ${pCat} OR j."employmentType" = 'INTERNSHIP' OR j."title" ILIKE '%Intern%')`
    );
    return;
  }
  if (slug === "fresher-jobs" || slug === "fresher") {
    const pCat = addParam("%fresher%");
    whereParts.push(
      `(cat."slug" IN ('fresher-jobs', 'fresher') OR j."categories" ILIKE ${pCat} OR (j."experienceLevel" = 'FRESHER' AND j."employmentType" <> 'INTERNSHIP' AND j."title" NOT ILIKE '%Intern%'))`
    );
    return;
  }
  if (slug === "backend-developer-jobs" || slug === "backend") {
    whereParts.push(
      `(cat."slug" IN ('backend-developer-jobs', 'backend') OR j."categories" ILIKE '%backend%' OR j."title" ILIKE '%Backend%')`
    );
    return;
  }
  if (slug === "frontend-developer-jobs" || slug === "frontend") {
    whereParts.push(
      `(cat."slug" IN ('frontend-developer-jobs', 'frontend') OR j."categories" ILIKE '%frontend%' OR j."title" ILIKE '%Frontend%' OR j."title" ILIKE '%Front-End%')`
    );
    return;
  }
  if (slug === "full-stack-developer-jobs" || slug === "full-stack" || slug === "fullstack") {
    whereParts.push(
      `(cat."slug" IN ('full-stack-developer-jobs', 'fullstack') OR j."categories" ILIKE '%full-stack%' OR j."categories" ILIKE '%fullstack%' OR j."title" ILIKE '%FullStack%' OR j."title" ILIKE '%Full Stack%')`
    );
    return;
  }
  if (slug === "remote-jobs" || slug === "remote") {
    whereParts.push(
      `(cat."slug" IN ('remote-jobs', 'remote') OR j."categories" ILIKE '%remote%' OR j."workMode" = 'REMOTE')`
    );
    return;
  }
  if (slug === "data-science-jobs" || slug === "data-science") {
    whereParts.push(
      `(cat."slug" IN ('data-science-jobs', 'data-science') OR j."categories" ILIKE '%data-science%' OR j."title" ILIKE '%Data Scientist%' OR j."title" ILIKE '%Data Science%' OR j."title" ILIKE '%Data Analyst%')`
    );
    return;
  }

  const exactSlugParam = addParam(slug);
  const likeSlugParam = addParam(`%${slug}%`);
  whereParts.push(`(cat."slug" = ${exactSlugParam} OR j."categories" ILIKE ${likeSlugParam})`);
}

function appendEmploymentSqlCondition(rawEmp: string, whereParts: string[]) {
  const emp = rawEmp.trim().toUpperCase().replace(/-/g, "_");
  if (!emp || emp === "ALL") return;
  if (emp === "INTERNSHIP" || emp === "INTERN") {
    whereParts.push(
      `(j."employmentType" = 'INTERNSHIP' OR cat."slug" = 'internships' OR j."title" ILIKE '%Intern%')`
    );
  } else if (emp === "FULL_TIME" || emp === "FULLTIME") {
    whereParts.push(
      `(j."employmentType" = 'FULL_TIME' AND cat."slug" <> 'internships' AND j."title" NOT ILIKE '%Intern%')`
    );
  } else if (emp === "CONTRACT") {
    whereParts.push(`j."employmentType" = 'CONTRACT'`);
  } else if (emp === "PART_TIME" || emp === "PARTTIME") {
    whereParts.push(`j."employmentType" = 'PART_TIME'`);
  }
}

function appendExperienceSqlCondition(rawExp: string, whereParts: string[]) {
  const exp = rawExp.trim().toUpperCase().replace(/-/g, "_").replace(/\+/g, "_PLUS");
  if (!exp || exp === "ALL") return;
  if (exp === "FRESHER" || exp === "0" || exp === "FRESHER_2025" || exp === "FRESHER_2026") {
    whereParts.push(`j."experienceLevel" IN ('FRESHER', 'ZERO_TO_ONE', 'ZERO_TO_FIVE')`);
  } else if (exp === "ZERO_TO_ONE" || exp === "0_1" || exp === "0_TO_1") {
    whereParts.push(`j."experienceLevel" IN ('FRESHER', 'ZERO_TO_ONE', 'ONE_TO_THREE', 'ZERO_TO_FIVE', 'ENTRY')`);
  } else if (exp === "ONE_TO_THREE" || exp === "1_3" || exp === "1_TO_3") {
    whereParts.push(`j."experienceLevel" IN ('ONE_TO_THREE', 'ZERO_TO_ONE', 'THREE_TO_FIVE', 'ZERO_TO_FIVE', 'MID')`);
  } else if (exp === "THREE_TO_FIVE" || exp === "3_5" || exp === "3_TO_5") {
    whereParts.push(`j."experienceLevel" IN ('THREE_TO_FIVE', 'ZERO_TO_FIVE', 'ONE_TO_THREE', 'FIVE_PLUS', 'SENIOR')`);
  } else if (exp === "ZERO_TO_FIVE" || exp === "0_5" || exp === "0_TO_5") {
    whereParts.push(`j."experienceLevel" IN ('FRESHER', 'ZERO_TO_ONE', 'ONE_TO_THREE', 'THREE_TO_FIVE', 'ZERO_TO_FIVE', 'MID')`);
  } else if (exp === "FIVE_PLUS" || exp === "5_PLUS" || exp === "5_") {
    whereParts.push(`j."experienceLevel" IN ('FIVE_PLUS', 'ZERO_TO_FIVE', 'THREE_TO_FIVE', 'SENIOR')`);
  }
}

function appendLocationSqlCondition(rawLocation: string, whereParts: string[], params: any[]) {
  const loc = rawLocation.trim().toLowerCase();
  if (!loc) return;
  if (loc === "remote") {
    whereParts.push(`(j."workMode" = 'REMOTE' OR j."location" ILIKE '%remote%')`);
    return;
  }
  const addLike = (v: string) => {
    params.push(`%${v}%`);
    return `j."location" ILIKE $${params.length}`;
  };
  if (loc === "bengaluru" || loc === "bangalore") {
    whereParts.push(`(${addLike("bengaluru")} OR ${addLike("bangalore")})`);
    return;
  }
  if (loc === "delhi ncr" || loc === "ncr" || loc === "delhi" || loc === "gurgaon" || loc === "gurugram" || loc === "noida") {
    whereParts.push(`(${addLike("delhi")} OR ${addLike("ncr")} OR ${addLike("gurgaon")} OR ${addLike("gurugram")} OR ${addLike("noida")})`);
    return;
  }
  whereParts.push(addLike(loc));
}

function appendSearchSqlCondition(rawSearch: string, whereParts: string[], params: any[]) {
  const clean = rawSearch.trim();
  if (!clean) return;
  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2).slice(0, 6);
  const terms = tokens.length > 0 ? tokens : [clean];

  const tokenClauses: string[] = [];
  for (const t of terms) {
    params.push(`%${t}%`);
    const p = `$${params.length}`;
    const extras: string[] = [];
    const low = t.toLowerCase();
    if (low === "remote") extras.push(`j."workMode" = 'REMOTE'`);
    if (low === "intern" || low === "internship" || low === "internships") extras.push(`j."employmentType" = 'INTERNSHIP'`);
    if (low === "fresher" || low === "freshers") extras.push(`j."experienceLevel" = 'FRESHER'`);
    if (low === "referral" || low === "referrals") extras.push(`j."hasReferral" = true`);
    tokenClauses.push(
      `(${[
        `j."title" ILIKE ${p}`,
        `j."aboutRole" ILIKE ${p}`,
        `j."requiredSkills" ILIKE ${p}`,
        `j."toolsAndTechnologies" ILIKE ${p}`,
        `j."responsibilities" ILIKE ${p}`,
        `c."name" ILIKE ${p}`,
        `cat."name" ILIKE ${p}`,
        ...extras,
      ].join(" OR ")})`
    );
  }
  whereParts.push(`(${tokenClauses.join(" AND ")})`);
}

async function queryJobsAndFacets(
  env: EdgeEnv,
  filters: {
    search?: string;
    category?: string;
    workMode?: string;
    employmentType?: string;
    experienceLevel?: string;
    location?: string;
    companySlug?: string;
    hasReferral?: boolean;
    sortBy?: string;
    page?: number;
    limit?: number;
  }
) {
  const sql = getSql(env);
  if (!sql) return null;

  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(50, Math.max(1, filters.limit || 12));
  const offset = (page - 1) * limit;

  const whereParts = [
    `j."status" = 'PUBLISHED'`,
    `j."deletedAt" IS NULL`,
    `(j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())`,
  ];
  const params: any[] = [];

  if (filters.workMode && filters.workMode !== "ALL") {
    params.push(filters.workMode.toUpperCase());
    whereParts.push(`j."workMode" = $${params.length}`);
  }
  if (filters.hasReferral) {
    whereParts.push(`j."hasReferral" = true`);
  }
  if (filters.companySlug) {
    params.push(filters.companySlug.trim());
    whereParts.push(`c."slug" = $${params.length}`);
  }
  if (filters.category && filters.category !== "all") {
    appendCategorySqlCondition(filters.category, whereParts, params);
  }
  if (filters.employmentType && filters.employmentType !== "ALL") {
    appendEmploymentSqlCondition(filters.employmentType, whereParts);
  }
  if (filters.experienceLevel && filters.experienceLevel !== "ALL") {
    appendExperienceSqlCondition(filters.experienceLevel, whereParts);
  }
  if (filters.location) {
    appendLocationSqlCondition(filters.location, whereParts, params);
  }
  if (filters.search) {
    appendSearchSqlCondition(filters.search, whereParts, params);
  }

  let orderSql = `j."createdAt" DESC`;
  if (filters.sortBy === "deadline") {
    orderSql = `j."applicationDeadline" ASC NULLS LAST, j."createdAt" DESC`;
  } else if (filters.sortBy === "popular") {
    orderSql = `j."viewCount" DESC, j."applyClickCount" DESC, j."createdAt" DESC`;
  }

  params.push(limit, offset);
  const limitParam = `$${params.length - 1}`;
  const offsetParam = `$${params.length}`;

  const jobsQuery = sql(
    `SELECT
      j."id", j."title", j."slug", j."location", j."workMode",
      j."employmentType", j."experienceLevel", j."experienceRequirement",
      j."salaryRange", j."salaryCurrency", j."applicationDeadline",
      j."applicationType", j."applicationUrl", j."applicationEmail",
      j."createdAt", j."updatedAt", j."requiredSkills", j."categories",
      j."logoBackground", j."featured", j."hasReferral", j."referralNote",
      j."status", j."viewCount", j."applyClickCount",
      LEFT(COALESCE(j."aboutRole", ''), 240) AS "aboutRole",
      COUNT(*) OVER()::int AS "__totalCount",
      json_build_object(
        'id', c."id",
        'name', c."name",
        'slug', c."slug",
        'logoUrl', ${companyLogoExpression},
        'verified', c."verified",
        'headquarters', c."headquarters"
      ) AS "company",
      json_build_object(
        'id', cat."id",
        'name', cat."name",
        'slug', cat."slug",
        'icon', cat."icon"
      ) AS "category"
    FROM "Job" j
    INNER JOIN "Company" c ON c."id" = j."companyId"
    INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
    WHERE ${whereParts.join(" AND ")}
    ORDER BY ${orderSql}
    LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  const nowMs = Date.now();
  const needFacets = !cachedJobsFacets || cachedJobsFacets.expiresAt <= nowMs;

  if (!needFacets && cachedJobsFacets) {
    const rows = (await jobsQuery) as Array<Record<string, any>>;
    const total = Number(rows[0]?.__totalCount || 0);
    const jobs = rows.map(({ __totalCount, ...rest }) => rest);
    return {
      jobs,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      categories: cachedJobsFacets.categories,
      totalCompanies: cachedJobsFacets.totalCompanies,
      activeCompanies: cachedJobsFacets.activeCompanies,
    };
  }

  const [rows, catRows, compCountRows, activeCompRows] = await sql.transaction([
    jobsQuery,
    sql(
      `SELECT cat."id", cat."name", cat."slug", cat."icon", cat."order",
        (SELECT COUNT(*)::int FROM "Job" jj
         WHERE jj."status" = 'PUBLISHED' AND jj."deletedAt" IS NULL
           AND (jj."applicationDeadline" IS NULL OR jj."applicationDeadline" >= NOW())
           AND (jj."categoryId" = cat."id" OR jj."categories" ILIKE '%' || cat."slug" || '%')) AS "jobCount"
       FROM "JobCategory" cat
       ORDER BY cat."order" ASC`
    ),
    sql(`SELECT COUNT(*)::int AS cnt FROM "Company" WHERE "verified" = true`),
    sql(
      `SELECT c."id", c."name", c."slug", COUNT(j."id")::int AS "jobCount"
       FROM "Company" c
       INNER JOIN "Job" j ON j."companyId" = c."id"
       WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL
         AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       GROUP BY c."id", c."name", c."slug"
       ORDER BY c."name" ASC
       LIMIT 100`
    ),
  ]);

  const categories = (catRows as any[]).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    icon: c.icon,
    order: c.order,
    _count: { jobs: Number(c.jobCount || 0) },
  }));
  const totalCompanies = Number((compCountRows[0] as any)?.cnt || 0);
  const activeCompanies = (activeCompRows as any[]).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    jobCount: Number(c.jobCount || 0),
  }));

  cachedJobsFacets = {
    expiresAt: nowMs + JOBS_FACET_TTL_MS,
    categories,
    totalCompanies,
    activeCompanies,
  };

  const total = Number((rows[0] as any)?.__totalCount || 0);
  const jobs = (rows as any[]).map(({ __totalCount, ...rest }) => rest);

  return {
    jobs,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    categories,
    totalCompanies,
    activeCompanies,
  };
}

export async function handleJobsListApiGet(url: URL, env: EdgeEnv): Promise<Response | null> {
  const p = url.searchParams;
  const search = (p.get("search") || p.get("q") || "").trim() || undefined;
  const category = (p.get("category") || "").trim() || undefined;
  const workMode = (p.get("workMode") || "ALL").trim().toUpperCase();
  const employmentType = (p.get("employmentType") || p.get("type") || "ALL").trim().toUpperCase();
  const experienceLevel = (p.get("experienceLevel") || p.get("experience") || p.get("exp") || "ALL").trim().toUpperCase();
  const location = (p.get("location") || p.get("loc") || "").trim() || undefined;
  const companySlug = (p.get("companySlug") || p.get("company") || "").trim() || undefined;
  const hasReferral = p.get("hasReferral") === "true" || p.get("referral") === "true";
  const sortBy = (p.get("sortBy") || p.get("sort") || "newest").trim().toLowerCase();
  const page = Math.max(1, parseInt(p.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(p.get("limit") || "12", 10) || 12));

  const isDefaultUnfiltered =
    !search && !category && !location && !companySlug && !hasReferral &&
    workMode === "ALL" && employmentType === "ALL" && experienceLevel === "ALL" &&
    sortBy === "newest" && page === 1 && limit <= 20;
  const cacheKey = isDefaultUnfiltered ? `p1:${limit}` : null;
  if (cacheKey) {
    const cached = defaultJobsListCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return new Response(cached.json, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
          "X-Veyra-Edge": "1",
        },
      });
    }
  }

  const buildQueryPayload = () =>
    queryJobsAndFacets(env, {
      search,
      category,
      workMode,
      employmentType,
      experienceLevel,
      location,
      companySlug,
      hasReferral,
      sortBy,
      page,
      limit,
    });

  let result: any;
  if (cacheKey) {
    let inflight = defaultJobsListInflight.get(cacheKey);
    if (!inflight) {
      inflight = buildQueryPayload().finally(() => {
        defaultJobsListInflight.delete(cacheKey);
      });
      defaultJobsListInflight.set(cacheKey, inflight);
    }
    result = await inflight;
  } else {
    result = await buildQueryPayload();
  }
  if (!result) return null;
  if (cacheKey) {
    if (defaultJobsListCache.size >= 8) defaultJobsListCache.clear();
    const jsonStr = JSON.stringify(result);
    defaultJobsListCache.set(cacheKey, { expiresAt: Date.now() + 60_000, json: jsonStr });
    return new Response(jsonStr, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        "X-Veyra-Edge": "1",
      },
    });
  }
  return jsonResponse(result, 200, NO_STORE_CACHE_HEADERS);
}

export async function handleJobDetailApiGet(
  slugOrId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response | null> {
  const identifier = decodeURIComponent(slugOrId || "").trim();
  if (!identifier) return null;
  const sql = getSql(env);
  if (!sql) return null;

  const [deletedRows, jobRows] = await sql.transaction([
    sql(`SELECT "slug" FROM "DeletedJobSlug" WHERE "slug" = $1 LIMIT 1`, [identifier]),
    sql(
      `SELECT j.*, ${companyResponseExpression} AS "company", row_to_json(cat.*) AS "category"
       FROM "Job" j
       INNER JOIN "Company" c ON c."id" = j."companyId"
       INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
       WHERE j."slug" = $1 OR j."id" = $1
       LIMIT 1`,
      [identifier]
    ),
  ]);

  if (deletedRows.length > 0 || jobRows.length === 0) {
    return jsonResponse({ error: "Job listing not found" }, 404, NO_STORE_CACHE_HEADERS);
  }

  const job = jobRows[0] as Record<string, any>;
  if (!isJobPublicDetailVisible(job)) {
    return jsonResponse({ error: "Job listing not found" }, 404, NO_STORE_CACHE_HEADERS);
  }

  const availability = getJobAvailabilityState(job);
  const sanitizedJob = availability.canAcceptApplications
    ? job
    : { ...job, applicationUrl: null, applicationEmail: null, referralNote: null };

  const session = await verifyEdgeSession(req, env, ctx);
  const relatedPromise = sql(
    `SELECT j.*,
       json_build_object('name', c."name", 'slug', c."slug", 'logoUrl', ${companyLogoExpression}) AS "company",
       json_build_object('name', cat."name", 'slug', cat."slug") AS "category"
     FROM "Job" j
     INNER JOIN "Company" c ON c."id" = j."companyId"
     INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
     WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL AND j."id" <> $1
       AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       AND (j."categoryId" = $2 OR j."companyId" = $3)
     ORDER BY j."createdAt" DESC
     LIMIT 4`,
    [job.id, job.categoryId, job.companyId]
  );

  let isSaved = false;
  let applicationStatus: string | null = null;
  if (session?.userId) {
    const [relatedJobs, savedRows, appRows] = await sql.transaction([
      relatedPromise,
      sql(`SELECT "id" FROM "SavedJob" WHERE "userId" = $1 AND "jobId" = $2 LIMIT 1`, [session.userId, job.id]),
      sql(`SELECT "status" FROM "JobApplication" WHERE "userId" = $1 AND "jobId" = $2 LIMIT 1`, [session.userId, job.id]),
    ]);
    isSaved = savedRows.length > 0;
    applicationStatus = (appRows[0] as any)?.status || null;
    return jsonResponse({ job: sanitizedJob, relatedJobs, isSaved, applicationStatus }, 200, NO_STORE_CACHE_HEADERS);
  }

  const relatedJobs = await relatedPromise;
  return jsonResponse({ job: sanitizedJob, relatedJobs, isSaved, applicationStatus }, 200, NO_STORE_CACHE_HEADERS);
}

export async function handleJobSavePost(
  slugOrId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse(
      { error: "Unauthorized: Sign in required to save jobs" },
      401,
      PRIVATE_NO_STORE_HEADERS
    );
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, NO_STORE_CACHE_HEADERS);

  const identifier = decodeURIComponent(slugOrId || "").trim();
  const jobs = (await sql(
    `SELECT "id", "status", "deletedAt" FROM "Job" WHERE "slug" = $1 OR "id" = $1 LIMIT 1`,
    [identifier]
  )) as any[];
  const job = jobs[0];
  if (!job || !isJobPublicDetailVisible(job)) {
    return jsonResponse({ error: "Job not found" }, 404, NO_STORE_CACHE_HEADERS);
  }

  const existing = (await sql(
    `SELECT "id" FROM "SavedJob" WHERE "userId" = $1 AND "jobId" = $2 LIMIT 1`,
    [session.userId, job.id]
  )) as any[];

  if (existing.length > 0) {
    await sql(`DELETE FROM "SavedJob" WHERE "id" = $1`, [existing[0].id]);
    return jsonResponse({ saved: false, message: "Job removed from saved list" }, 200, NO_STORE_CACHE_HEADERS);
  }

  await sql(
    `INSERT INTO "SavedJob" ("id", "userId", "jobId", "createdAt") VALUES ($1, $2, $3, NOW())
     ON CONFLICT ("userId", "jobId") DO NOTHING`,
    [generateId("save"), session.userId, job.id]
  );
  return jsonResponse({ saved: true, message: "Job saved successfully" }, 200, NO_STORE_CACHE_HEADERS);
}

export async function handleJobViewOrClickPost(
  slugOrId: string,
  action: "view" | "click",
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const ua = req.headers.get("user-agent") || "";
  if (/bot|crawl|spider|slurp|headless|lighthouse/i.test(ua)) {
    return jsonResponse({ counted: false, reason: "BOT_FILTERED" }, 200, NO_STORE_CACHE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ counted: false }, 200, NO_STORE_CACHE_HEADERS);

  const identifier = decodeURIComponent(slugOrId || "").trim();
  const jobs = (await sql(
    `SELECT "id", "status", "deletedAt", "applicationDeadline" FROM "Job" WHERE "slug" = $1 OR "id" = $1 LIMIT 1`,
    [identifier]
  )) as any[];
  const job = jobs[0];

  if (!job || job.deletedAt || job.status !== "PUBLISHED") {
    return jsonResponse({ counted: false, reason: "JOB_NOT_PUBLISHED" }, 200, NO_STORE_CACHE_HEADERS);
  }

  if (action === "click") {
    if (!isJobAcceptingApplications(job)) {
      return jsonResponse({ counted: false }, 200, NO_STORE_CACHE_HEADERS);
    }
    ctx.waitUntil(
      sql(`UPDATE "Job" SET "applyClickCount" = "applyClickCount" + 1 WHERE "id" = $1`, [job.id]).catch(() => {})
    );
    return jsonResponse({ counted: true }, 200, NO_STORE_CACHE_HEADERS);
  }

  const session = await verifyEdgeSession(req, env, ctx);
  if (session?.role === "ADMIN") {
    return jsonResponse({ counted: false, reason: "ADMIN_PREVIEW_EXCLUDED" }, 200, NO_STORE_CACHE_HEADERS);
  }

  const ipHash = await sha256Hex(getClientIp(req));
  ctx.waitUntil(
    sql.transaction([
      sql(`UPDATE "Job" SET "viewCount" = "viewCount" + 1 WHERE "id" = $1`, [job.id]),
      sql(
        `INSERT INTO "JobView" ("id", "jobId", "userId", "userAgent", "ipHash", "viewedAt")
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [generateId("jv"), job.id, session?.userId || null, ua.slice(0, 500), ipHash]
      ),
    ]).catch(() => {})
  );
  return jsonResponse({ counted: true }, 200, NO_STORE_CACHE_HEADERS);
}

export async function handleStudentJobsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse({ error: "Unauthorized: Sign in required" }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const [savedRows, appRows] = await sql.transaction([
    sql(
      `SELECT s."id", s."createdAt" AS "savedAt",
         j.*, row_to_json(c.*) AS "company", row_to_json(cat.*) AS "category"
       FROM "SavedJob" s
       INNER JOIN "Job" j ON j."id" = s."jobId"
       INNER JOIN "Company" c ON c."id" = j."companyId"
       INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
       WHERE s."userId" = $1 AND j."deletedAt" IS NULL AND j."status" NOT IN ('DELETED', 'ARCHIVED', 'DRAFT')
       ORDER BY s."createdAt" DESC
       LIMIT 50`,
      [session.userId]
    ),
    sql(
      `SELECT a."id", a."status" AS "appStatus", a."method", a."notes", a."appliedAt", a."updatedAt" AS "appUpdatedAt",
         j.*, row_to_json(c.*) AS "company", row_to_json(cat.*) AS "category"
       FROM "JobApplication" a
       INNER JOIN "Job" j ON j."id" = a."jobId"
       INNER JOIN "Company" c ON c."id" = j."companyId"
       INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
       WHERE a."userId" = $1 AND j."deletedAt" IS NULL AND j."status" NOT IN ('DELETED', 'ARCHIVED', 'DRAFT')
       ORDER BY a."updatedAt" DESC
       LIMIT 50`,
      [session.userId]
    ),
  ]);

  const savedJobs = (savedRows as any[]).map((row) => {
    const { savedAt, ...jobRest } = row;
    return {
      id: row.id,
      savedAt,
      job: jobRest,
      title: row.title,
      slug: row.slug,
      location: row.location,
      workMode: row.workMode,
      salaryRange: row.salaryRange,
      company: row.company,
    };
  });

  const applications = (appRows as any[]).map((row) => {
    const { appStatus, method, notes, appliedAt, appUpdatedAt, ...jobRest } = row;
    return {
      id: row.id,
      status: appStatus,
      method,
      notes,
      appliedAt,
      updatedAt: appUpdatedAt,
      job: jobRest,
      title: row.title,
      slug: row.slug,
      company: row.company,
    };
  });

  return jsonResponse(
    {
      savedJobs,
      applications,
      stats: {
        totalSaved: savedJobs.length,
        totalApplied: applications.filter((a) => a.status === "APPLIED").length,
        underReview: applications.filter(
          (a) => a.status === "UNDER_REVIEW" || a.status === "SHORTLISTED"
        ).length,
        interviewScheduled: applications.filter((a) => a.status === "INTERVIEW_SCHEDULED").length,
      },
    },
    200,
    PRIVATE_NO_STORE_HEADERS
  );
}

function renderJobsListSsrSection(
  heading: string,
  subtitle: string,
  jobs: Array<Record<string, any>>,
  prepGuidance?: { title: string; summary: string }
): string {
  const cards = jobs
    .map(
      (j) => `<article style="background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:20px;">
        <h2 style="margin:0 0 6px;font-size:17px;color:#fff;"><a href="/jobs/${escapeHtml(j.slug)}" style="color:#fff;text-decoration:none;">${escapeHtml(j.title)}</a></h2>
        <div style="font-size:13px;color:#818cf8;margin-bottom:8px;">${escapeHtml(j.company?.name || "Hiring Organization")} • ${escapeHtml(j.location || "India / Remote")} (${escapeHtml(j.workMode || "ONSITE")})</div>
        <p style="margin:0;font-size:13px;color:#94a3b8;line-height:1.5;">${escapeHtml(String(j.aboutRole || "").slice(0, 220))}</p>
      </article>`
    )
    .join("\n");

  const guidanceHtml = prepGuidance
    ? `<section style="margin-top:28px;padding:20px;border-radius:16px;border:1px solid #1e293b;background:#0b1120;">
        <h2 style="margin:0 0 8px;font-size:18px;color:#fff;">${escapeHtml(prepGuidance.title)}</h2>
        <p style="margin:0 0 12px;font-size:14px;color:#cbd5e1;line-height:1.6;">${escapeHtml(prepGuidance.summary)}</p>
        <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:13px;">
          <a href="/jobs" style="color:#818cf8;text-decoration:underline;">All Verified Jobs</a>
          <a href="/ai-mock-interview" style="color:#818cf8;text-decoration:underline;">Practice AI Mock Interview</a>
          <a href="/coding-interview" style="color:#818cf8;text-decoration:underline;">Live Coding Sandbox</a>
          <a href="/resume-intelligence" style="color:#818cf8;text-decoration:underline;">Check Resume ATS Score</a>
        </div>
      </section>`
    : "";

  return `<main id="veyrai-edge-ssr-content" style="max-width:1120px;margin:0 auto;padding:96px 16px 64px;color:#f1f5f9;">
    <h1 style="font-size:32px;font-weight:800;margin:0 0 10px;color:#fff;">${escapeHtml(heading)}</h1>
    <p style="font-size:15px;color:#94a3b8;margin:0 0 28px;">${escapeHtml(subtitle)}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;">${cards || "<p>Loading live verified positions...</p>"}</div>
    ${guidanceHtml}
  </main>`;
}

const VIRTUAL_JOB_CATEGORIES: Record<string, { name: string; description: string }> = {
  "fresher-jobs": {
    name: "Fresher Tech Jobs",
    description: "Entry-level software engineering, fresher developer jobs, and graduate technical openings across startups and enterprise teams.",
  },
  "internships": {
    name: "Student Internships",
    description: "Verified engineering, product, and data science internships for students and recent graduates.",
  },
  "software-engineering": {
    name: "Software Engineering",
    description: "Full-stack, backend, frontend, and systems engineering positions with verified technical interview prep.",
  },
  "remote-jobs": {
    name: "Remote Opportunities",
    description: "Verified remote engineering and technical positions open for distributed applicants.",
  },
  "ai-ml-jobs": {
    name: "AI & Machine Learning Jobs",
    description: "Applied AI, LLM engineering, machine learning, and data science roles.",
  },
};

export async function handleJobsPortalHtmlGet(
  url: URL,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext,
  routeContext: { type: "all" } | { type: "category"; slug: string } | { type: "company"; slug: string }
): Promise<Response | null> {
  const hasSessionCookie = Boolean(getCookie(req, SESSION_COOKIE));
  const publicHtmlCacheKey = `list:${url.pathname}${url.search}`;
  if (!hasSessionCookie) {
    const cachedHtml = publicJobsHtmlCache.get(publicHtmlCacheKey);
    if (cachedHtml && cachedHtml.expiresAt > Date.now()) {
      return new Response(cachedHtml.html, { status: 200, headers: PUBLIC_JOBS_HTML_HEADERS });
    }
  }

  const shellHtml = await loadShellHtml(env, req.url, "/_edge_shells/jobs-list.html");
  if (!shellHtml) return null; // Graceful fallback if edge shell asset is absent

  const sql = getSql(env);
  if (!sql) return null;

  const p = url.searchParams;
  let categoryInfo: Record<string, any> | null = null;
  let companyInfo: Record<string, any> | null = null;

  if (routeContext.type === "category") {
    const cleanCatSlug = routeContext.slug.toLowerCase().trim();
    const rows = (await sql(
      `SELECT "id", "name", "slug", "description" FROM "JobCategory" WHERE "slug" = $1 LIMIT 1`,
      [cleanCatSlug]
    )) as any[];
    if (rows.length > 0) {
      categoryInfo = rows[0];
    } else if (VIRTUAL_JOB_CATEGORIES[cleanCatSlug]) {
      categoryInfo = {
        id: cleanCatSlug,
        slug: cleanCatSlug,
        name: VIRTUAL_JOB_CATEGORIES[cleanCatSlug].name,
        description: VIRTUAL_JOB_CATEGORIES[cleanCatSlug].description,
      };
    } else {
      return new Response(
        buildNotFoundHtml(
          "Job Category Not Found | Veyrai Jobs",
          "Job Category Not Found",
          "This job category does not exist or has been moved."
        ),
        { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", ...NO_STORE_CACHE_HEADERS } }
      );
    }
  } else if (routeContext.type === "company") {
    const rows = (await sql(
      `SELECT "id", "name", "slug", "verified" FROM "Company" WHERE "slug" = $1 LIMIT 1`,
      [routeContext.slug]
    )) as any[];
    if (rows.length === 0) {
      return new Response(
        buildNotFoundHtml(
          "Company Not Found | Veyrai Jobs",
          "Company Not Found",
          "This company profile does not exist on Veyrai Jobs."
        ),
        { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", ...NO_STORE_CACHE_HEADERS } }
      );
    }
    companyInfo = rows[0];
  }

  const pageNum = Math.max(1, parseInt(p.get("page") || "1", 10) || 1);
  const filters = {
    search: (p.get("search") || p.get("q") || "").trim() || undefined,
    category: routeContext.type === "category" ? routeContext.slug : (p.get("category") || "").trim() || undefined,
    workMode: (p.get("workMode") || "ALL").trim().toUpperCase(),
    employmentType: (p.get("employmentType") || p.get("type") || "ALL").trim().toUpperCase(),
    experienceLevel: (p.get("experienceLevel") || p.get("experience") || p.get("exp") || "ALL").trim().toUpperCase(),
    location: (p.get("location") || p.get("loc") || "").trim() || undefined,
    companySlug: routeContext.type === "company" ? routeContext.slug : (p.get("companySlug") || p.get("company") || "").trim() || undefined,
    hasReferral: p.get("hasReferral") === "true" || p.get("referral") === "true",
    sortBy: (p.get("sortBy") || p.get("sort") || "newest").trim().toLowerCase(),
    page: pageNum,
    limit: 12,
  };

  const [initialData, session] = await Promise.all([
    queryJobsAndFacets(env, filters),
    verifyEdgeSession(req, env, ctx),
  ]);
  if (!initialData) return null;

  const hasFilterParams = Boolean(
    filters.search ||
      (routeContext.type === "all" && filters.category) ||
      filters.workMode !== "ALL" ||
      filters.employmentType !== "ALL" ||
      filters.experienceLevel !== "ALL" ||
      filters.location ||
      filters.hasReferral ||
      filters.sortBy !== "newest" ||
      pageNum > 1
  );

  let title = pageNum > 1 ? `Veyrai Jobs — Page ${pageNum} | Tech Internships & Openings` : "Veyrai Jobs — Tech Internships & Openings";
  let description = "Explore verified tech jobs, internships, and fresher engineering openings at top companies. Search with zero login required and prepare with voice AI.";
  let canonical = "https://veyrai.world/jobs";
  let robots = hasFilterParams ? "noindex, follow" : "index, follow";
  let heading = "Verified Tech Jobs & Internships";

  if (categoryInfo) {
    title = `${categoryInfo.name} in India & Remote | Veyrai Jobs`;
    description = `${categoryInfo.description || `Browse verified ${categoryInfo.name} openings at top companies.`} Compare requirements and practice live technical rounds on Veyrai.`;
    canonical = `https://veyrai.world/jobs/category/${categoryInfo.slug}`;
    robots = initialData.total > 0 ? "index, follow" : "noindex, follow";
    heading = `${categoryInfo.name}`;
  } else if (companyInfo) {
    title = `${companyInfo.name} Jobs & Internships | Veyrai Jobs`;
    description = `Explore ${initialData.total} verified open position${initialData.total === 1 ? "" : "s"} at ${companyInfo.name} on Veyrai Jobs. Review skills, eligibility, and practice AI mock interviews.`;
    canonical = `https://veyrai.world/jobs/company/${companyInfo.slug}`;
    robots = initialData.total > 0 ? "index, follow" : "noindex, follow";
    heading = `${companyInfo.name} Open Positions`;
  }

  const prepGuidance = companyInfo
    ? {
        title: `Preparing for Technical Interviews at ${companyInfo.name}`,
        summary: `Candidates applying to ${companyInfo.name} can review role-specific eligibility, compare technical stack expectations, check ATS resume alignment on Veyrai Resume Intelligence, and rehearse live voice coding and architecture trade-offs before screening.`,
      }
    : categoryInfo
    ? {
        title: `${categoryInfo.name} — Role Preparation & Evaluation Scope`,
        summary: `Compare verified ${categoryInfo.name} opportunities across startups and enterprise engineering teams. Pair each listing with targeted coding practice, resume diagnostic scoring, and adaptive voice mock interviews on Veyrai.`,
      }
    : undefined;

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: heading,
    description,
    url: canonical,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: initialData.jobs.length,
      itemListElement: initialData.jobs.map((job: any, idx: number) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `https://veyrai.world/jobs/${job.slug}`,
        name: `${job.title} at ${job.company?.name || "Hiring Company"}`,
      })),
    },
  };

  const breadcrumbs = [
    { "@type": "ListItem", position: 1, name: "Home", item: "https://veyrai.world" },
    { "@type": "ListItem", position: 2, name: "Jobs & Internships", item: "https://veyrai.world/jobs" },
  ];
  if (categoryInfo) {
    breadcrumbs.push({ "@type": "ListItem", position: 3, name: categoryInfo.name, item: canonical });
  } else if (companyInfo) {
    breadcrumbs.push({ "@type": "ListItem", position: 3, name: companyInfo.name, item: canonical });
  }

  const breadcrumbsJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbs,
  };

  const html = injectEdgeDocument(shellHtml, {
    title,
    description,
    robots,
    canonical,
    jsonLdBlocks: [collectionJsonLd, breadcrumbsJsonLd],
    edgeData: {
      initialData,
      initialFilters: {
        category: filters.category,
        companySlug: filters.companySlug,
        search: filters.search,
        workMode: filters.workMode,
        employmentType: filters.employmentType,
        experienceLevel: filters.experienceLevel,
        location: filters.location,
        sortBy: filters.sortBy,
        hasReferral: filters.hasReferral || undefined,
      },
      isAuthenticated: Boolean(session?.userId),
    },
    ssrHtml: renderJobsListSsrSection(heading, description, initialData.jobs, prepGuidance),
  });

  if (!hasSessionCookie && !session?.userId && robots === "index, follow") {
    if (publicJobsHtmlCache.size >= 150) {
      const oldestKey = publicJobsHtmlCache.keys().next().value;
      if (oldestKey) publicJobsHtmlCache.delete(oldestKey);
    }
    publicJobsHtmlCache.set(publicHtmlCacheKey, { expiresAt: Date.now() + PUBLIC_JOBS_HTML_TTL_MS, html });
    return new Response(html, { status: 200, headers: PUBLIC_JOBS_HTML_HEADERS });
  }

  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", ...NO_STORE_CACHE_HEADERS },
  });
}

export async function handleJobDetailHtmlGet(
  slugOrId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response | null> {
  const identifier = decodeURIComponent(slugOrId || "").trim();
  if (!identifier) return null;

  const hasSessionCookie = Boolean(getCookie(req, SESSION_COOKIE));
  const detailCacheKey = `detail:${identifier}`;
  if (!hasSessionCookie) {
    const cachedHtml = publicJobsHtmlCache.get(detailCacheKey);
    if (cachedHtml && cachedHtml.expiresAt > Date.now()) {
      return new Response(cachedHtml.html, { status: 200, headers: PUBLIC_JOBS_HTML_HEADERS });
    }
  }

  const sql = getSql(env);
  if (!sql) return null;

  const [deletedRows, redirectRows, jobRows] = await sql.transaction([
    sql(`SELECT "slug" FROM "DeletedJobSlug" WHERE "slug" = $1 LIMIT 1`, [identifier]),
    sql(`SELECT "toSlug" FROM "JobSlugRedirect" WHERE "fromSlug" = $1 LIMIT 1`, [identifier]),
    sql(
      `SELECT j.*, ${companyResponseExpression} AS "company", row_to_json(cat.*) AS "category"
       FROM "Job" j
       INNER JOIN "Company" c ON c."id" = j."companyId"
       INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
       WHERE j."slug" = $1 OR j."id" = $1
       LIMIT 1`,
      [identifier]
    ),
  ]);

  if (deletedRows.length > 0) {
    return new Response(
      buildNotFoundHtml(
        "Job Not Found | Veyrai Jobs",
        "Job Listing Unavailable",
        "This job listing has been removed or expired."
      ),
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", ...NO_STORE_CACHE_HEADERS } }
    );
  }

  if (jobRows.length === 0 && redirectRows.length > 0 && redirectRows[0]?.toSlug) {
    const toSlug = String(redirectRows[0].toSlug);
    if (toSlug !== identifier) {
      return new Response(null, {
        status: 308,
        headers: { Location: `/jobs/${toSlug}`, ...NO_STORE_CACHE_HEADERS },
      });
    }
  }

  const job = jobRows[0] as Record<string, any> | undefined;
  if (!job || !isJobPublicDetailVisible(job)) {
    return new Response(
      buildNotFoundHtml(
        "Job Not Found | Veyrai Jobs",
        "Job Listing Not Found",
        "This job opening could not be found or is no longer publicly listed."
      ),
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", ...NO_STORE_CACHE_HEADERS } }
    );
  }

  const shellHtml = await loadShellHtml(env, req.url, "/_edge_shells/jobs-detail.html");
  if (!shellHtml) return null;

  const availability = getJobAvailabilityState(job);
  const sanitizedJob = availability.canAcceptApplications
    ? job
    : { ...job, applicationUrl: null, applicationEmail: null, referralNote: null };

  const session = await verifyEdgeSession(req, env, ctx);
  const relatedPromise = sql(
    `SELECT j.*,
       json_build_object('name', c."name", 'slug', c."slug", 'logoUrl', ${companyLogoExpression}) AS "company",
       json_build_object('name', cat."name", 'slug', cat."slug") AS "category"
     FROM "Job" j
     INNER JOIN "Company" c ON c."id" = j."companyId"
     INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
     WHERE j."status" = 'PUBLISHED' AND j."deletedAt" IS NULL AND j."id" <> $1
       AND (j."applicationDeadline" IS NULL OR j."applicationDeadline" >= NOW())
       AND (j."categoryId" = $2 OR j."companyId" = $3)
     ORDER BY j."createdAt" DESC
     LIMIT 4`,
    [job.id, job.categoryId, job.companyId]
  );

  let relatedJobs: any[] = [];
  let isSaved = false;
  let applicationStatus: string | null = null;
  if (session?.userId) {
    const [rel, savedRows, appRows] = await sql.transaction([
      relatedPromise,
      sql(`SELECT "id" FROM "SavedJob" WHERE "userId" = $1 AND "jobId" = $2 LIMIT 1`, [session.userId, job.id]),
      sql(`SELECT "status" FROM "JobApplication" WHERE "userId" = $1 AND "jobId" = $2 LIMIT 1`, [session.userId, job.id]),
    ]);
    relatedJobs = rel as any[];
    isSaved = savedRows.length > 0;
    applicationStatus = (appRows[0] as any)?.status || null;
  } else {
    relatedJobs = (await relatedPromise) as any[];
  }

  const companyName = job.company?.name || "Hiring Organization";
  const isExpired =
    job.status !== "PUBLISHED" ||
    Boolean(job.applicationDeadline && new Date(job.applicationDeadline) < new Date());

  const title = `${job.title} at ${companyName} | Veyrai Jobs`;
  const description = `${job.title} opening at ${companyName} in ${job.location} (${job.workMode || "ONSITE"}). ${job.experienceRequirement || job.experienceLevel}. View requirements, skills, and prepare with Veyrai AI.`;
  const canonical = `https://veyrai.world/jobs/${job.slug}`;
  const robots = isExpired ? "noindex, follow" : "index, follow";

  const parsedSections = parseJobSections(job);
  let jobPostingJsonLd: Record<string, any> | null = null;

  if (!isExpired) {
    let skillsArray: string[] = [];
    try { skillsArray = JSON.parse(job.requiredSkills || "[]"); } catch {}

    let orgLogo = "https://veyrai.world/logo.png";
    if (job.company?.logoUrl) {
      if (job.company.logoUrl.startsWith("http") || job.company.logoUrl.startsWith("data:")) {
        orgLogo = job.company.logoUrl;
      } else if (job.company.logoUrl.startsWith("/")) {
        orgLogo = `https://veyrai.world${job.company.logoUrl}`;
      }
    }

    const parsedCreated = job.createdAt ? new Date(job.createdAt) : new Date();
    const datePosted = isNaN(parsedCreated.getTime()) ? new Date() : parsedCreated;
    const parsedDeadline = job.applicationDeadline ? new Date(job.applicationDeadline) : null;
    const validThrough = parsedDeadline && !isNaN(parsedDeadline.getTime()) ? parsedDeadline.toISOString() : undefined;

    const employmentTypeMap: Record<string, string> = {
      FULL_TIME: "FULL_TIME",
      INTERNSHIP: "INTERN",
      PART_TIME: "PART_TIME",
      CONTRACT: "CONTRACTOR",
    };

    let baseSalarySchema: any = undefined;
    if (job.salaryRange) {
      const isMonthly = /month/i.test(job.salaryRange);
      const numbers = String(job.salaryRange).match(/[\d,]+/g);
      if (numbers && numbers.length > 0) {
        const cleanNums = numbers
          .map((n: string) => parseInt(n.replace(/,/g, ""), 10))
          .filter((n: number) => !isNaN(n) && n > 0);
        if (cleanNums.length === 1) {
          baseSalarySchema = {
            "@type": "MonetaryAmount",
            currency: job.salaryCurrency || "INR",
            value: { "@type": "QuantitativeValue", value: cleanNums[0], unitText: isMonthly ? "MONTH" : "YEAR" },
          };
        } else if (cleanNums.length >= 2) {
          baseSalarySchema = {
            "@type": "MonetaryAmount",
            currency: job.salaryCurrency || "INR",
            value: {
              "@type": "QuantitativeValue",
              minValue: Math.min(cleanNums[0], cleanNums[1]),
              maxValue: Math.max(cleanNums[0], cleanNums[1]),
              unitText: isMonthly ? "MONTH" : "YEAR",
            },
          };
        }
      }
    }

    let fullDescriptionHtml = `<p>${escapeHtml(job.aboutRole || "").replace(/\n/g, "<br/>")}</p>`;
    for (const sec of parsedSections) {
      if (sec.contentType === "list" && sec.items.length > 0) {
        fullDescriptionHtml += `<h3>${escapeHtml(sec.title)}</h3><ul>${sec.items.map((it) => `<li>${escapeHtml(it)}</li>`).join("")}</ul>`;
      } else if (sec.contentType === "tags" && sec.items.length > 0) {
        fullDescriptionHtml += `<h3>${escapeHtml(sec.title)}</h3><p>${sec.items.map((it) => escapeHtml(it)).join(", ")}</p>`;
      } else if (sec.contentType === "text" && sec.content) {
        fullDescriptionHtml += `<h3>${escapeHtml(sec.title)}</h3><p>${escapeHtml(sec.content).replace(/\n/g, "<br/>")}</p>`;
      }
    }

    const loc = buildJobPostingLocationSchema({
      workMode: job.workMode,
      location: job.location,
      streetAddress: job.streetAddress,
      addressLocality: job.addressLocality,
      addressRegion: job.addressRegion,
      postalCode: job.postalCode,
      addressCountry: job.addressCountry,
      applicantLocationRequirements: job.applicantLocationRequirements,
      company: job.company,
    });

    jobPostingJsonLd = {
      "@context": "https://schema.org",
      "@type": "JobPosting",
      title: job.title,
      description: fullDescriptionHtml,
      datePosted: datePosted.toISOString(),
      ...(validThrough ? { validThrough } : {}),
      employmentType: employmentTypeMap[job.employmentType] || "FULL_TIME",
      hiringOrganization: {
        "@type": "Organization",
        name: companyName,
        ...(job.company?.websiteUrl ? { sameAs: job.company.websiteUrl } : {}),
        logo: orgLogo,
      },
      identifier: { "@type": "PropertyValue", name: companyName, value: job.id },
      ...(loc.jobLocation ? { jobLocation: loc.jobLocation } : {}),
      ...(loc.jobLocationType ? { jobLocationType: loc.jobLocationType } : {}),
      ...(loc.applicantLocationRequirements ? { applicantLocationRequirements: loc.applicantLocationRequirements } : {}),
      ...(job.applicationType === "DIRECT_VEYRAI" ? { directApply: true } : {}),
      ...(baseSalarySchema ? { baseSalary: baseSalarySchema } : {}),
      ...(skillsArray.length > 0 ? { skills: skillsArray.join(", ") } : {}),
    };
  }

  const breadcrumbsJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://veyrai.world" },
      { "@type": "ListItem", position: 2, name: "Jobs & Internships", item: "https://veyrai.world/jobs" },
      { "@type": "ListItem", position: 3, name: job.category?.name || "Category", item: `https://veyrai.world/jobs/category/${job.category?.slug || "software-engineering"}` },
      { "@type": "ListItem", position: 4, name: `${job.title} at ${companyName}`, item: canonical },
    ],
  };

  const ssrSectionsHtml = parsedSections
    .map((sec) => {
      if (sec.contentType === "list" && sec.items.length > 0) {
        return `<section style="margin-top:20px;"><h2 style="font-size:18px;color:#fff;">${escapeHtml(sec.title)}</h2><ul>${sec.items.map((it) => `<li style="color:#cbd5e1;margin:4px 0;">${escapeHtml(it)}</li>`).join("")}</ul></section>`;
      }
      if (sec.contentType === "tags" && sec.items.length > 0) {
        return `<section style="margin-top:20px;"><h2 style="font-size:18px;color:#fff;">${escapeHtml(sec.title)}</h2><p style="color:#cbd5e1;">${sec.items.map((it) => escapeHtml(it)).join(", ")}</p></section>`;
      }
      if (sec.contentType === "text" && sec.content) {
        return `<section style="margin-top:20px;"><h2 style="font-size:18px;color:#fff;">${escapeHtml(sec.title)}</h2><p style="color:#cbd5e1;white-space:pre-line;">${escapeHtml(sec.content)}</p></section>`;
      }
      return "";
    })
    .join("\n");

  const ssrHtml = `<article id="veyrai-edge-ssr-content" style="max-width:960px;margin:0 auto;padding:96px 16px 64px;color:#f1f5f9;">
    <h1 style="font-size:32px;font-weight:800;margin:0 0 8px;color:#fff;">${escapeHtml(job.title)}</h1>
    <div style="font-size:15px;color:#818cf8;margin-bottom:16px;">${escapeHtml(companyName)} • ${escapeHtml(job.location || "")} (${escapeHtml(job.workMode || "ONSITE")}) • ${escapeHtml(job.employmentType || "FULL_TIME")}</div>
    <p style="font-size:15px;line-height:1.6;color:#cbd5e1;">${escapeHtml(job.aboutRole || "")}</p>
    ${ssrSectionsHtml}
  </article>`;

  const html = injectEdgeDocument(shellHtml, {
    title,
    description,
    robots,
    canonical,
    ogTitle: title,
    ogDescription: description,
    ogUrl: canonical,
    jsonLdBlocks: [jobPostingJsonLd, breadcrumbsJsonLd],
    edgeData: {
      initialData: { job: sanitizedJob, relatedJobs, isSaved, applicationStatus },
      isAuthenticated: Boolean(session?.userId),
    },
    ssrHtml,
  });

  if (!hasSessionCookie && !session?.userId && !isExpired) {
    if (publicJobsHtmlCache.size >= 150) {
      const oldestKey = publicJobsHtmlCache.keys().next().value;
      if (oldestKey) publicJobsHtmlCache.delete(oldestKey);
    }
    publicJobsHtmlCache.set(detailCacheKey, { expiresAt: Date.now() + PUBLIC_JOBS_HTML_TTL_MS, html });
    return new Response(html, { status: 200, headers: PUBLIC_JOBS_HTML_HEADERS });
  }

  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8", ...NO_STORE_CACHE_HEADERS },
  });
}

async function assertEdgeJobsAdmin(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<
  | { ok: true; sql: NonNullable<ReturnType<typeof getSql>>; session: NonNullable<Awaited<ReturnType<typeof verifyEdgeSession>>> }
  | { ok: false; response: Response }
> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session || !session.userId) {
    return {
      ok: false,
      response: jsonResponse(
        { error: "Unauthorized: Authentication required." },
        401,
        PRIVATE_NO_STORE_HEADERS
      ),
    };
  }
  const configuredFounder = (getEnvVar(env, "FOUNDER_ADMIN_EMAIL") || "").trim().toLowerCase();
  const normalizedEmail = String(session.email || "").trim().toLowerCase();
  const isFounder = isFounderEmail(normalizedEmail) || (Boolean(configuredFounder) && normalizedEmail === configuredFounder);
  if (!isFounder) {
    return {
      ok: false,
      response: jsonResponse(
        { error: "Forbidden: You don't have permission to access this section." },
        403,
        PRIVATE_NO_STORE_HEADERS
      ),
    };
  }
  const sql = getSql(env);
  if (!sql) {
    return {
      ok: false,
      response: jsonResponse(
        { error: "Database temporarily unavailable." },
        503,
        PRIVATE_NO_STORE_HEADERS
      ),
    };
  }
  return { ok: true, sql, session };
}

export async function handleAdminJobsListGet(
  url: URL,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await assertEdgeJobsAdmin(req, env, ctx);
  if (!auth.ok) return auth.response;

  const { sql } = auth;
  const status = (url.searchParams.get("status") || "ALL").toUpperCase();
  const search = (url.searchParams.get("search") || "").trim();
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const offset = (page - 1) * limit;

  const params: any[] = [];
  const clauses: string[] = [];

  if (status === "TRASH" || status === "DELETED") {
    clauses.push(`(j."status" IN ('DELETED', 'TRASH') OR j."deletedAt" IS NOT NULL)`);
  } else if (status && status !== "ALL") {
    params.push(status);
    clauses.push(`j."status" = $${params.length} AND j."deletedAt" IS NULL`);
  } else {
    clauses.push(`j."status" NOT IN ('DELETED', 'TRASH') AND j."deletedAt" IS NULL`);
  }

  if (search) {
    params.push(`%${search}%`);
    const pIdx = params.length;
    clauses.push(`(j."title" ILIKE $${pIdx} OR c."name" ILIKE $${pIdx})`);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const listParams = [...params, limit, offset];
  const limitParam = `$${listParams.length - 1}`;
  const offsetParam = `$${listParams.length}`;

  const [countRows, jobRows, metricsRows, subRows, repRows] = await sql.transaction([
    sql(`SELECT COUNT(*)::int AS "total" FROM "Job" j INNER JOIN "Company" c ON c."id" = j."companyId" ${whereSql}`, params),
    sql(
      `SELECT j.*,
              json_build_object('id', c."id", 'name', c."name", 'slug', c."slug", 'logoUrl', ${companyLogoExpression}) AS "company",
              json_build_object('id', cat."id", 'name', cat."name", 'slug', cat."slug") AS "category",
              json_build_object(
                'applications', (SELECT COUNT(*)::int FROM "JobApplication" ja WHERE ja."jobId" = j."id"),
                'savedBy', (SELECT COUNT(*)::int FROM "SavedJob" sj WHERE sj."jobId" = j."id"),
                'views', (SELECT COUNT(*)::int FROM "JobView" jv WHERE jv."jobId" = j."id"),
                'reports', (SELECT COUNT(*)::int FROM "JobReport" jr WHERE jr."jobId" = j."id")
              ) AS "_count"
       FROM "Job" j
       INNER JOIN "Company" c ON c."id" = j."companyId"
       INNER JOIN "JobCategory" cat ON cat."id" = j."categoryId"
       ${whereSql}
       ORDER BY j."createdAt" DESC
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      listParams
    ),
    sql(
      `SELECT
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" NOT IN ('DELETED', 'TRASH'))::int AS "totalJobs",
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" = 'PUBLISHED')::int AS "publishedJobs",
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" = 'DRAFT')::int AS "draftJobs",
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" IN ('CLOSED', 'EXPIRED'))::int AS "expiredJobs",
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" = 'ARCHIVED')::int AS "archivedJobs",
         COUNT(*) FILTER (WHERE "deletedAt" IS NOT NULL OR "status" IN ('DELETED', 'TRASH'))::int AS "trashJobs",
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" = 'PAUSED')::int AS "pausedJobs"
       FROM "Job"`
    ),
    sql(`SELECT COUNT(*)::int AS "pending" FROM "JobSubmission" WHERE "status" = 'PENDING'`),
    sql(`SELECT COUNT(*)::int AS "pending" FROM "JobReport" WHERE "status" = 'PENDING'`),
  ]);

  const total = Number(countRows[0]?.total || 0);
  const m = metricsRows[0] || {};
  return jsonResponse(
    {
      jobs: jobRows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      metrics: {
        totalJobs: Number(m.totalJobs || 0),
        publishedJobs: Number(m.publishedJobs || 0),
        draftJobs: Number(m.draftJobs || 0),
        expiredJobs: Number(m.expiredJobs || 0),
        closedJobs: Number(m.expiredJobs || 0),
        archivedJobs: Number(m.archivedJobs || 0),
        trashJobs: Number(m.trashJobs || 0),
        pendingSubmissions: Number(subRows[0]?.pending || 0),
        pendingReports: Number(repRows[0]?.pending || 0),
        pausedJobs: Number(m.pausedJobs || 0),
      },
    },
    200,
    { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
  );
}

export async function handleAdminJobsMetadataGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await assertEdgeJobsAdmin(req, env, ctx);
  if (!auth.ok) return auth.response;

  const [companies, categories] = await auth.sql.transaction([
    auth.sql(
      `SELECT "id", "name", "slug", "logoUrl", "logoSourceType", "logoStatus", "logoIsManuallyManaged",
              "websiteUrl", "domain", "description", "industry", "headquarters", "linkedinUrl"
       FROM "Company"
       ORDER BY "name" ASC`
    ),
    auth.sql(`SELECT "id", "name", "slug" FROM "JobCategory" ORDER BY "order" ASC`),
  ]);

  return jsonResponse({ companies, categories }, 200, { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" });
}

export async function handleAdminJobsAnalyticsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await assertEdgeJobsAdmin(req, env, ctx);
  if (!auth.ok) return auth.response;

  const [jobAgg, viewsRows, savedRows, appRows, subRows, repRows, topRows, catRows] = await auth.sql.transaction([
    auth.sql(
      `SELECT
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" NOT IN ('DELETED', 'TRASH'))::int AS "totalJobs",
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" = 'PUBLISHED')::int AS "activeJobs",
         COUNT(*) FILTER (WHERE "deletedAt" IS NULL AND "status" IN ('CLOSED', 'EXPIRED'))::int AS "expiredJobs",
         COALESCE(SUM("applyClickCount") FILTER (WHERE "deletedAt" IS NULL AND "status" NOT IN ('DELETED', 'TRASH')), 0)::int AS "totalApplyClicks"
       FROM "Job"`
    ),
    auth.sql(`SELECT COUNT(*)::int AS "c" FROM "JobView"`),
    auth.sql(`SELECT COUNT(*)::int AS "c" FROM "SavedJob"`),
    auth.sql(`SELECT COUNT(*)::int AS "c" FROM "JobApplication"`),
    auth.sql(`SELECT COUNT(*)::int AS "c" FROM "JobSubmission" WHERE "status" = 'PENDING'`),
    auth.sql(`SELECT COUNT(*)::int AS "c" FROM "JobReport" WHERE "status" = 'PENDING'`),
    auth.sql(
      `SELECT j."id", j."title", j."slug", j."viewCount", j."applyClickCount",
              json_build_object('name', c."name") AS "company"
       FROM "Job" j
       INNER JOIN "Company" c ON c."id" = j."companyId"
       WHERE j."deletedAt" IS NULL AND j."status" = 'PUBLISHED'
       ORDER BY j."viewCount" DESC
       LIMIT 5`
    ),
    auth.sql(
      `SELECT cat."name", cat."slug",
              COUNT(j."id") FILTER (WHERE j."deletedAt" IS NULL AND j."status" = 'PUBLISHED')::int AS "jobCount"
       FROM "JobCategory" cat
       LEFT JOIN "Job" j ON j."categoryId" = cat."id"
       GROUP BY cat."id", cat."name", cat."slug", cat."order"
       ORDER BY cat."order" ASC`
    ),
  ]);

  const agg = jobAgg[0] || {};
  return jsonResponse(
    {
      totalJobs: Number(agg.totalJobs || 0),
      activeJobs: Number(agg.activeJobs || 0),
      expiredJobs: Number(agg.expiredJobs || 0),
      totalViews: Number(viewsRows[0]?.c || 0),
      totalApplyClicks: Number(agg.totalApplyClicks || 0),
      totalSaved: Number(savedRows[0]?.c || 0),
      totalApplications: Number(appRows[0]?.c || 0),
      pendingSubmissions: Number(subRows[0]?.c || 0),
      pendingReports: Number(repRows[0]?.c || 0),
      topJobs: topRows,
      categories: catRows.map((c: any) => ({
        name: c.name,
        slug: c.slug,
        jobCount: Number(c.jobCount || 0),
      })),
    },
    200,
    { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" }
  );
}

export async function handleAdminJobsSubmissionsGet(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await assertEdgeJobsAdmin(req, env, ctx);
  if (!auth.ok) return auth.response;

  const submissions = await auth.sql(
    `SELECT * FROM "JobSubmission" ORDER BY "createdAt" DESC LIMIT 200`
  );
  return jsonResponse({ submissions }, 200, { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" });
}

export async function handleAdminJobsReportsGet(
  url: URL,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const auth = await assertEdgeJobsAdmin(req, env, ctx);
  if (!auth.ok) return auth.response;

  const status = url.searchParams.get("status") || "ALL";
  const whereSql = status !== "ALL" ? `WHERE jr."status" = $1` : "";
  const params = status !== "ALL" ? [status] : [];

  const reports = await auth.sql(
    `SELECT jr.*,
            CASE WHEN j."id" IS NOT NULL THEN
              json_build_object(
                'id', j."id",
                'title', j."title",
                'slug', j."slug",
                'status', j."status",
                'applicationUrl', j."applicationUrl",
                'company', json_build_object('name', c."name", 'logoUrl', ${companyLogoExpression})
              )
            ELSE NULL END AS "job"
     FROM "JobReport" jr
     LEFT JOIN "Job" j ON j."id" = jr."jobId"
     LEFT JOIN "Company" c ON c."id" = j."companyId"
     ${whereSql}
     ORDER BY jr."createdAt" DESC
     LIMIT 200`,
    params
  );

  return jsonResponse({ reports }, 200, { ...PRIVATE_NO_STORE_HEADERS, "X-Veyra-Edge": "1" });
}
