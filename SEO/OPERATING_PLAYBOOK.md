# Veyrai Ongoing SEO & Growth Operating Playbook

**Mission:** Maintain and expand Veyrai's organic search dominance through a disciplined, evidence-based operating loop that connects technical excellence, high-value editorial content, and user conversion.

---

## 1. The 4-Tier Operating Cadence

```
┌────────────────────────────────────────────────────────┐
│                        DAILY                           │
│  • Check uptime & edge response times                  │
│  • Verify zero crawl regressions or console errors     │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│                        WEEKLY                          │
│  • Review Search Console query impressions & clicks    │
│  • Publish or enhance 1 high-intent piece / asset      │
│  • Execute 15 qualified outreach messages              │
│  • Run regression test suites (`seo_comprehensive`)    │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│                       MONTHLY                          │
│  • Aggregate non-brand organic clicks & signups        │
│  • Audit conversion funnels (/signup from SEO landing) │
│  • Reassess content calendar against emerging queries   │
│  • Verify canonical compliance & link profile health   │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│                      QUARTERLY                         │
│  • Competitor gap analysis (Pramp, Exponent, FinalRound)│
│  • Consolidate underperforming or cannibalized pages   │
│  • Refresh benchmarks, pricing, and framework guides   │
└────────────────────────────────────────────────────────┘
```

---

## 2. Pre-Publication SEO Checklist (Mandatory for Every New Page/Article)

Before any new URL or blog post is merged and deployed:

1. **Self-Referencing Canonical:**
   - Must include `alternates: { canonical: "https://veyrai.world/[path]" }`.
   - Never use relative canonicals, trailing slashes, or uppercase letters.
2. **Title Tag Structure:**
   - Single, unique `<title>` tag under 60 characters.
   - Do NOT manually append `| Veyrai` in page metadata (the root template in `layout.tsx` handles this automatically).
3. **Meta Description:**
   - Actionable, compelling summary between 140–160 characters stating exactly what the candidate learns or does.
4. **Heading Hierarchy:**
   - Exactly one `<h1>` containing primary search intent terms.
   - Logical descending `<h2>` and `<h3>` tags without skipping levels.
5. **Static Generation:**
   - Must include `export const dynamic = "force-static"` for instant edge caching.
6. **Structured Data:**
   - Must include `BreadcrumbList` schema and, where applicable, `FAQPage` or `BlogPosting` schemas.
7. **Internal Linking:**
   - Must include at least 2 contextual links pointing up to core pillars (`/ai-mock-interview` or `/technical-ai-interview`).
   - Must be added to `src/app/sitemap.ts`, `src/app/robots.ts`, and `src/components/layout/Footer.tsx`.
8. **Automated Verification:**
   - Run `node tests/seo_comprehensive.test.mjs` and `npm run lint`.

---

## 3. Repeatable Audit Command

Run the built-in diagnostic auditor at any time:

```bash
# Execute full live production crawl and metadata verification
node scripts/seo_audit_live.mjs
```

This script probes all 30 public canonical routes, checks HTTP status codes, measures response latency, validates self-referencing canonical URLs, and confirms that robots.txt and sitemap.xml remain valid.
