# Veyrai production domain projections

Core remains the only authoritative writer for users, organizations, interviews, scorecards, entitlements, billing, and their 117 foreign keys. The 20 previously identified cross-domain links remain enforced by PostgreSQL.

## Independent workloads

- Analytics project `long-dust-58480995`: complete snapshot of aggregate registration, interview and completion counts (excluding the existing example.test test namespace) and bounded 31-day daily metric-type totals.
- Assessments project `noisy-lab-09330277`: per-organization aggregate interview, completion and scorecard counts. No candidate IDs, transcript, résumé, raw scorecard, or question/evidence content is exported. Founder authorization is required to read reporting summaries. Tenant-level data is not exposed by the dashboard endpoint.
- Core Secondary project `green-firefly-25912106`: encrypted, verified point-in-time recovery of 123 tables and 27,781 records, with a database read-only default. No Worker write binding points to it. Promotion requires an explicit Founder decision, a primary write fence, a refreshed verified snapshot and reconciliation.
- Staging project `proud-glitter-19363674`: dedicated synthetic Core, Analytics and Assessments endpoints; no production database fallback.

The application reads authoritative business records through its existing Core routing. Cron refreshes independently every six hours, using one consistent source statement and a newer-source-time UPSERT. The same snapshot can be retried once without duplicate updates. The following scheduled refresh replaces the complete aggregate state and reconciles interrupted delivery and deleted tenant groups. An unavailable projection leaves Core requests unaffected.

## Observability and recovery

The Founder Infrastructure tab reads projected summaries and provider usage observations on demand. Retained daily observations compare transfer counters within the same provider consumption period. These measurements do not establish causality or represent job-logo savings.

The local Windows task `Veyrai-Neon-Infrastructure-Maintenance` runs daily at 03:20 when the authorized workstation user is signed in. It records provider metrics for all five projects with the authorized Neon CLI profile, rechecks the encrypted recovery snapshot against the read-only secondary using per-table digests, and makes an encrypted exact JSON-text backup only if the last archive is at least 72 hours old and the current Core transfer counter is below 90% of its configured 5 GiB allowance. It avoids uncontrolled exports when Core is near or over the allowance. The task will catch up when the workstation becomes available; offline days can make observations stale. It never promotes or rewrites Core Secondary.

Manual maintenance: `node --env-file=.env.local scripts/neon-infrastructure-maintenance.mjs --backup`. The script checks endpoint identity and never prints database credentials or private records. Its output reports quota deferral explicitly.

## Activation and rollback

Configure dedicated projection credentials with SELECT/INSERT/UPDATE on `VeyraiDomainProjection`, SELECT on observation tables, and no DELETE or access to authoritative records. Apply `scripts/migrations/domain-projection.sql` to dedicated targets only. Verifiable production configuration uses `ENABLE_ANALYTICS_PROJECTION` and `ENABLE_ASSESSMENT_PROJECTION`. Turn these off to pause independently; the existing authoritative application remains operational. The Cron does not perform schema migrations, billing, or live AI calls.

Live metered Cartesia tests require staging-scoped credentials and an approved credit budget. The user authorized continued database and unmetered verification while arranging those credentials.

## Verification checkpoint

- Stage: restricted projection database roles verified, duplicate and stale snapshots rejected, deleted synthetic tenant removed by replacement, missing target degraded safely.
- Deployed isolated staging Worker version `e2f286f5-7e32-4b94-b035-9cf847b2bd45`: unauthenticated infrastructure 401, synthetic candidate 403, synthetic Founder 200, both projection refreshes updated successfully. Public landing, jobs and session checks returned 200. Overall health reported 503 with database connected because live AI credentials are absent.
- Production destination schemas and restricted roles verified. Both newly captured Core aggregate payloads and timestamps matched the production projection tables exactly. No legacy tables were removed or moved.
- 117 regression tests passed on the dedicated synthetic staging database. A final 11-test projection/security batch also passed (overlapping coverage).
- Actual Neon transfer observation: Core reported 5,452,405,508 bytes in the monthly period ending 2027-01-01. The backup maintenance correctly deferred full exports at this level. The previously verified 27,781-row recovery snapshot remains current within the configured seven-day archive freshness window. The registered daily task was manually started and completed with result 0.
