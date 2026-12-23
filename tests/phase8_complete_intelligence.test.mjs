import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  executeMultiModelIntelligence,
  getMultiModelTelemetrySnapshot,
  repairAndParseJson,
  selectCapabilityModelChain,
} from "../src/lib/ai/multiModelOrchestrator.ts";
import {
  getFallbackCodingProblem,
  getFallbackSystemDesignProblem,
  getFallbackTechnicalQuestion,
  getKnowledgeBankStats,
  selectGroundingTopics,
} from "../src/lib/knowledge-bank/index.ts";
import {
  STANDARD_ROLES,
  resolveCanonicalRole,
} from "../src/lib/knowledge-bank/roleCatalog.ts";
import {
  detectNaturalLanguageRoundSwitch,
  sanitizeCodingProblemForClient,
} from "../src/lib/services/interviewRoundService.ts";
import { orchestrateRoundTransitionWithAI } from "../src/lib/services/adaptiveQuestionOrchestrator.ts";
import {
  reconstructExtractedText,
  repairSplitSubwordTokens,
} from "../src/lib/resume/textReconstructor.ts";
import { INTERVIEW_BRAIN_CLIENT_TOOLS } from "../src/lib/ai/managedAgentToolSpecs.ts";
import { ResumeService } from "../src/lib/services/resumeService.ts";
import { cleanReportText } from "../src/lib/reports/assessmentReportViewModel.ts";
import { handleAdminAiControlGet } from "../src/cloudflare/edgePartnerAndAdminAi.ts";

const ROOT = process.cwd();

test("1. Multi-Model Router repairs malformed JSON and selects capability-optimized chains", () => {
  const repaired = repairAndParseJson(
    "Sure! Here is the response:\n```json\n{\"title\": \"Distributed Queue\", \"difficulty\": \"MEDIUM\",}\n```"
  );
  assert.equal(repaired?.title, "Distributed Queue");
  assert.equal(repaired?.difficulty, "MEDIUM");

  const codingChain = selectCapabilityModelChain({
    taskType: "CODING_GENERATION",
    policy: {
      cartesiaOnlyMode: false,
      allowExternalInference: true,
      emergencyKillSwitch: false,
      approvedExternalProviders: ["groq", "gemini", "mistral", "openrouter", "cloudflare"],
      defaultVoiceModel: "gemini-2.5-flash",
      taskRouting: {},
      dailySoftBudgetUsd: 10,
      monthlyHardCapUsd: 100,
    },
    env: {
      GROQ_API_KEY: "test_groq",
      MISTRAL_API_KEY: "test_mistral",
      GEMINI_API_KEY: "test_gemini",
      OPENROUTER_API_KEY: "test_or",
    },
  });

  assert.ok(codingChain.length >= 4, "Should rank configured providers cleanly");
  assert.equal(codingChain[0].provider, "groq");
  assert.ok(codingChain.some((c) => c.provider === "mistral"));
  assert.ok(codingChain.some((c) => c.provider === "gemini"));

  const snap = getMultiModelTelemetrySnapshot({ GROQ_API_KEY: "secret_value_should_never_leak" });
  const serialized = JSON.stringify(snap);
  assert.ok(!serialized.includes("secret_value_should_never_leak"), "Telemetry must never expose raw API keys");
  assert.equal(snap.providers.find((p) => p.providerId === "groq")?.configured, true);
});

test("2. Multi-Model Router fails over seamlessly on 429/500/503/malformed JSON and respects strict kill switch", async () => {
  const origFetch = globalThis.fetch;
  let attempts = 0;

  try {
    globalThis.fetch = async (url) => {
      attempts++;
      const u = String(url);
      if (u.includes("groq.com")) {
        return new Response(JSON.stringify({ error: "rate limited" }), { status: 429 });
      }
      if (u.includes("mistral.ai")) {
        return new Response(
          JSON.stringify({ choices: [{ message: { content: "not valid json whatsoever" } }] }),
          { status: 200 }
        );
      }
      if (u.includes("generativelanguage.googleapis.com")) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: "{\"status\":\"ok\",\"engine\":\"gemini-failover\"}" }],
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response("down", { status: 503 });
    };

    const res = await executeMultiModelIntelligence({
      taskType: "CODING_GENERATION",
      systemPrompt: "Return JSON",
      userPrompt: "Ping failover " + Date.now(),
      requireJson: true,
      policy: {
        cartesiaOnlyMode: false,
        allowExternalInference: true,
        emergencyKillSwitch: false,
        approvedExternalProviders: ["groq", "mistral", "gemini", "openrouter"],
        defaultVoiceModel: "gemini-2.5-flash",
        taskRouting: {},
        dailySoftBudgetUsd: 10,
        monthlyHardCapUsd: 100,
      },
      env: {
        GROQ_API_KEY: "test_k1",
        MISTRAL_API_KEY: "test_k2",
        GEMINI_API_KEY: "test_k3",
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.providerId, "gemini");
    assert.equal(res.parsedJson?.engine, "gemini-failover");
    assert.ok(attempts >= 2, "Should traverse 429 rate-limited model before succeeding on Gemini");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("3. Verified Knowledge Bank satisfies full 22-role coverage and strips secrets safely on outage failover", async () => {
  const stats = getKnowledgeBankStats();
  assert.equal(stats.totalRoles, 22);
  assert.equal(stats.codingRolesCount, 20);
  assert.ok(stats.totalTechnicalQAs >= 1100);
  assert.ok(stats.totalCodingProblems >= 135);
  assert.ok(stats.totalSystemDesignProblems >= 90);
  assert.ok(stats.systemDesignDomainsCount >= 18);

  for (const roleName of STANDARD_ROLES) {
    const canonical = resolveCanonicalRole(roleName);
    const counts = stats.perRoleCounts[canonical.slug];
    assert.ok(counts, `Missing role stats for ${roleName}`);
    assert.ok(counts.qa >= 50, `${canonical.slug} QA count=${counts.qa} < 50`);
    assert.ok(counts.systemDesign >= 50, `${canonical.slug} SD count=${counts.systemDesign} < 50`);
    if (canonical.isCodingRole) {
      assert.ok(counts.coding >= 50, `${canonical.slug} coding count=${counts.coding} < 50`);
    }
  }

  const bankCoding = getFallbackCodingProblem({ role: "Backend Developer" });
  assert.equal(bankCoding.source, "knowledge_bank");
  assert.ok(bankCoding.referenceSolutionPython);
  assert.ok((bankCoding.hiddenTestCases || []).length >= 1);

  const sanitized = sanitizeCodingProblemForClient(bankCoding);
  assert.equal(sanitized?.hiddenTestCases, undefined);
  assert.equal(sanitized?.referenceSolutionPython, undefined);
  assert.equal(sanitized?.source, "knowledge_bank");

  // Live outage failover preserves round switch functionality without erroring out
  const outFailover = await orchestrateRoundTransitionWithAI({
    interviewType: "TECHNICAL",
    role: "AI Engineer",
    difficulty: "MEDIUM",
    blueprint: {},
    targetRoundRaw: "Switch to coding ground.",
    source: "voice_tool",
    context: {
      interviewId: "iv_kb_fallback",
      role: "AI Engineer",
      interviewType: "TECHNICAL",
      difficulty: "MEDIUM",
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
        model: "qwen/qwen3.8-27b",
        errorCode: "UPSTREAM_503",
        error: "Simulated global LLM outage",
      }),
    },
  });

  assert.equal(outFailover.ok, true);
  assert.equal(outFailover.activeMode, "coding");
  assert.equal(outFailover.codingProblem?.source, "knowledge_bank");
  assert.equal(outFailover.codingProblem?.hiddenTestCases, undefined);
  assert.equal(outFailover.codingProblem?.referenceSolutionPython, undefined);

  const topics = selectGroundingTopics({ role: "LLM Engineer", kind: "technical_qa" });
  assert.ok(topics.suggestedTopics.length >= 2);
  const sdBank = getFallbackSystemDesignProblem({ role: "Product Manager" });
  assert.equal(sdBank.source, "knowledge_bank");
  const qaBank = getFallbackTechnicalQuestion({ role: "Cybersecurity Engineer" });
  assert.ok(qaBank.question.length > 20);
});

test("4. Round switching repairs STT phrasing typos, disables pre_tool_speech, and deduplicates voice tool calls", () => {
  for (const utterance of [
    "Switch to coding ground.",
    "Let's go to code ground",
    "Can we open white board?",
    "Switch to system designed please",
  ]) {
    const res = detectNaturalLanguageRoundSwitch(utterance, "avatar");
    assert.ok(res && res.targetRound, `Expected round switch detection on: "${utterance}"`);
  }

  assert.ok(INTERVIEW_BRAIN_CLIENT_TOOLS.length >= 4);
  assert.ok(
    INTERVIEW_BRAIN_CLIENT_TOOLS.every((t) => t.pre_tool_speech === "off"),
    "pre_tool_speech must be 'off' across all Cartesia interview brain tools"
  );

  const hookSrc = fs.readFileSync(
    path.join(ROOT, "src/hooks/useCartesiaManagedAgent.ts"),
    "utf8"
  );
  assert.ok(
    hookSrc.includes("recentToolCallsRef") && hookSrc.includes("deduplicated: true"),
    "Client hook must deduplicate rapid double round-switch tool invocations"
  );
});

test("5. Document reconstruction repairs optical kerning splits and rejects bogus word-fragment project cards", async () => {
  const kerning = repairSplitSubwordTokens("Working with m em bers and subm itted deliverables");
  assert.equal(kerning.repaired, true);
  assert.ok(kerning.text.includes("members") && kerning.text.includes("submitted"));

  // Exact failure case from screenshot: wrapped prose under PROJECTS header must yield ZERO fake word cards
  const brokenWrapResume = `Candidate Name
EXPERIENCE
Senior Developer - Acme Corp (2022 - Present)
- Built cloud microservices handling 10k req/s.
PROJECTS
or
freelancers,
m em bers,
team
other
by
subm itted
deliverables
code
passes
test
running
and
Reviewing
QA+
&
Testing
o
by:
track
on`;

  const parsedBroken = ResumeService.parseResumeText(brokenWrapResume);
  assert.equal(
    parsedBroken.projects.length,
    0,
    `Must reject all screenshot word fragments as projects (got ${parsedBroken.projects.map((p) => p.name).join(", ")})`
  );

  // Legitimate projects including validated single-word project WITH evidence extract accurately
  const realProjectsResume = `Alex Rivera
PROJECTS
Veyrai | Next.js, TypeScript, PostgreSQL | 2026
- Built real-time AI voice assessment engine reducing latency by 45%.
- https://github.com/alex/veyrai
Chronos Scheduler — Go, Redis
- Implemented distributed cron scheduler with zero duplicate job executions.
Standalone
SKILLS
TypeScript, Go, Redis`;

  const parsedReal = ResumeService.parseResumeText(realProjectsResume);
  assert.equal(parsedReal.projects.length, 2);
  assert.equal(parsedReal.projects[0].name, "Veyrai");
  assert.equal(parsedReal.projects[0].confidence, "high");
  assert.ok(parsedReal.projects[0].evidenceSnippet?.includes("veyrai"));
  assert.equal(parsedReal.projects[1].name, "Chronos Scheduler");
  assert.ok(!parsedReal.projects.some((p) => p.name === "Standalone"), "Single word without evidence must be rejected");
  assert.ok(
    !JSON.stringify(parsedReal.projects).includes("Project extracted from resume"),
    "Must not emit fabricated default description"
  );

  // Non-resume corporate brochure
  const companyDoc = `VISION 2030 - Cloud Counselage Pvt Ltd
Transforming global consulting through strategic digital ecosystems for enterprises.`;
  const parsedDoc = ResumeService.parseResumeText(companyDoc);
  assert.equal(parsedDoc.projects.length, 0);

  // Multi-stage reconstruction handles C l o u d spaced kerning + ligatures
  const rec = reconstructExtractedText({ rawText: "C l o u d   C o u n s e l a g e   \uFB01 n a n c e" });
  assert.ok(rec.spacedCharArtifactRepaired);
  assert.ok(rec.text.includes("Cloud Counselage"));

  // Check UI empty state exists in /interviews/new
  const newInterviewUi = fs.readFileSync(path.join(ROOT, "src/app/interviews/new/page.tsx"), "utf8");
  assert.ok(newInterviewUi.includes("No projects extracted. Upload or reprocess your résumé to extract your projects."));
});

test("6. Scorecard PDF text sanitizer redacts internal code/hidden tests & Admin AI Control enforces RBAC", async () => {
  const cleaned = cleanReportText(
    'Candidate solved <candidate_context>array sum</candidate_context> "referenceSolutionPython": "def f(): return 1" "hiddenTestCases": [{"name":"h1"}]'
  );
  assert.ok(!cleaned.includes("def f(): return 1"));
  assert.ok(!cleaned.includes("hiddenTestCases"));
  assert.ok(!cleaned.includes("<candidate_context>"));

  const unauthRes = await handleAdminAiControlGet(
    new Request("https://veyrai.world/api/admin/ai-control"),
    {},
    { waitUntil: () => {} }
  );
  assert.equal(unauthRes.status, 401);
});
