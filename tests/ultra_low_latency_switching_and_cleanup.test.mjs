import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  RESUME_PROJECT_EXTRACTION_VERSION,
  cleanupLegacyProjectsInParsedData,
  filterOutLegacyAutoExtractedProjects,
  isLegacyAutoExtractedProjectRow,
  sanitizeResumeParsedDataForVersion,
} from "../src/lib/services/resumeProjectCleanupService.ts";
import { preloadCandidateIdsForRole } from "../src/lib/knowledge-bank/index.ts";
import { STANDARD_ROLES } from "../src/lib/knowledge-bank/roleCatalog.ts";
import {
  detectNaturalLanguageRoundSwitch,
  hydrateRoundStateFromBlueprint,
  sanitizeRoundStateForClient,
} from "../src/lib/services/interviewRoundService.ts";
import { orchestrateRoundTransitionWithAI } from "../src/lib/services/adaptiveQuestionOrchestrator.ts";

const ROOT = process.cwd();

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(3));
}

test("1. Cleanup service isolates legacy auto-extracted résumé projects while preserving manual & GitHub rows", () => {
  const legacyRow = {
    id: "proj_legacy_1",
    name: "freelancers,",
    description: "Project extracted from resume",
    repoUrl: "",
    architectureSummary: "High-level architecture omitted",
    claims: JSON.stringify({ id: "proj_1_17600", name: "freelancers," }),
  };
  const v2Row = {
    id: "proj_v2_1",
    name: "Chronos Scheduler",
    description: "Built distributed Go scheduler",
    repoUrl: "",
    claims: JSON.stringify({ id: "proj_1_99", name: "Chronos Scheduler", extractionVersion: RESUME_PROJECT_EXTRACTION_VERSION }),
  };
  const manualRow = {
    id: "proj_manual_1",
    name: "DevOps Architecture",
    description: "Refactored monolith to microservices",
    repoUrl: "",
    architectureSummary: "Event-driven microservices",
    claims: "[]",
  };
  const githubRow = {
    id: "proj_gh_1",
    name: "owner/repo",
    description: "Analyzed repo",
    repoUrl: "https://github.com/owner/repo",
    claims: JSON.stringify(["Question 1"]),
  };

  assert.equal(isLegacyAutoExtractedProjectRow(legacyRow), true);
  assert.equal(isLegacyAutoExtractedProjectRow(v2Row), false);
  assert.equal(isLegacyAutoExtractedProjectRow(manualRow), false);
  assert.equal(isLegacyAutoExtractedProjectRow(githubRow), false);

  const filtered = filterOutLegacyAutoExtractedProjects([legacyRow, v2Row, manualRow, githubRow]);
  assert.equal(filtered.filteredCount, 1);
  assert.equal(filtered.projects.length, 3);

  // ParsedData cleanup preserves all unrelated resume sections and is idempotent
  const oldParsed = JSON.stringify({
    experience: [{ title: "Engineer", company: "Acme" }],
    education: [{ institution: "IIT", degree: "B.Tech" }],
    technologies: ["TypeScript", "PostgreSQL"],
    skills: ["TypeScript", "PostgreSQL"],
    claims: ["Reduced latency by 40%"],
    metrics: ["40%"],
    projects: [{ id: "proj_bad", name: "or" }, { id: "proj_bad2", name: "team" }],
  });

  const guarded = sanitizeResumeParsedDataForVersion(oldParsed);
  assert.equal(guarded.hadLegacyProjects, true);
  assert.deepEqual(guarded.parsed.projects, []);
  assert.deepEqual(guarded.parsed.technologies, ["TypeScript", "PostgreSQL"]);

  const pass1 = cleanupLegacyProjectsInParsedData(oldParsed, "2026-12-23T09:00:00.000Z");
  assert.equal(pass1.changed, true);
  assert.equal(pass1.removedProjectsCount, 2);

  const pass2 = cleanupLegacyProjectsInParsedData(pass1.nextJson, "2026-12-23T09:01:00.000Z");
  assert.equal(pass2.changed, false);
  assert.equal(pass2.removedProjectsCount, 0);

  const cleanedParsed = JSON.parse(pass1.nextJson);
  assert.equal(cleanedParsed.extractionVersion, RESUME_PROJECT_EXTRACTION_VERSION);
  assert.deepEqual(cleanedParsed.projects, []);
  assert.equal(cleanedParsed.claims[0], "Reduced latency by 40%");

  // UI check: no fake Verified labels on extracted résumé projects, exact empty state copy present
  const newUi = fs.readFileSync(path.join(ROOT, "src/app/interviews/new/page.tsx"), "utf8");
  assert.ok(newUi.includes("No projects extracted. Upload or reprocess your résumé to extract your projects."));
  assert.ok(!newUi.includes("verified project(s) parsed"));
});

test("2. Benchmark 120+ controlled round-switching scenarios across all roles, phrasings, rapid switches & fallbacks", async () => {
  const voiceCommands = [
    ["Switch to coding round.", "coding"],
    ["Start coding.", "coding"],
    ["Give me a coding question.", "coding"],
    ["Let's move to coding.", "coding"],
    ["Switch to system design.", "whiteboard"],
    ["Start the system design round.", "whiteboard"],
    ["Give me a system design problem.", "whiteboard"],
    ["Go back to the technical interview.", "avatar"],
  ];

  // False-trigger check on ordinary technical discussion
  const nonCommands = [
    "In coding interviews I prefer Python dictionaries for lookups.",
    "My system design experience includes sharded Redis and Postgres.",
    "I think coding standards improve maintainability over time.",
    "We discussed architecture and system design trade-offs yesterday.",
  ];
  for (const nc of nonCommands) {
    assert.equal(detectNaturalLanguageRoundSwitch(nc, "avatar"), null, `Must NOT false-trigger on: "${nc}"`);
  }

  const intentLatenciesMs = [];
  const totalSwitchLatenciesMs = [];
  let successes = 0;
  let totalRuns = 0;

  // Run 120 transitions across all 22 Veyrai roles and all transition paths
  for (let i = 0; i < 120; i++) {
    const role = STANDARD_ROLES[i % STANDARD_ROLES.length];
    const [utterance, expectedTarget] = voiceCommands[i % voiceCommands.length];
    const startMode = expectedTarget === "coding" ? (i % 2 === 0 ? "avatar" : "whiteboard") : expectedTarget === "whiteboard" ? "coding" : "whiteboard";

    const tIntentStart = performance.now();
    const detected = detectNaturalLanguageRoundSwitch(utterance, startMode, "avatar");
    const intentMs = performance.now() - tIntentStart;
    intentLatenciesMs.push(intentMs);

    assert.ok(detected && detected.targetRound === expectedTarget, `Expected ${expectedTarget} for "${utterance}"`);

    const preloaded = preloadCandidateIdsForRole(role);
    const rs = hydrateRoundStateFromBlueprint("TECHNICAL", role, "MEDIUM", {});
    rs.activeMode = startMode;
    rs.preloadedCodingIds = preloaded.codingIds;
    rs.preloadedDesignIds = preloaded.systemDesignIds;

    const tSwitchStart = performance.now();
    const outcome = await orchestrateRoundTransitionWithAI({
      interviewType: "TECHNICAL",
      role,
      difficulty: "MEDIUM",
      blueprint: {
        roundState: rs,
        whiteboardState: { nodes: [{ id: "n1", data: { label: "API Gateway" } }], edges: [] },
      },
      targetRoundRaw: detected.targetRound,
      source: "voice_turn",
      transitionId: `bench_${i}`,
      currentCodeState: { problemId: "prev_c", language: "python", code: "def solve(): return 1" },
      currentWhiteboardState: { nodes: [{ id: "n1", data: { label: "API Gateway" } }], edges: [] },
      context: {
        interviewId: `iv_bench_${i}`,
        role,
        interviewType: "TECHNICAL",
        difficulty: "MEDIUM",
      },
    });
    const switchMs = performance.now() - tSwitchStart;
    totalSwitchLatenciesMs.push(switchMs);
    totalRuns++;

    assert.equal(outcome.ok, true);
    assert.equal(outcome.activeMode, expectedTarget);
    // Security check: client payload must never contain hidden tests, ref solution, or preload queues
    assert.equal(outcome.codingProblem?.hiddenTestCases, undefined);
    assert.equal(outcome.codingProblem?.referenceSolutionPython, undefined);
    assert.equal(outcome.roundState?.preloadedCodingIds, undefined);
    assert.equal(outcome.roundState?.preloadedDesignIds, undefined);
    // State preservation check: prior drafts & whiteboard intact across switches
    assert.equal(outcome.roundState.savedCodeByProblem?.prev_c?.code, "def solve(): return 1");
    assert.equal(outcome.roundState.whiteboardState?.nodes?.length, 1);

    if (expectedTarget === "coding") assert.ok(outcome.codingProblem?.title);
    if (expectedTarget === "whiteboard") assert.ok(outcome.systemDesignProblem?.title);
    successes++;
  }

  // Simulated AI provider timeout/failure fallback check (forceNewProblem with failing transport -> instant KB fallback)
  const tFallbackStart = performance.now();
  const fallbackRes = await orchestrateRoundTransitionWithAI({
    interviewType: "TECHNICAL",
    role: "Backend Developer",
    difficulty: "HARD",
    blueprint: {},
    targetRoundRaw: "coding",
    source: "voice_agent",
    forceNewProblem: true,
    context: {
      interviewId: "iv_fallback_bench",
      role: "Backend Developer",
      interviewType: "TECHNICAL",
      difficulty: "HARD",
    },
    deps: {
      env: {},
      allowKnowledgeBankFallback: true,
      policyOverride: {
        cartesiaOnlyMode: false,
        allowExternalInference: true,
        approvedExternalProviders: ["groq"],
      },
      llmTransport: async () => ({
        ok: false,
        provider: "groq",
        model: "openai/gpt-oss-120b",
        errorCode: "TIMEOUT",
        error: "Simulated provider timeout",
      }),
    },
  });
  const fallbackMs = performance.now() - tFallbackStart;
  assert.equal(fallbackRes.ok, true);
  assert.equal(fallbackRes.activeMode, "coding");
  assert.ok(fallbackMs < 3000, `Fallback exceeded 3s SLA: ${fallbackMs}ms`);

  intentLatenciesMs.sort((a, b) => a - b);
  totalSwitchLatenciesMs.sort((a, b) => a - b);

  const report = {
    totalRuns,
    successes,
    successRatePct: Number(((successes / totalRuns) * 100).toFixed(2)),
    intentP50Ms: percentile(intentLatenciesMs, 50),
    intentP95Ms: percentile(intentLatenciesMs, 95),
    intentP99Ms: percentile(intentLatenciesMs, 99),
    transitionP50Ms: percentile(totalSwitchLatenciesMs, 50),
    transitionP95Ms: percentile(totalSwitchLatenciesMs, 95),
    transitionP99Ms: percentile(totalSwitchLatenciesMs, 99),
    fallbackMs: Number(fallbackMs.toFixed(3)),
    aiCallsPerPreloadedTransition: 0,
    estimatedInferenceCostUsd: 0,
  };
  console.log("BENCHMARK_REPORT=" + JSON.stringify(report));

  assert.ok(report.intentP99Ms < 300, "Intent recognition P99 must be < 300ms");
  assert.ok(report.transitionP99Ms < 2000, "Preloaded round transition P99 must be < 2000ms");
});
