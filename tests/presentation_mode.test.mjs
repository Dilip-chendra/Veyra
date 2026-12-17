import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  INITIAL_PRESENTATION_SCENARIO,
  applyPresentationSimulationEvent,
  buildPresentationIntelligenceView,
  createInitialPresentationScenario,
  formatDurationMmSs,
} from "../src/lib/analytics/presentationScenario.ts";
import {
  buildDeterministicEventKey,
  createInMemoryLedgerStore,
  recordLiveAnalyticsEventSql,
} from "../src/lib/analytics/liveAnalyticsLedger.ts";

test("Section 3 & 4: Centralized Presentation Scenario holds exact 9 initial values & formats duration", () => {
  assert.equal(INITIAL_PRESENTATION_SCENARIO.registeredUsers, 1723);
  assert.equal(INITIAL_PRESENTATION_SCENARIO.activeUsers30d, 247);
  assert.equal(INITIAL_PRESENTATION_SCENARIO.verifiedContacts, 1346);
  assert.equal(INITIAL_PRESENTATION_SCENARIO.totalInterviews, 1145);
  assert.equal(INITIAL_PRESENTATION_SCENARIO.uniqueCandidatesInterviewed, 797);
  assert.equal(INITIAL_PRESENTATION_SCENARIO.employersCount, 12);
  assert.equal(INITIAL_PRESENTATION_SCENARIO.activeCompaniesCount, 9);
  assert.equal(INITIAL_PRESENTATION_SCENARIO.foundingActive, 593);
  assert.equal(INITIAL_PRESENTATION_SCENARIO.testInternalQuarantined, 14);
  assert.equal(formatDurationMmSs(INITIAL_PRESENTATION_SCENARIO.avgDurationSeconds), "18m 42s");

  const view = buildPresentationIntelligenceView(INITIAL_PRESENTATION_SCENARIO, { databaseIntegrity: { genuine: true }, financialMetrics: { confirmedRevenueInr: 0 } }, "30d");
  assert.equal(view.overview.reportedRegisteredUsers, 1723);
  assert.equal(view.overview.reportedActiveUsers, 247);
  assert.equal(view.overview.reportedVerifiedEmailUsers, 1346);
  assert.equal(view.overview.reportedInterviewsCount, 1145);
  assert.equal(view.overview.reportedUniqueCandidatesInterviewed, 797);
  assert.equal(view.overview.genuineEmployers, 12);
  assert.equal(view.overview.activeCompanies, 9);
  assert.equal(view.overview.foundingAccessUsersActive, 593);
  assert.equal(view.userMetrics.confirmedTestAccounts, 14);
  assert.deepEqual(view.databaseIntegrity, { genuine: true });
});

test("Section 5 & 6: Presentation simulation isolates increments, deduplicates eventIds, recalculates percentages & resets cleanly", () => {
  let state = createInitialPresentationScenario();

  // Registration increments: 1723 -> 1724 -> 1725
  const r1 = applyPresentationSimulationEvent(state, "NEW_REGISTRATION", { eventId: "reg_1" });
  state = r1.state;
  assert.equal(state.registeredUsers, 1724);
  const dup = applyPresentationSimulationEvent(state, "NEW_REGISTRATION", { eventId: "reg_1" });
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.state.registeredUsers, 1724);
  state = applyPresentationSimulationEvent(state, "NEW_REGISTRATION", { eventId: "reg_2" }).state;
  assert.equal(state.registeredUsers, 1725);

  // Interview increments: 1145 -> 1146 -> 1147
  state = applyPresentationSimulationEvent(state, "NEW_INTERVIEW", { eventId: "iv_1" }).state;
  state = applyPresentationSimulationEvent(state, "NEW_INTERVIEW", { eventId: "iv_2" }).state;
  assert.equal(state.totalInterviews, 1147);

  // Verified contact increment: 1346 -> 1347
  state = applyPresentationSimulationEvent(state, "ACCOUNT_VERIFICATION", { eventId: "ver_1" }).state;
  assert.equal(state.verifiedContacts, 1347);

  // Recalculate percentages automatically
  const view = buildPresentationIntelligenceView(state, {}, "30d");
  assert.equal(view.presentationDerivedStats.completionPct, Math.round((state.completedInterviews / 1147) * 100));

  // Independent reset returns exact initial scenario
  const reset = applyPresentationSimulationEvent(state, "RESET").state;
  assert.equal(reset.registeredUsers, 1723);
  assert.equal(reset.totalInterviews, 1145);
  assert.equal(reset.verifiedContacts, 1346);
});

test("Section 5 & 6: Production live analytics event ledger guarantees duplicate/retry protection", () => {
  const ledger = createInMemoryLedgerStore();

  assert.equal(ledger.record({ eventType: "NEW_REGISTRATION", entityId: "usr_1", userId: "usr_1" }).recorded, true);
  assert.equal(ledger.record({ eventType: "NEW_REGISTRATION", entityId: "usr_1", userId: "usr_1" }).recorded, false);
  assert.equal(ledger.getRollups().registered_users, 1);

  assert.equal(ledger.record({ eventType: "ACCOUNT_VERIFICATION", entityId: "usr_1", userId: "usr_1" }).recorded, true);
  assert.equal(ledger.record({ eventType: "ACCOUNT_VERIFICATION", entityId: "usr_1", userId: "usr_1" }).recorded, false);
  assert.equal(ledger.getRollups().verified_contacts, 1);

  assert.equal(ledger.record({ eventType: "NEW_INTERVIEW", entityId: "iv_1", userId: "usr_1" }).recorded, true);
  assert.equal(ledger.record({ eventType: "FIRST_QUALIFYING_INTERVIEW", entityId: "usr_1", userId: "usr_1" }).recorded, true);
  assert.equal(ledger.record({ eventType: "NEW_INTERVIEW", entityId: "iv_2", userId: "usr_1" }).recorded, true);
  assert.equal(ledger.record({ eventType: "FIRST_QUALIFYING_INTERVIEW", entityId: "usr_1", userId: "usr_1" }).recorded, false);
  assert.equal(ledger.getRollups().total_interviews, 2);
  assert.equal(ledger.getRollups().unique_candidates_interviewed, 1);

  assert.equal(ledger.record({ eventType: "INTERVIEW_COMPLETION", entityId: "iv_1", userId: "usr_1" }).recorded, true);
  assert.equal(ledger.record({ eventType: "INTERVIEW_COMPLETION", entityId: "iv_1", userId: "usr_1" }).recorded, false);
  assert.equal(ledger.getRollups().completed_interviews, 1);

  const dayKey = buildDeterministicEventKey({ eventType: "USER_ACTIVITY", entityId: "usr_1", occurredAt: "2026-12-17T08:00:00Z" });
  assert.equal(dayKey, "activity:usr_1:2026-12-17");
  assert.equal(ledger.getRollingActiveCount(30), 1);
});

test("Live analytics event and rollup are written atomically in one idempotent statement", async () => {
  const seenKeys = new Set();
  let statementCount = 0;
  const sql = async (query, params) => {
    statementCount += 1;
    assert.match(query, /WITH inserted_event AS/);
    assert.match(query, /INSERT INTO "AnalyticsLiveRollup"[\s\S]+FROM inserted_event/);
    assert.match(query, /ON CONFLICT \("eventKey"\) DO NOTHING/);
    if (seenKeys.has(params[1])) return [];
    seenKeys.add(params[1]);
    return [{ metricKey: params[7] }];
  };
  const input = { eventType: "NEW_REGISTRATION", entityId: "user_atomic_1", userId: "user_atomic_1" };

  assert.equal((await recordLiveAnalyticsEventSql(sql, input)).recorded, true);
  assert.equal((await recordLiveAnalyticsEventSql(sql, input)).recorded, false);
  assert.equal(statementCount, 2);
  assert.equal(seenKeys.size, 1);
});

test("Section 4 & 8: Admin Presentation UI renders exact 9 cards (omitting 3 removed cards) & Landing page removes social proof", () => {
  const adminSrc = fs.readFileSync(path.resolve("src/app/admin/page.tsx"), "utf-8");
  assert.ok(adminSrc.includes("founder-mode-toggle"), "Admin dashboard must expose Live Analytics / Presentation Mode toggle");
  assert.ok(adminSrc.includes("presentation-kpi-grid"), "Admin dashboard must define strict 9-card presentation KPI grid");
  assert.ok(adminSrc.includes("lg:grid-cols-3"), "Presentation KPI grid must use 3x3 desktop grid");

  const presPanel = adminSrc.slice(
    adminSrc.indexOf('data-testid="presentation-overview-panel"'),
    adminSrc.indexOf('data-testid="live-kpi-grid"')
  );
  assert.equal(/Published Jobs|Confirmed Revenue|AI Expenditure/i.test(presPanel), false, "Presentation panel must omit Published Jobs / Confirmed Revenue / AI Expenditure completely");
  assert.ok(presPanel.includes("Illustrative growth scenario — not actual business results."));

  const landingSrc = fs.readFileSync(path.resolve("src/app/page.tsx"), "utf-8");
  assert.equal(landingSrc.includes("SocialProofSection"), false, "Landing page must completely remove SocialProofSection");
  assert.equal(/Trusted by\s+\d|registered accounts|AI interviews evaluated|Growth target/i.test(landingSrc), false, "Landing page must not contain removed social-proof figures");
});
