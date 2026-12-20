import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildAssessmentReportBranding,
  buildAssessmentReportViewModel,
  buildPublicReportReference,
} from "../src/lib/reports/assessmentReportViewModel.ts";
import { generateQrMatrix } from "../src/lib/reports/qrMatrix.ts";
import {
  buildPdfReportFilename,
  generateVeyraiAssessmentPdfDocument,
} from "../src/lib/reports/pdfReportExporter.ts";
import { handleEdgeApi } from "../src/cloudflare/edgeApiRouter.ts";

const ROOT = process.cwd();
const FAKE_ENV = {
  AUTH_SECRET: "unit-test-secret-0123456789abcdef",
  NEXT_PUBLIC_APP_URL: "https://veyrai.world",
  APP_URL: "https://veyrai.world",
};
const NOOP_CTX = { waitUntil() {} };

function makeCompletedFixture() {
  return {
    interview: {
      id: "int_private_cuid_12345",
      role: "Senior Backend & Distributed Systems Engineer",
      interviewType: "SYSTEM_DESIGN",
      durationMinutes: 45,
      status: "COMPLETED",
      completedAt: "2026-12-20T09:00:00.000Z",
    },
    candidateSummary: {
      name: "Ananya Sharma",
      maskedEmail: "a••••@example.test",
    },
    report: {
      id: "rpt_private_cuid_67890",
      overallScore: 86,
      confidenceScore: 0.91,
      overallSummary:
        "Demonstrated strong architectural judgment across idempotent payment queues, outbox consistency, and p99 latency budgets.",
      strengths: [
        "Designed idempotent outbox consumer with bounded retry backoff.",
        "Explicitly analyzed partition hot-spotting and consistent hashing.",
      ],
      gaps: JSON.stringify([
        {
          area: "Cross-Region Failover RPO",
          reason: "Did not specify synchronous vs asynchronous replication lag bounds under regional split.",
          impact: "Clarifying RPO targets prevents unintended duplicate ledger writes during failover.",
        },
      ]),
      technicalEvidence: JSON.stringify([
        {
          competency: "Distributed Systems",
          quote: "We pair a transactional outbox table with monotonic idempotency keys per tenant.",
          context: "Core architecture walkthrough",
        },
      ]),
      questionBreakdown: JSON.stringify([
        {
          stage: "System Design",
          question: "Design a multi-region idempotent ledger ingestion pipeline.",
          answerSummary: "Proposed transactional outbox + Redis idempotency guard + DLQ replay worker.",
          verbatimQuote: "Idempotency must live next to the ACID commit before Kafka emission.",
          demonstratedCompetency: "Distributed Consistency",
        },
      ]),
      recommendations: JSON.stringify([
        {
          title: "Practice Active-Active Failover Drills",
          description: "Quantify RPO/RTO trade-offs for financial ledgers during DNS or region isolation.",
        },
      ]),
      competenciesDetailed: [
        {
          id: "comp_dist",
          name: "Distributed Systems Architecture",
          status: "ASSESSED",
          scoreOutOf100: 88,
          rating: 4.4,
          confidence: "HIGH",
          reasoning: "Strong grasp of transactional outbox, idempotency, and partitioning.",
          evidence: [{ quote: "Transactional outbox commits alongside state mutation." }],
          supportingQuestions: ["Ledger ingestion pipeline"],
        },
        {
          id: "comp_api",
          name: "API Resilience & Backpressure",
          status: "ASSESSED",
          scoreOutOf100: 84,
          rating: 4.2,
          confidence: "HIGH",
          reasoning: "Clear rate-limiting and token-bucket degradation design.",
          evidence: [{ quote: "Load-shed non-critical fanout before exhausting DB pools." }],
          supportingQuestions: ["Backpressure control"],
        },
      ],
      assessmentCoverage: 92,
      scoreConfidence: "HIGH",
      rubricVersion: "4.0-evidence-grounded",
      evaluationProvider: "Veyrai Evidence Evaluator",
      evaluationModel: "deterministic-rubric-v4",
      evidenceSufficiency: {
        gateStatus: "SUFFICIENT_EVIDENCE",
        overallResult: "PASS",
        metrics: { questionsPresented: 5, questionsAnswered: 5, codingSubmissionsReceived: 1 },
      },
    },
    deltaLinkedSkills: [
      {
        skillSlug: "distributed-systems",
        displayName: "Distributed Systems",
        relationState: "EVIDENCE_ACCEPTED",
        observedLevel: "ADVANCED",
        independentScore: 88,
      },
    ],
  };
}

function makeIncompleteFixture() {
  return {
    interview: {
      id: "int_incomplete_999",
      role: "Full-Stack Software Engineer",
      interviewType: "MIXED",
      durationMinutes: 30,
      status: "COMPLETED",
      completedAt: "2026-12-20T09:30:00.000Z",
    },
    candidateSummary: {
      name: "Rohan Verma",
      maskedEmail: "r••••@example.test",
    },
    report: {
      id: "rpt_incomplete_999",
      overallScore: null,
      assessmentStatus: "INSUFFICIENT_EVIDENCE",
      overallSummary: "",
      gaps: "[]",
      recommendations: "[]",
      questionBreakdown: "[]",
      technicalEvidence: "[]",
      evidenceSufficiency: {
        gateStatus: "INSUFFICIENT_EVIDENCE",
        overallResult: "INSUFFICIENT_EVIDENCE",
        metrics: { questionsPresented: 4, questionsAnswered: 1, codingSubmissionsReceived: 0 },
      },
    },
    deltaLinkedSkills: [
      {
        skillSlug: "react",
        displayName: "React",
        relationState: "EVIDENCE_ACCEPTED",
        observedLevel: "EXPERT",
        independentScore: 95,
      },
    ],
  };
}

test("1. All six AssessmentReportViewModel quality states obey Evidence Sufficiency Gate & never fabricate scores", () => {
  const completed = buildAssessmentReportViewModel(makeCompletedFixture());
  assert.equal(completed.qualityState, "COMPLETED");
  assert.equal(completed.hasVerifiedScore, true);
  assert.equal(completed.overallScore, 86);
  assert.equal(completed.overallScoreDisplay, "86/100");
  assert.equal(completed.evidenceCoveragePct, 92);
  assert.equal(completed.deltaIntegration.relationState, "EVIDENCE_ACCEPTED");
  assert.ok(completed.publicReportRef.startsWith("VYR-RPT-"));

  // LIMITED_EVIDENCE
  const limitedFix = makeCompletedFixture();
  limitedFix.report.evidenceSufficiency = { gateStatus: "LIMITED_EVIDENCE", overallResult: "LIMITED_EVIDENCE" };
  const limited = buildAssessmentReportViewModel(limitedFix);
  assert.equal(limited.qualityState, "LIMITED_EVIDENCE");
  assert.equal(limited.hasVerifiedScore, true);
  assert.equal(limited.authenticityLabel, "Report Verified · Limited Scope");

  // INSUFFICIENT_EVIDENCE: must NOT invent 0/100 or allow DELTA verified linkage
  const incomplete = buildAssessmentReportViewModel(makeIncompleteFixture());
  assert.equal(incomplete.qualityState, "INSUFFICIENT_EVIDENCE");
  assert.equal(incomplete.hasVerifiedScore, false);
  assert.equal(incomplete.overallScore, null);
  assert.equal(incomplete.overallScoreDisplay, "Score Not Available");
  assert.equal(incomplete.deltaIntegration.relationState, "NOT_LINKED_INCOMPLETE");
  assert.ok(incomplete.missingEvidenceGuidance.length >= 1);

  // ASSESSMENT_PROCESSING
  const procFix = makeIncompleteFixture();
  procFix.report = null;
  const processing = buildAssessmentReportViewModel(procFix);
  assert.equal(processing.qualityState, "ASSESSMENT_PROCESSING");
  assert.equal(processing.hasVerifiedScore, false);
  assert.equal(processing.overallScoreDisplay, "Score Not Available");

  // EVALUATION_UNAVAILABLE (ASSESSMENT_PENDING_REVIEW fallback without numeric score)
  const unavailFix = makeIncompleteFixture();
  unavailFix.report.assessmentStatus = "ASSESSMENT_PENDING_REVIEW";
  unavailFix.report.fallbackActivated = true;
  const unavailable = buildAssessmentReportViewModel(unavailFix);
  assert.equal(unavailable.qualityState, "EVALUATION_UNAVAILABLE");
  assert.equal(unavailable.hasVerifiedScore, false);

  // HUMAN_REVIEW_REQUIRED (flagged integrity session)
  const flaggedFix = makeCompletedFixture();
  flaggedFix.report.integrityAudit = { overallFlag: "FLAGGED", riskTier: "HIGH", tabSwitches: 7 };
  const flagged = buildAssessmentReportViewModel(flaggedFix);
  assert.equal(flagged.qualityState, "HUMAN_REVIEW_REQUIRED");
  assert.equal(flagged.integrityAndLimitations.humanReviewRequired, true);
  assert.equal(flagged.deltaIntegration.relationState, "HUMAN_REVIEW_REQUIRED");
});

test("2. Institutional and white-label branding obeys CUSTOM_BRANDING & partnerTier entitlement gating", () => {
  const noBrandOrg = buildAssessmentReportBranding({
    displayName: "Acme Academy",
    enabledFeaturesJson: JSON.stringify(["SCORE_REPORTS"]),
    partnerTier: "STANDARD",
    commercialModel: "MODEL_C_SEAT_SUBSCRIPTION",
  });
  assert.equal(noBrandOrg.mode, "VEYRAI");
  assert.equal(noBrandOrg.issuerName, "Veyrai");

  const instOrg = buildAssessmentReportBranding({
    displayName: "Apex Engineering College",
    enabledFeaturesJson: JSON.stringify(["CUSTOM_BRANDING", "SCORE_REPORTS"]),
    partnerTier: "STANDARD",
    commercialModel: "MODEL_B_ANNUAL_LICENSE",
  });
  assert.equal(instOrg.mode, "INSTITUTION_POWERED_BY_VEYRAI");
  assert.equal(instOrg.issuerName, "Apex Engineering College");
  assert.equal(instOrg.poweredByText, "Powered by Veyrai");

  const whiteLabelOrg = buildAssessmentReportBranding({
    displayName: "TalentOS Partner Cloud",
    enabledFeaturesJson: JSON.stringify(["CUSTOM_BRANDING"]),
    partnerTier: "RESELLER_OEM",
    commercialModel: "MODEL_E_DEDICATED_WHITE_LABEL",
  });
  assert.equal(whiteLabelOrg.mode, "WHITE_LABEL");
  assert.equal(whiteLabelOrg.issuerName, "TalentOS Partner Cloud");
});

test("3. ISO/IEC 18004 QR Code matrix generator produces deterministic finder patterns for verification URLs", () => {
  const url = "https://veyrai.world/verify/report/vrpt_0123456789abcdef0123456789abcdef";
  const m1 = generateQrMatrix(url);
  const m2 = generateQrMatrix(url);
  assert.deepEqual(m1, m2);
  assert.ok(m1.length >= 25 && m1.length === m1[0].length, `Expected square QR matrix, got ${m1.length}`);
  // Top-left 7x7 finder outer ring spot check
  for (let i = 0; i < 7; i++) {
    assert.equal(m1[0][i], true);
    assert.equal(m1[6][i], true);
    assert.equal(m1[i][0], true);
    assert.equal(m1[i][6], true);
  }
  assert.equal(m1[3][3], true);
});

test("4. Real jsPDF binary generation renders 1-page incomplete report and structured multi-page complete report cleanly", async () => {
  const completeVm = buildAssessmentReportViewModel({
    ...makeCompletedFixture(),
    publicMode: true,
  });
  assert.equal(completeVm.internalSessionId, null, "publicMode must hide raw DB session IDs");
  assert.equal(buildPdfReportFilename(completeVm), "Veyrai_Skill_Report_Senior_Backend_Distributed_Systems_Engineer.pdf");

  const compPdf = await generateVeyraiAssessmentPdfDocument(completeVm, {
    showCandidateName: true,
    verificationUrl: "https://veyrai.world/verify/report/vrpt_test1234567890abcdef",
  });
  assert.ok(compPdf.pageCount >= 1);
  const compBytes = new Uint8Array(compPdf.doc.output("arraybuffer"));
  const headerStr = Buffer.from(compBytes.slice(0, 8)).toString("ascii");
  assert.ok(headerStr.startsWith("%PDF-"), `Expected valid PDF header, got ${headerStr}`);
  assert.ok(compBytes.length > 5000);

  // Incomplete report must stay strictly 1 clean Executive Page (no blank Page 2 spillover)
  const incVm = buildAssessmentReportViewModel(makeIncompleteFixture());
  const incPdf = await generateVeyraiAssessmentPdfDocument(incVm, { showCandidateName: true });
  assert.equal(incPdf.pageCount, 1, "Short/incomplete assessment PDF must not create empty spillover page 2");
  const incBytes = new Uint8Array(incPdf.doc.output("arraybuffer"));
  assert.ok(Buffer.from(incBytes.slice(0, 8)).toString("ascii").startsWith("%PDF-"));
});

test("5. Public share endpoint enforces vrpt_ format, fail-closed auth on share mutations, and noindex headers", async () => {
  // Invalid token returns 404 with X-Robots-Tag noindex
  const badRes = await handleEdgeApi(
    new Request("https://veyrai.world/api/reports/shared/invalid_tok"),
    FAKE_ENV,
    NOOP_CTX
  );
  assert.equal(badRes.status, 404);
  assert.ok((badRes.headers.get("x-robots-tag") || "").includes("noindex"));
  const badJson = await badRes.json();
  assert.equal(badJson.valid, false);
  assert.equal(badJson.status, "NOT_FOUND");

  // Unauthenticated GET/POST/DELETE on /api/interviews/:id/share must return 401
  for (const method of ["GET", "POST"]) {
    const res = await handleEdgeApi(
      new Request("https://veyrai.world/api/interviews/int_test_1/share", { method }),
      FAKE_ENV,
      NOOP_CTX
    );
    assert.equal(res.status, 401, `${method} /share without session must return 401`);
  }
  const delRes = await handleEdgeApi(
    new Request("https://veyrai.world/api/interviews/int_test_1/share/vrptg_1", { method: "DELETE" }),
    FAKE_ENV,
    NOOP_CTX
  );
  assert.equal(delRes.status, 401);

  // Verify reporting & sharing components explicitly enforce REVOKED / EXPIRED states & single source of truth
  const shareSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeReportSharing.ts"), "utf8");
  assert.ok(shareSrc.includes("GRANT_REVOKED") && shareSrc.includes("GRANT_EXPIRED"));
  assert.ok(shareSrc.includes("noindex, nofollow, noarchive"));
  assert.ok(!shareSrc.includes('"roleTitle"'), "edgeReportSharing must query Interview.role, not nonexistent roleTitle");
  assert.ok(!shareSrc.includes('"summaryNarrative"'), "edgeReportSharing must query InterviewReport.overallSummary");

  const ref1 = buildPublicReportReference("rpt_1");
  const ref2 = buildPublicReportReference("rpt_2");
  assert.notEqual(ref1, ref2);
});
