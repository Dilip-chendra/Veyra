import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ALL_COMMERCIAL_PIPELINE_STAGES,
  COMMERCIAL_STAGE_LABELS,
  CORE_COMMERCIAL_STAGES,
  computePipelineSummary,
  parseLeadPrivateMetadata,
  serializeLeadPrivateMetadata,
} from "../src/lib/services/crmPipelineMeta.ts";

const ROOT = process.cwd();

test("Phase 5.4 /turn latency guard enforces bounded total LLM budget and fail-fast fastTurn", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeInterviews.ts"), "utf8");
  assert.match(src, /maxTotalBudgetMs\?: number/);
  assert.match(src, /fastTurn\?: boolean/);
  assert.match(src, /maxTotalBudgetMs:\s*4800/);
  assert.match(src, /fastTurn:\s*true/);
  assert.match(src, /if\s*\(openRouterKey\s*&&\s*!fastTurn\)/);
});

test("Phase 5.4 LiveRoom cleanly aborts in-flight turns and releases audio on End Interview", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/components/interview/LiveRoom.tsx"), "utf8");
  assert.match(src, /isSessionTerminated\s*\|\|\s*isEnding/);
  assert.match(src, /speechSynthesis\.cancel/);
  assert.match(src, /handleConfirmEnd[\s\S]*currentAbortControllerRef\.current\.abort\(\)/);
});

test("Phase 5.4 CRM supports all 14 Section 18 stages and preserves legacy aliases", () => {
  assert.equal(CORE_COMMERCIAL_STAGES.length, 14);
  const expectedLabels = [
    "New Lead",
    "Qualified",
    "Contacted",
    "Responded",
    "Discovery Scheduled",
    "Demo Scheduled",
    "Demo Completed",
    "Pilot Proposed",
    "Pilot Approved",
    "Pilot Active",
    "Pilot Completed",
    "Negotiation",
    "Customer Won",
    "Customer Lost",
  ];
  const actualLabels = CORE_COMMERCIAL_STAGES.map((s) => COMMERCIAL_STAGE_LABELS[s]);
  assert.deepEqual(actualLabels, expectedLabels);
  assert.ok(ALL_COMMERCIAL_PIPELINE_STAGES.includes("CUSTOMER_CONVERTED"));
  assert.ok(ALL_COMMERCIAL_PIPELINE_STAGES.includes("CLOSED"));
});

test("Phase 5.4 CRM metadata envelope preserves legacy plain text notes and computes operational views", () => {
  const legacyParsed = parseLeadPrivateMetadata("Spoke with placement officer on Monday.");
  assert.equal(legacyParsed.notes, "Spoke with placement officer on Monday.");
  assert.equal(legacyParsed.industry, null);

  const encoded = serializeLeadPrivateMetadata({
    notes: "Ready for 50-seat pilot",
    industry: "Engineering University",
    businessRequirements: "Voice + Coding for final year B.Tech",
    assignedOwner: "Founder",
    pilotStatus: "SCOPING",
    lastInteractionAt: "2026-12-16T10:00:00Z",
    outcomeReason: null,
  });
  const roundTrip = parseLeadPrivateMetadata(encoded);
  assert.equal(roundTrip.notes, "Ready for 50-seat pilot");
  assert.equal(roundTrip.industry, "Engineering University");
  assert.equal(roundTrip.businessRequirements, "Voice + Coding for final year B.Tech");
  assert.equal(roundTrip.assignedOwner, "Founder");

  const summary = computePipelineSummary(
    [
      {
        id: "l1",
        stage: "PILOT_ACTIVE",
        followUpDate: "2026-12-10T00:00:00Z",
        privateNotes: encoded,
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-15T00:00:00Z",
      },
      {
        id: "l2",
        stage: "CUSTOMER_WON",
        followUpDate: "2026-12-10T00:00:00Z",
        privateNotes: "Signed annual plan",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-15T00:00:00Z",
      },
      {
        id: "l3",
        stage: "DEMO_SCHEDULED",
        followUpDate: "2026-12-25T00:00:00Z",
        privateNotes: null,
        createdAt: "2026-12-15T00:00:00Z",
        updatedAt: "2026-12-15T00:00:00Z",
      },
    ],
    new Date("2026-12-16T12:00:00Z").getTime()
  );

  assert.equal(summary.summaryViews.totalLeads, 3);
  assert.equal(summary.summaryViews.overdueFollowUps, 1);
  assert.equal(summary.summaryViews.activePilots, 1);
  assert.equal(summary.summaryViews.scheduledDemos, 1);
  assert.equal(summary.summaryViews.needsAttention, 1);
});

test("Phase 5.4 CRM UI and routes wire crmPipelineMeta consistently", () => {
  for (const rel of [
    "src/app/api/admin/pipeline/route.ts",
    "src/cloudflare/edgeTenant.ts",
    "src/components/admin/FounderCommercialPipelineSection.tsx",
  ]) {
    const content = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(content.includes("crmPipelineMeta"), `${rel} must import crmPipelineMeta`);
  }
});
