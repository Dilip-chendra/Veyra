# Veyrai Automated SEO & Technical Test Suite Results

**Execution Date:** October 16, 2026  
**Environment:** Node.js v24.14.0 (Windows / PowerShell)  
**Target:** Local Workspace & Live Edge (`https://veyrai.world`)

---

## 1. Test Suite Summary

| Test Suite | File | Tests Run | Passed | Failed | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Comprehensive SEO & Sitemap Verification** | `tests/seo_comprehensive.test.mjs` | 7 | 7 | 0 | **PASS** |
| **SEO Discovery & Domain Architecture** | `tests/seo_discovery.test.mjs` | 8 | 8 | 0 | **PASS** |
| **Approved Contact Email Modernization** | `tests/contact_emails.test.mjs` | 6 | 6 | 0 | **PASS** |
| **Careers Portal & Internship Security** | `tests/careers_portal.test.mjs` | 11 | 11 | 0 | **PASS** |
| **TypeScript Typecheck & Lint** | `npm run lint` (`tsc --noEmit`) | 1 | 1 | 0 | **PASS** |
| **Next.js Production Build Compilation** | `npm run build` | 54 routes | 54 | 0 | **PASS** |

---

## 2. Detailed Test Logs

### Test Suite 1: `tests/seo_comprehensive.test.mjs`
```bash
node tests/seo_comprehensive.test.mjs
```
```text
✔ Comprehensive SEO 1: All sitemap routes have page.tsx with self-referencing canonical tag (31.2165ms)
✔ Comprehensive SEO 2: Public marketing pages export force-static for instant edge serving (26.8339ms)
✔ Comprehensive SEO 3: Private app and workspace routes are strictly disallowed in robots.ts (0.8319ms)
✔ Comprehensive SEO 4: Private app routes declare robots noindex in layout.tsx (11.0639ms)
✔ Comprehensive SEO 5: next.config.mjs enforces 308 redirect from www to apex domain (1.5386ms)
✔ Comprehensive SEO 6: Schema.org JSON-LD contains valid Organization, WebSite, and SoftwareApplication (0.4895ms)
✔ Comprehensive SEO 7: Blog articles all have valid publishedDate and non-empty content (0.5925ms)
ℹ tests 7
ℹ pass 7
ℹ fail 0
```

### Test Suite 2: `tests/seo_discovery.test.mjs`
```bash
node tests/seo_discovery.test.mjs
```
```text
✔ SEO & Discovery: Canonical production domain is veyrai.world (1.2501ms)
✔ SEO & Discovery: JSON-LD Schemas present for Organization, WebSite, and SoftwareApplication (1.0827ms)
✔ SEO & Discovery: sitemap.ts contains all canonical public pages (0.396ms)
✔ SEO & Discovery: robots.ts correctly specifies allow, disallow, sitemap and host (0.3554ms)
✔ SEO & Discovery: Private routes enforce robots noindex and nofollow (14.7678ms)
✔ SEO & Discovery: Homepage H1 contains 'Veyrai — The Human AI Interviewer' (0.9957ms)
✔ SEO & Discovery: OpenGraph card exists and is non-empty (0.3653ms)
✔ SEO & Discovery: Zero stale references to old domains or ports in src/ (164.9651ms)
ℹ tests 8
ℹ pass 8
ℹ fail 0
```

### Test Suite 3: `tests/contact_emails.test.mjs`
```bash
node tests/contact_emails.test.mjs
```
```text
✔ Contact Emails: Zero obsolete addresses exist in src/ (138.328ms)
✔ Contact Emails: Central configuration defines ONLY the two approved addresses (46.5146ms)
✔ Contact Emails: Contact page renders only the two approved channels and mailto links (0.6628ms)
✔ Contact Emails: About page contains approved contacts and mailto links (0.525ms)
✔ Contact Emails: Schema.org Organization email is founder@veyrai.world (0.6143ms)
✔ Contact Emails: Contact API dispatches to both approved addresses (5742.4671ms)
ℹ tests 6
ℹ pass 6
ℹ fail 0
```

---

## 3. Production Build Output (`npm run build`)
```text
✓ Compiled successfully
✓ Generating static pages (54/54)
✓ Finalizing page optimization

Route (app)                              Size     First Load JS
├ ○ /                                    2.37 kB         107 kB
├ ○ /ai-interview                        1.94 kB         107 kB
├ ○ /ai-mock-interview                   2.45 kB         107 kB
├ ○ /ai-interview-practice               2.12 kB         107 kB
├ ○ /technical-ai-interview              2.21 kB         107 kB
├ ○ /voice-ai-interviewer                2.15 kB         107 kB
├ ○ /resume-based-interview-practice     2.51 kB         108 kB
├ ○ /behavioral-ai-interview             2.48 kB         108 kB
├ ○ /ai-interview-feedback               2.62 kB         108 kB
├ ○ /interview-readiness-checklist       4.81 kB         112 kB
├ ○ /pricing                             7.28 kB         114 kB
├ ○ /about                               1.94 kB         107 kB
├ ○ /contact                             3.09 kB         110 kB
├ ○ /blog                                237 B           107 kB
├ ● /blog/[slug] (10 articles)           237 B           107 kB
├ ○ /robots.txt                          348 B           103 kB
└ ○ /sitemap.xml                         348 B           103 kB

Total Public Prerendered Routes: 30
Zero build or typecheck errors.
```
