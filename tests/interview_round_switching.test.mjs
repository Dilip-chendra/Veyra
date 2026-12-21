import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  applyRoundTransitionToBlueprint,
  detectNaturalLanguageRoundSwitch,
  hydrateRoundStateFromBlueprint,
  normalizeRoundTarget,
  sanitizeInterviewerSpokenText,
} from "../src/lib/services/interviewRoundService.ts";
import {
  INTERVIEW_BRAIN_CLIENT_TOOLS,
  buildManagedAgentEdgeInstructions,
} from "../src/lib/ai/managedAgentToolSpecs.ts";
import { CartesiaManagedAgentProvider } from "../src/lib/providers/cartesiaManagedAgentProvider.ts";

const ROOT = process.cwd();

test("Natural-language round switching detects all candidate transition intents without false triggers", () => {
  const codingPhrases = [
    "Switch to coding",
    "Start the coding round please",
    "Give me a coding problem",
    "I want to write code now",
    "Can we open the code editor?",
  ];
  for (const phrase of codingPhrases) {
    const det = detectNaturalLanguageRoundSwitch(phrase, "avatar", null);
    assert.ok(det, `Expected intent match for: "${phrase}"`);
    assert.equal(det.targetRound, "coding");
  }

  const designPhrases = [
    "Let's move to system design",
    "Switch to system design round",
    "Give me a system design problem",
    "Can we open the architecture whiteboard?",
  ];
  for (const phrase of designPhrases) {
    const det = detectNaturalLanguageRoundSwitch(phrase, "coding", "avatar");
    assert.ok(det, `Expected system design match for: "${phrase}"`);
    assert.equal(det.targetRound, "whiteboard");
  }

  const backToTech = detectNaturalLanguageRoundSwitch("Switch back to technical questions", "coding", "avatar");
  assert.ok(backToTech);
  assert.equal(backToTech.targetRound, "avatar");

  const prevFromDesignToCoding = detectNaturalLanguageRoundSwitch(
    "Continue the previous round",
    "whiteboard",
    "coding"
  );
  assert.ok(prevFromDesignToCoding);
  assert.equal(prevFromDesignToCoding.targetRound, "coding");

  // Technical explanation mentioning "code" or "system design" must NOT false-trigger a round transition
  const normalAnswer =
    "At my last company we scaled a Redis cluster and deployed asynchronous Go code behind Kafka consumers with strict idempotency keys.";
  assert.equal(detectNaturalLanguageRoundSwitch(normalAnswer, "avatar", null), null);
});

test("Full multi-round transition preserves code drafts, whiteboard diagrams, and problem state", () => {
  let bp = {
    initialQuestion: "Tell me about your recent architecture.",
  };

  // 0. Without generatedCodingProblem or explicit employer template, transition refuses static fallback
  const missingCodingAi = applyRoundTransitionToBlueprint({
    interviewType: "TECHNICAL",
    role: "Senior Backend Engineer",
    difficulty: "MEDIUM",
    blueprint: bp,
    targetRoundRaw: "coding",
    source: "voice_agent",
  });
  assert.equal(missingCodingAi.ok, false);
  assert.equal(missingCodingAi.code, "AI_CODING_GENERATION_REQUIRED");

  const sampleAiCoding = {
    id: "ai_code_test_1",
    title: "Tenant Rate Limiter Window",
    difficulty: "MEDIUM",
    focusArea: "Backend Sliding Window",
    statement: "Implement a sliding-window counter per tenant key returning boolean admission decisions.",
    constraints: ["1 <= requests <= 10^5", "O(1) amortized time per check"],
    examples: [{ input: '[["t1", 1], ["t1", 5]]', output: "[true, true]" }],
    starterCode: {
      python: "def allow_requests(events, limit, window):\n    pass\n",
      javascript: "function allowRequests(events, limit, window) { return []; }\n",
      typescript: "function allowRequests(events: any[], limit: number, window: number): boolean[] { return []; }\n",
      go: "package main\n",
    },
    testCases: [{ name: "Basic window", input: '[["t1",1],["t1",2]], 1, 5', expected: "[True, False]" }],
    hiddenTestCases: [{ name: "Boundary reset", input: '[["t1",1],["t1",6]], 1, 5', expected: "[True, True]", isHidden: true }],
    referenceSolutionPython: "def allow_requests(events, limit, window): return [True]",
    generatedByProvider: "groq",
    generatedByModel: "qwen/qwen3.8-27b",
  };

  // 1. Technical -> Coding
  const t1 = applyRoundTransitionToBlueprint({
    interviewType: "TECHNICAL",
    role: "Senior Backend Engineer",
    difficulty: "MEDIUM",
    blueprint: bp,
    targetRoundRaw: "coding",
    source: "voice_agent",
    generatedCodingProblem: sampleAiCoding,
  });
  assert.equal(t1.ok, true);
  assert.equal(t1.activeMode, "coding");
  assert.equal(t1.previousRound, "avatar");
  assert.ok(t1.codingProblem?.title);
  assert.equal(t1.codingProblem?.hiddenTestCases, undefined, "Client codingProblem must strip hiddenTestCases");
  assert.equal(t1.codingProblem?.referenceSolutionPython, undefined, "Client codingProblem must strip referenceSolutionPython");
  assert.equal(t1.codingProblem?.hiddenTestCount, 1);
  assert.ok((t1.codingProblem?.constraints?.length || 0) > 0);
  assert.ok((t1.codingProblem?.starterCode?.python?.length || 0) > 20);
  const pid = t1.codingProblem?.id || "";
  assert.ok(pid);

  const sampleAiDesign = {
    id: "ai_design_test_1",
    title: "Multi-Region Webhook Relay",
    difficulty: "SENIOR",
    prompt: "Design a multi-region webhook delivery engine with exponential backoff and DLQ isolation.",
    requirements: ["Ordered per-tenant delivery", "Idempotency keys", "Real-time metrics"],
    scaleTargets: ["50,000 events/sec", "p99 dispatch < 200ms"],
    evaluationCriteria: ["Backpressure isolation", "Poison pill handling"],
    generatedByProvider: "groq",
    generatedByModel: "qwen/qwen3.8-27b",
  };

  // 2. Coding -> System Design while preserving candidate code
  const candidateCode = "def custom_solution(x): return x * 42";
  const t2 = applyRoundTransitionToBlueprint({
    interviewType: "TECHNICAL",
    role: "Senior Backend Engineer",
    difficulty: "MEDIUM",
    blueprint: t1.updatedBlueprint,
    targetRoundRaw: "system_design",
    source: "manual_ui",
    generatedSystemDesignProblem: sampleAiDesign,
    currentCodeState: {
      problemId: pid,
      language: "python",
      code: candidateCode,
    },
  });
  assert.equal(t2.ok, true);
  assert.equal(t2.activeMode, "whiteboard");
  assert.equal(t2.previousRound, "coding");
  assert.ok(t2.systemDesignProblem?.prompt);
  assert.equal(t2.roundState.savedCodeByProblem[pid].code, candidateCode);

  // 3. System Design -> Technical while preserving diagram
  const sampleDiagram = {
    nodes: [{ id: "n1", type: "gateway", label: "API Gateway", x: 100, y: 100 }],
    edges: [],
  };
  const t3 = applyRoundTransitionToBlueprint({
    interviewType: "TECHNICAL",
    role: "Senior Backend Engineer",
    difficulty: "MEDIUM",
    blueprint: t2.updatedBlueprint,
    targetRoundRaw: "technical",
    source: "voice_turn",
    currentWhiteboardState: sampleDiagram,
  });
  assert.equal(t3.ok, true);
  assert.equal(t3.activeMode, "avatar");
  assert.equal(t3.previousRound, "whiteboard");
  assert.equal(t3.roundState.whiteboardState?.nodes?.length, 1);

  // 4. Page refresh hydration restores coding problem, saved code, and whiteboard intact
  const rehydrated = hydrateRoundStateFromBlueprint(
    "TECHNICAL",
    "Senior Backend Engineer",
    "MEDIUM",
    t3.updatedBlueprint
  );
  assert.equal(rehydrated.activeMode, "avatar");
  assert.equal(rehydrated.codingProblem?.id, pid);
  assert.equal(rehydrated.savedCodeByProblem[pid].code, candidateCode);
  assert.equal(rehydrated.whiteboardState?.nodes?.length, 1);
  assert.equal(rehydrated.history.length, 3);
});

test("Employer-configured round restrictions and mandatory rounds are strictly enforced", () => {
  const restrictedBp = {
    roundPolicy: {
      allowedRounds: ["avatar", "coding"],
      mandatoryRounds: ["avatar"],
      strictMandatoryOrder: true,
    },
  };

  const blockedDesign = applyRoundTransitionToBlueprint({
    interviewType: "TECHNICAL",
    role: "Software Engineer",
    difficulty: "MEDIUM",
    blueprint: restrictedBp,
    targetRoundRaw: "system_design",
    source: "manual_ui",
  });
  assert.equal(blockedDesign.ok, false);
  assert.equal(blockedDesign.blockedByPolicy, true);
  assert.equal(blockedDesign.code, "ROUND_RESTRICTED");

  const blockedOrder = applyRoundTransitionToBlueprint({
    interviewType: "TECHNICAL",
    role: "Software Engineer",
    difficulty: "MEDIUM",
    blueprint: restrictedBp,
    targetRoundRaw: "coding",
    source: "voice_agent",
  });
  assert.equal(blockedOrder.ok, false);
  assert.equal(blockedOrder.blockedByPolicy, true);
  assert.equal(blockedOrder.code, "MANDATORY_ROUND_INCOMPLETE");
});

test("Cartesia tools & instructions strictly exclude user-supplied interview_id and forbid asking for IDs", () => {
  const switchTool = INTERVIEW_BRAIN_CLIENT_TOOLS.find((t) => t.name === "switch_interview_round");
  assert.ok(switchTool, "switch_interview_round tool must be registered");
  assert.deepEqual(switchTool.parameters.required, ["target_round"]);

  for (const tool of INTERVIEW_BRAIN_CLIENT_TOOLS) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(tool.parameters.properties, "interview_id"),
      false,
      `Tool '${tool.name}' must NOT declare interview_id in LLM parameters`
    );
    assert.ok(
      ["auto", "force", "off"].includes(tool.pre_tool_speech),
      `Tool '${tool.name}' must use valid Cartesia pre_tool_speech ('auto'|'force'|'off')`
    );
  }

  const edgePrompt = buildManagedAgentEdgeInstructions({
    interviewerName: "Elena Rostova",
    role: "Senior Backend Engineer",
    interviewType: "TECHNICAL",
    candidateName: "Candidate",
  });
  assert.match(edgePrompt, /NEVER ask the candidate to provide an interview ID/i);
  assert.match(edgePrompt, /switch_interview_round/);

  const providerPrompt = CartesiaManagedAgentProvider.buildAgentInstructions({
    gender: "female",
    role: "Senior Backend Engineer",
    interviewType: "TECHNICAL",
  });
  assert.match(providerPrompt, /NEVER ask the candidate for an interview ID/i);

  const scrubbed = sanitizeInterviewerSpokenText("What's your interview ID so I can open the coding round?");
  assert.doesNotMatch(scrubbed, /what'?s your interview id/i);
});

test("Native Edge API Router mounts /agent-tool and /round without falling back to OpenNext", () => {
  const routerSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeApiRouter.ts"), "utf8");
  assert.match(routerSrc, /handleInterviewRoundPost/);
  assert.match(routerSrc, /handleInterviewAgentToolPost/);
  assert.match(routerSrc, /\\\/round\$\//);
  assert.match(routerSrc, /\\\/agent-tool\$\//);

  const hookSrc = fs.readFileSync(path.join(ROOT, "src/hooks/useCartesiaManagedAgent.ts"), "utf8");
  assert.doesNotMatch(hookSrc, /error: "Missing interviewId"/);
  assert.match(hookSrc, /delete sanitizedArgs\.interview_id/);

  const normalized = normalizeRoundTarget("previous", "whiteboard", "coding");
  assert.equal(normalized, "coding");
});

test("Mid-interview interviewer switching is removed and Marcus voice lookup cannot be hijacked by default agent ID", () => {
  const liveRoomSrc = fs.readFileSync(path.join(ROOT, "src/components/interview/LiveRoom.tsx"), "utf8");
  assert.doesNotMatch(liveRoomSrc, /handlePersonaToggle/);
  assert.doesNotMatch(liveRoomSrc, /Interviewer Persona & Specialization/);
  assert.doesNotMatch(liveRoomSrc, /onPersonaToggle/);

  const avatarSrc = fs.readFileSync(path.join(ROOT, "src/components/avatar/ProfessionalHumanInterviewer.tsx"), "utf8");
  assert.doesNotMatch(avatarSrc, /Switch to /);

  const edgeVoiceSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeVoice.ts"), "utf8");
  assert.match(edgeVoiceSrc, /if \(!agentId && !isMale\)/);

  const edgeIvSrc = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeInterviews.ts"), "utf8");
  assert.match(edgeIvSrc, /INTERVIEWER_SWITCH_DISABLED/);
});
