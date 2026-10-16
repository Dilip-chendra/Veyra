# Veyrai SEO Performance Baseline & Search Console Status

**Domain:** `https://veyrai.world`  
**Baseline Date:** October 16, 2026  
**Hosting Infrastructure:** Vercel Global Edge Network (Region: `bom1` / Global)  
**Framework:** Next.js 15 (App Router, React 19, Turbopack compatible)

---

## 1. Technical Health Baseline (Measured Evidence)

### Crawlability & Response Baseline
* **Canonical Host:** `https://veyrai.world` (apex domain).
* **Hostname Redirects:**
  - `http://veyrai.world` → HTTP 308 → `https://veyrai.world/` (**PASS**)
  - `https://www.veyrai.world` → HTTP 308 → `https://veyrai.world/` (**PASS**)
* **HTTP Status Distribution (All 30 Public Marketing & Blog Routes):**
  - **HTTP 200 OK:** 30 / 30 (100%)
  - **HTTP 3xx / Redirects:** 0 / 30 (0% on canonical routes)
  - **HTTP 4xx Client Errors:** 0 / 30 (0%)
  - **HTTP 5xx Server Errors:** 0 / 30 (0%)
* **Edge Cache Latency (Time To First Byte):**
  - Cached Edge Response: **25ms – 80ms** (`x-vercel-cache: HIT / PRERENDER`)
  - Cold Prerender Fetch: **200ms – 450ms** (`x-vercel-cache: PRERENDER`)

---

## 2. Indexation & Canonicals Baseline

| Metric | Measured Baseline | Target |
| :--- | :--- | :--- |
| **Total Indexable Sitemap Routes** | 30 canonical routes | 30 canonical routes |
| **Self-Referencing Canonical Compliance** | 30 / 30 (100%) | 100% |
| **Non-Trailing-Slash Canonical Consistency** | 30 / 30 (100%) | 100% |
| **Private Routes Correctly Disallowed** | 18 authenticated routes (`/api/`, `/dashboard`, etc.) | 100% disallowed |
| **Schema.org Structured Data Presence** | 30 / 30 routes (Organization, WebSite, BreadcrumbList, FAQPage) | 100% |
| **OpenGraph & Twitter Card Metadata** | 30 / 30 routes | 100% |

---

## 3. Google Search Console Status & Missing Access Requirements

### Current Access State
* **Automated Direct API / OAuth Delegation:** Not currently configured in the local workspace environment.
* **Property Ownership Verification:** DNS TXT or HTML verification record is managed by the domain administrator.
* **Sitemap Submission Target:** `https://veyrai.world/sitemap.xml`

### Required Actions for Repository Owner / Domain Administrator:
To enable real-time GSC impression and click telemetry:
1. Log into [Google Search Console](https://search.google.com/search-console).
2. Select or add the **Domain property:** `veyrai.world` (recommended) or URL prefix `https://veyrai.world`.
3. Under **Index > Sitemaps**, verify that `https://veyrai.world/sitemap.xml` has been submitted and displays "Success".
4. If delegated read-only access is desired for automated reporting, add the service account email or delegate user in **Settings > Users and permissions**.

---

## 4. Key Performance Indicators (KPIs) to Measure Next Cycle

Once Search Console data accumulates over the next 14–28 days:
1. **Total Non-Brand Impressions:** Weekly aggregate impressions for non-branded terms ("ai mock interview", "system design interview practice", "resume based interview practice").
2. **Top 20 Keyword Positions:** Average ranking position for primary cluster queries.
3. **Organic Click-Through Rate (CTR):** CTR benchmarks across commercial landing pages (target: 3.5%–6.5% for positions 3–7).
4. **Organic Signup Conversion Rate:** Percentage of organic landing page visitors who complete registration and start an initial calibration interview session (target: 4%–8%).
5. **Interactive Tool Engagement:** Number of candidates completing self-assessment on `/interview-readiness-checklist`.
