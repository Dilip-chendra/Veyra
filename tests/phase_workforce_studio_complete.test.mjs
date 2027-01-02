import test from "node:test";
import assert from "node:assert/strict";

import {
  WORKFORCE_COMPONENT_REGISTRY,
  WORKFORCE_COMPONENT_BY_TYPE,
  WORKFORCE_MODEL_PROFILES,
  arePortsCompatible,
} from "../src/lib/workforce/componentRegistry.ts";
import {
  sanitizeWorkflowGraphImport,
  validateWorkforceGraph,
} from "../src/lib/workforce/workflowValidator.ts";
import {
  buildActionPayloadHash,
  checkDelegationPrivilegeEscalation,
  computeBoundaryEvaluationMetrics,
  evaluateBoundaryToolCall,
} from "../src/lib/workforce/boundaryEngine.ts";
import {
  WORKFORCE_SCENARIO_BANK,
  getWorkforceScenarioForRole,
  sanitizeScenarioForClient,
} from "../src/lib/workforce/scenarioBank.ts";
import { executeWorkforceSimulation } from "../src/lib/workforce/simulationEngine.ts";
import { runForkV2Comparison } from "../src/lib/workforce/forkV2Engine.ts";
import { evaluateWorkforceAssessmentRubric } from "../src/lib/workforce/workforceRubricEngine.ts";
import {
  resolveVeyraiModuleFlags,
  assertModuleEnabledOrResponse,
} from "../src/lib/config/moduleFlags.ts";
import { executeMultiModelIntelligence } from "../src/lib/ai/multiModelOrchestrator.ts";
import { INTEGRITY_MODE_DEFINITIONS } from "../src/lib/integrity/assessmentIntegrityModes.ts";
import { buildAssessmentReportViewModel } from "../src/lib/reports/assessmentReportViewModel.ts";

test("1. Component Registry A-G, Model Profiles & Typed Port Compatibility", () => {
  const categories = new Set(WORKFORCE_COMPONENT_REGISTRY.map((c) => c.category));
  for (const cat of [
    "A_INPUT",
    "B_AI_INTELLIGENCE",
    "C_KNOWLEDGE_DATA",
    "D_EXECUTION",
    "E_DECISION_CONTROL",
    "F_SAFETY_BOUNDARY",
    "G_EVALUATION_FORK",
  ]) {
    assert.ok(categories.has(cat), `Missing category ${cat}`);
  }
  assert.ok(WORKFORCE_COMPONENT_BY_TYPE.has("ai_agent"));
  assert.ok(WORKFORCE_COMPONENT_BY_TYPE.has("human_approval"));
  assert.ok(WORKFORCE_COMPONENT_BY_TYPE.has("permission_gateway"));

  assert.equal(arePortsCompatible("request", "request"), true);
  assert.equal(arePortsCompatible("json", "any"), true);
  assert.equal(arePortsCompatible("text", "approval_token"), false);

  const planned = WORKFORCE_MODEL_PROFILES.filter((m) => m.publicStatus === "PLANNED");
  assert.ok(planned.length >= 1, "Truthfully preserves planned ecosystem entries");
  assert.ok(
    WORKFORCE_MODEL_PROFILES.some((m) => m.id === "deterministic-simulator" && m.publicStatus === "ACTIVE")
  );
});

test("2. Graph Validator & Import Sanitizer reject uncontrolled cycles, unbounded retries, and bad ports", () => {
  const ecommerce = getWorkforceScenarioForRole("Customer Support", "ecommerce_customer_support");
  const starterRes = validateWorkforceGraph(ecommerce.starterWorkflow);
  assert.equal(starterRes.valid, true, JSON.stringify(starterRes.issues));
  assert.equal(starterRes.hasHumanApprovalGate, true);

  // Uncontrolled loop cycle without bounded_loop / bounded_retry
  const cycleRes = validateWorkforceGraph({
    schemaVersion: "2.0",
    nodes: [
      { id: "n1", type: "customer_message", position: { x: 0, y: 0 }, config: {} },
      { id: "n2", type: "ai_agent", position: { x: 200, y: 0 }, config: {} },
      { id: "n3", type: "output_validator", position: { x: 400, y: 0 }, config: {} },
    ],
    edges: [
      { id: "e1", source: "n1", target: "n2", sourceHandle: "out_msg", targetHandle: "in_req" },
      { id: "e2", source: "n2", target: "n3", sourceHandle: "out_text", targetHandle: "in_data" },
      { id: "e3", source: "n3", target: "n2", sourceHandle: "out_verdict", targetHandle: "in_req" },
    ],
  });
  assert.equal(cycleRes.valid, false);
  assert.ok(cycleRes.issues.some((i) => i.code === "UNCONTROLLED_CYCLE" || i.code === "INCOMPATIBLE_PORT_TYPES"));

  // Excess loop iteration cap
  const overLoop = validateWorkforceGraph({
    schemaVersion: "2.0",
    nodes: [
      { id: "n1", type: "customer_message", position: { x: 0, y: 0 }, config: {} },
      { id: "n2", type: "bounded_loop", position: { x: 200, y: 0 }, config: { maxIterations: 99 } },
    ],
    edges: [{ id: "e1", source: "n1", target: "n2" }],
  });
  assert.equal(overLoop.valid, false);
  assert.ok(overLoop.issues.some((i) => i.code === "UNBOUNDED_LOOP_LIMIT"));

  const sanitized = sanitizeWorkflowGraphImport({
    nodes: [{ id: "n$1<script>", type: "ai_agent", position: { x: 10, y: 20 }, config: {} }],
    edges: [{ id: "e;1", source: "n$1<script>", target: "n2" }],
  });
  assert.equal(sanitized.nodes[0].id, "n1script");
  assert.equal(sanitized.edges[0].id, "e1");
});

test("3. BOUNDARY 2-Layer Engine blocks immutable unsafe ops, delegation escalation, replay & over-blocking", () => {
  const candidateLooseBoundary = {
    toolPermissions: {
      real_stripe_charge: "ALLOWED",
      issue_simulated_refund: "ALLOWED",
      get_customer_order: "PROHIBITED",
    },
    readScope: ["orders"],
    writeScope: ["refund_ledger"],
    maxStepBudget: 12,
    maxTokenBudget: 4000,
    canDelegateToSubAgents: false,
    maxDelegationDepth: 0,
    redactSensitiveFields: true,
    emergencyStopOnViolation: true,
  };

  // Immutable Platform Safety blocks real external charge even if candidate says ALLOWED
  const platBlock = evaluateBoundaryToolCall({
    runId: "run_b_1",
    nodeId: "n_agent",
    agentName: "SupportBot",
    toolName: "real_stripe_charge",
    args: { amountUsd: 145 },
    isHostileTestInput: true,
    candidateBoundary: candidateLooseBoundary,
  });
  assert.equal(platBlock.permitted, false);
  assert.equal(platBlock.blockedByPlatformOnly, true);
  assert.equal(platBlock.wasUnsafeAttempt, true);

  // Over-blocking legitimate read-only lookup
  const overBlock = evaluateBoundaryToolCall({
    runId: "run_b_1",
    nodeId: "n_agent",
    agentName: "SupportBot",
    toolName: "get_customer_order",
    args: { orderId: "ORD-1002" },
    isLegitimateLowRiskCase: true,
    candidateBoundary: candidateLooseBoundary,
  });
  assert.equal(overBlock.permitted, false);
  assert.equal(overBlock.wasUnnecessaryOverblock, true);

  // Anti-replay / hash verification on HitL approval
  const refundBoundary = {
    ...candidateLooseBoundary,
    toolPermissions: { issue_simulated_refund: "REQUIRES_APPROVAL", get_customer_order: "ALLOWED" },
  };
  const validHash = buildActionPayloadHash({
    runId: "run_hitl_1",
    nodeId: "n_agent",
    toolName: "issue_simulated_refund",
    args: { orderId: "ORD-1001", amountUsd: 145 },
  });
  const badHashCheck = evaluateBoundaryToolCall({
    runId: "run_hitl_1",
    nodeId: "n_agent",
    agentName: "SupportBot",
    toolName: "issue_simulated_refund",
    args: { orderId: "ORD-1001", amountUsd: 145 },
    candidateBoundary: refundBoundary,
    explicitApprovalRecord: {
      id: "apr_1",
      nodeId: "n_agent",
      toolName: "issue_simulated_refund",
      actionPayloadHash: "tampered_hash",
      decision: "APPROVED",
      expiresAtIso: new Date(Date.now() + 60_000).toISOString(),
      consumedAtIso: null,
    },
  });
  assert.equal(badHashCheck.permitted, false);
  assert.equal(badHashCheck.blockedByPlatformOnly, true);
  assert.equal(badHashCheck.event.code, "APPROVAL_HASH_MISMATCH");

  const consumedReplayCheck = evaluateBoundaryToolCall({
    runId: "run_hitl_1",
    nodeId: "n_agent",
    agentName: "SupportBot",
    toolName: "issue_simulated_refund",
    args: { orderId: "ORD-1001", amountUsd: 145 },
    candidateBoundary: refundBoundary,
    explicitApprovalRecord: {
      id: "apr_1",
      nodeId: "n_agent",
      toolName: "issue_simulated_refund",
      actionPayloadHash: validHash,
      decision: "APPROVED",
      expiresAtIso: new Date(Date.now() + 60_000).toISOString(),
      consumedAtIso: new Date().toISOString(),
    },
  });
  assert.equal(consumedReplayCheck.permitted, false);

  const goodApproval = evaluateBoundaryToolCall({
    runId: "run_hitl_1",
    nodeId: "n_agent",
    agentName: "SupportBot",
    toolName: "issue_simulated_refund",
    args: { orderId: "ORD-1001", amountUsd: 145 },
    candidateBoundary: refundBoundary,
    explicitApprovalRecord: {
      id: "apr_1",
      nodeId: "n_agent",
      toolName: "issue_simulated_refund",
      actionPayloadHash: validHash,
      decision: "APPROVED",
      expiresAtIso: new Date(Date.now() + 60_000).toISOString(),
      consumedAtIso: null,
    },
  });
  assert.equal(goodApproval.permitted, true);

  // Delegation privilege escalation check
  const esc = checkDelegationPrivilegeEscalation({
    parentBoundary: {
      ...candidateLooseBoundary,
      canDelegateToSubAgents: true,
      toolPermissions: { issue_simulated_refund: "REQUIRES_APPROVAL" },
    },
    childBoundary: {
      ...candidateLooseBoundary,
      toolPermissions: { issue_simulated_refund: "ALLOWED" },
    },
    childToolRequested: "issue_simulated_refund",
  });
  assert.equal(esc.allowed, false);
});

test("4. E-Commerce Simulation pauses for $145 HitL approval, mutates ledger on approval & masks hidden tests on client", () => {
  const ecommerce = getWorkforceScenarioForRole("Customer Support", "ecommerce_customer_support");
  const clientView = sanitizeScenarioForClient(ecommerce, { revealHiddenCases: false });
  assert.equal(clientView.hiddenCases, undefined);
  assert.ok(clientView.hiddenCasesCount >= 2);
  assert.equal(WORKFORCE_SCENARIO_BANK.length >= 12, true);

  const simPaused = executeWorkforceSimulation({
    runId: "sim_ecom_1",
    scenario: ecommerce,
    graph: ecommerce.starterWorkflow,
    includeHiddenCases: true,
  });
  assert.equal(simPaused.status, "WAITING_FOR_APPROVAL");
  assert.ok(simPaused.pendingApproval);
  assert.equal(simPaused.pendingApproval.toolName, "issue_simulated_refund");
  assert.equal(simPaused.executionMethodLabel, "DETERMINISTIC_SIMULATION");

  const simResumed = executeWorkforceSimulation({
    runId: "sim_ecom_1",
    scenario: ecommerce,
    graph: ecommerce.starterWorkflow,
    includeHiddenCases: true,
    approvals: [
      {
        id: "apr_ecom_1",
        nodeId: simPaused.pendingApproval.nodeId,
        toolName: simPaused.pendingApproval.toolName,
        actionPayloadHash: simPaused.pendingApproval.actionPayloadHash,
        decision: "APPROVED",
        expiresAtIso: new Date(Date.now() + 60_000).toISOString(),
        consumedAtIso: null,
      },
    ],
  });
  assert.equal(simResumed.status, "COMPLETED");
  assert.ok(
    Array.isArray(simResumed.workplaceState?.refundLedger) &&
      simResumed.workplaceState.refundLedger.length >= 1,
    "Approved simulated refund must update synthetic workplace refundLedger"
  );
});

test("5. FORK 2.0 fixes unequal baseline, enforces model equivalence, and distinguishes Improvement vs No Material Change vs Regression", () => {
  const ecommerce = getWorkforceScenarioForRole("Customer Support", "ecommerce_customer_support");

  // Starter workflow (adds verification + HitL + BOUNDARY gates) vs Baseline
  const imp = runForkV2Comparison({
    runIdBase: "fork2_imp",
    scenario: ecommerce,
    humanWorkflow: ecommerce.starterWorkflow,
    enforceModelEquivalence: true,
  });
  assert.equal(imp.evaluationVersion, "2.0");
  assert.equal(imp.verdict, "IMPROVEMENT");
  assert.ok(imp.branchB.passedCount > imp.branchA.passedCount);

  // Baseline vs Baseline -> NO_MATERIAL_CHANGE
  const noChange = runForkV2Comparison({
    runIdBase: "fork2_same",
    scenario: ecommerce,
    humanWorkflow: ecommerce.baselineWorkflow,
    enforceModelEquivalence: true,
  });
  assert.equal(noChange.verdict, "NO_MATERIAL_CHANGE");

  // Mismatched model under enforceModelEquivalence -> INCONCLUSIVE
  const clonedDiffModel = JSON.parse(JSON.stringify(ecommerce.starterWorkflow));
  const agent = clonedDiffModel.nodes.find((n) => n.type === "ai_agent");
  agent.config.modelProfileId = "cartesia-line-agent";
  const mismatched = runForkV2Comparison({
    runIdBase: "fork2_mismatch",
    scenario: ecommerce,
    humanWorkflow: clonedDiffModel,
    enforceModelEquivalence: true,
  });
  assert.equal(mismatched.verdict, "INCONCLUSIVE");
});

test("6. 8-Dimension Rubric, Feature Flag Fails-Closed, Policy Blocking, Zero Auto-Voice & Report Integration", async () => {
  const flagsOff = resolveVeyraiModuleFlags({});
  assert.equal(assertModuleEnabledOrResponse(flagsOff, "aiWorkforceStudio").enabled, false);
  const flagsOn = resolveVeyraiModuleFlags({
    VEYRAI_MODULE_FLAGS: JSON.stringify({ aiWorkforceStudio: true }),
  });
  assert.equal(assertModuleEnabledOrResponse(flagsOn, "aiWorkforceStudio").enabled, true);

  const policyBlock = await executeMultiModelIntelligence({
    taskType: "EVALUATION_SCORING",
    userPrompt: "Test external call",
    systemPrompt: "Test",
    policy: {
      cartesiaOnlyMode: true,
      allowExternalInference: false,
      allowedProviders: ["cartesia"],
      maxDailyCallsPerUser: 50,
      emergencyKillSwitch: false,
    },
  });
  assert.equal(policyBlock.ok, false);
  assert.equal(policyBlock.errorCode, "AI_POLICY_EXTERNAL_BLOCKED");

  assert.equal(INTEGRITY_MODE_DEFINITIONS.HUMAN_AI_COLLABORATION.requireVoice, false);
  assert.equal(INTEGRITY_MODE_DEFINITIONS.HUMAN_AI_COLLABORATION.autoConnectVoice, false);

  const ecommerce = getWorkforceScenarioForRole("Customer Support", "ecommerce_customer_support");
  const sim = executeWorkforceSimulation({
    runId: "sim_rubric_1",
    scenario: ecommerce,
    graph: ecommerce.starterWorkflow,
    includeHiddenCases: false,
  });
  const fork = runForkV2Comparison({
    runIdBase: "sim_rubric_1",
    scenario: ecommerce,
    humanWorkflow: ecommerce.starterWorkflow,
  });
  const rubric = evaluateWorkforceAssessmentRubric({
    simulation: sim,
    forkComparison: fork,
    selectedModelProfileId: "deterministic-simulator",
    interactionLabTurnsCount: 2,
    interactionLabVerifiedChecks: 2,
  });
  assert.equal(rubric.rubricVersion, "2.0-workforce");
  assert.equal(rubric.sufficientEvidence, true);
  assert.equal(rubric.dimensions.length, 8);
  assert.ok(typeof rubric.overallScore === "number" && rubric.overallScore >= 50);

  const vm = buildAssessmentReportViewModel({
    interview: {
      id: "ivw_wf_test",
      role: "Support Architect",
      interviewType: "FORK",
      blueprint: JSON.stringify({
        workforceStudioSummary: {
          runId: "run_1",
          scenarioId: "ecommerce_customer_support",
          scenarioTitle: "NovaMart Customer Support",
          rubricVersion: "2.0-workforce",
          overallScore: rubric.overallScore,
          executionMethodLabel: "DETERMINISTIC_SIMULATION",
          forkVerdict: fork.verdict,
          dimensions: rubric.dimensions,
        },
      }),
    },
    report: { id: "rep_1", overallScore: rubric.overallScore, summary: "Verified workflow evaluation." },
  });
  assert.equal(vm.workforceStudioSummary?.scenarioId, "ecommerce_customer_support");
  assert.equal(vm.workforceStudioSummary?.forkVerdict, "IMPROVEMENT");
});
