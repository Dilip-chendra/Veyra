# Veyrai database recovery and staging verification

## Project registry and current responsibilities

All five projects were verified under organization `org-broad-dream-83217245`, Free plan, AWS US East 2, on their respective `production` branches.

| Project | ID | Current responsibility |
| --- | --- | --- |
| Veyra AI | misty-glade-00843390 | Authoritative production database |
| Veyrai-Core-Secondary | green-firefly-25912106 | Empty disaster-recovery destination |
| Veyrai-Assessments | noisy-lab-09330277 | Empty future assessment destination |
| Veyrai-Analytics | long-dust-58480995 | Empty future analytics destination |
| Veyrai-Staging | proud-glitter-19363674 | Synthetic staging |

The legacy staging project `steep-shape-54270532` returned project not found for both available authorized Neon profiles. The Founder approved preserving the legacy staging Worker binding and creating a separate synthetic staging environment. Its former demo records cannot be verified or copied with current access.

The new staging Core database received a schema-only copy derived from the live PostgreSQL catalog. It contains 123 tables, all existing foreign keys, primary and unique constraints, and secondary indexes. Assessment and Analytics staging databases contain 37 and 6 schema-only tables respectively. Domain schemas retain internal foreign keys. Cross-domain relationships still require an explicit integrity and lifecycle migration before a production split.

The separate Worker is deployed at https://veyra-staging-isolated.soultech351.workers.dev with verified version `c92b39f7-0212-4329-bff3-431b368a7d7f`. Its database secrets point exclusively to the dedicated staging project. Live checks returned 200 for the landing page, synthetic jobs list, job detail, logo and synthetic candidate session. Founder-only infrastructure and presentation endpoints returned 401 without a session and 403 for the candidate. The health endpoint reported a connected database and degraded overall status because live AI provider credentials are absent. The original staging Worker still returned 200 and reported a connected database.

## Recovery evidence

The encrypted archive dated 2026-12-20T13:00:02.018Z was independently decrypted. Its SHA-256, table count and every manifest row count matched. An isolated loopback PostgreSQL restore recreated 123 tables and 27,776 records, successfully added constraints and indexes, and matched every restored table count. The temporary database server was stopped and its data directory removed.

The production count comparison observed two additional SiteAnalyticsDaily records and one additional AnalyticsMetricEvent record after the archive. Production is authoritative and must remain so until reconciliation evidence exists. The read-only production query succeeded. A temporary table with ON COMMIT DROP accepted a controlled write and returned the inserted value. The temporary table did not persist.

## Transfer findings

The Neon project API reported 5,398,919,532 bytes in the monthly consumption period. A database-side aggregate across 69 published job rows reported 1,612,119 bytes of original company-logo values versus 2,374 bytes of URL references. This compares the logo fields only. Actual transfer reduction depends on traffic and cache hit rate and must be measured after a verified release. Separate bounded public-logo requests permit reuse by browser and CDN caches.

## Release gate

`ENABLE_DATABASE_DOMAIN_SPLIT` defaults to false. Explicitly configured domains are validated against the expected project endpoint and database. Core Secondary queries use PostgreSQL read-only transactions.

Twenty live foreign keys cross the proposed domain ownership boundaries. The interview, Resume Intelligence and DELTA Edge modules still contain Core SQL call sites. Before enabling production split, move or reconcile each affected transaction, implement authorization and lifecycle consistency for cross-domain references, verify the Node repository fallback, and perform synthetic staging fault and concurrency tests. Production destination databases currently contain no application tables. Keep production on its existing database until these conditions and the data migration gates pass.

## Verification results

- TypeScript and OpenNext Cloudflare build passed. The build used dedicated staging credentials, with curated sitemap fallbacks because direct TCP DNS on the workstation could not reach the new Neon endpoint during static generation.
- The targeted regression batch passed 50 tests. The broader synthetic staging batch passed 65 tests after applying the existing DNS preload for Prisma's Neon fetch adapter. The two batches overlap.
- The staging SQL transaction rollback, independent domain connectivity, exactly-once analytics event and missing analytics configuration checks passed.
- Both landing sections were checked at 320, 375, 768, 1024, 1440 and 1920 pixels without horizontal overflow or console errors. At 1440 pixels the hero section decreased from 244 to 185 words and platform section from 176 to 126 words.
- No production database migration, secondary promotion or production Worker deployment was performed. A temporary rate-limit test bucket was created by the first infrastructure regression batch and its cleanup completed; a subsequent query found zero matching buckets. Subsequent database-backed tests used dedicated staging.
