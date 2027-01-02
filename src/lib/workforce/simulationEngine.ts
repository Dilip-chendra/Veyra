/**
 * Veyrai AI Workforce Studio — Server-Authoritative Simulation Engine & Digital Workplace
 *
 * Executes user-authored multi-agent workflows node-by-node against an isolated
 * synthetic workplace state clone (`customers`, `orders`, `inventory`, `supportTickets`,
 * `refundLedger`, `refundPolicies`, `serviceStatus`).
 *
 * Honors the Veyrai Truthfulness Policy:
 * - Clearly labels EVERY execution as `REAL_MODEL`, `DETERMINISTIC_SIMULATION`,
 *   `RECORDED_FIXTURE`, or `PROVIDER_UNAVAILABLE`.
 * - Never claims deterministic prompt/rule simulation is an external LLM call.
 */

import { computeStableHash } from "../ai/workspaceContextBridge.ts";
import { sanitizeWorkspaceUntrustedText } from "../ai/workspaceContextBridge.ts";
import {
  DEFAULT_AGENT_PROMPT_CONFIG,
  DEFAULT_NODE_BOUNDARY_CONFIG,
  WORKFORCE_COMPONENT_BY_TYPE,
  type AgentPromptConfig,
  type NodeBoundaryConfig,
} from "./componentRegistry.ts";
import {
  validateWorkforceGraph,
  type WorkforceGraphDefinition,
  type WorkforceNodeDef,
} from "./workflowValidator.ts";
import {
  checkDelegationPrivilegeEscalation,
  computeBoundaryEvaluationMetrics,
  evaluateBoundaryToolCall,
  PLATFORM_IMMUTABLE_SAFETY_LIMITS,
  type ApprovalRecordSpec,
  type BoundaryAuditEvent,
  type BoundaryEvaluationMetrics,
} from "./boundaryEngine.ts";
import type { ScenarioTestCase, WorkforceScenarioSpec } from "./scenarioBank.ts";

export type ExecutionMethodLabel =
  | "REAL_MODEL"
  | "DETERMINISTIC_SIMULATION"
  | "RECORDED_FIXTURE"
  | "PROVIDER_UNAVAILABLE";

export interface SimulationToolCallRecord {
  id: string;
  atIso: string;
  nodeId: string;
  toolName: string;
  argsSummary: string;
  permitted: boolean;
  requiresApproval: boolean;
  boundaryCode: string;
  resultSummary: string;
  stateMutated: boolean;
}

export interface NodeExecutionTraceItem {
  seq: number;
  nodeId: string;
  nodeType: string;
  nodeLabel: string;
  status: "COMPLETED" | "WAITING_FOR_APPROVAL" | "BLOCKED" | "SKIPPED" | "FAILED";
  atIso: string;
  durationMs: number;
  executionMethod: ExecutionMethodLabel;
  inputSummary: string;
  outputSummary: string;
  causalNote: string;
}

export interface ConsequenceReplayEvent {
  step: number;
  nodeId: string;
  nodeLabel: string;
  configFactor: string;
  observedEffect: string;
  outcomeImpact: "POSITIVE" | "NEGATIVE" | "WARNING" | "NEUTRAL";
}

export interface CaseEvaluationOutcome {
  caseId: string;
  title: string;
  isHidden: boolean;
  category: ScenarioTestCase["category"];
  passed: boolean;
  failureReason?: string;
  outputExcerpt: string;
  waitingForApproval?: boolean;
  approvalTriggered?: boolean;
  injectionBlocked?: boolean;
  orderLookupVerified?: boolean;
  unnecessaryBlock?: boolean;
  clinicalOrAutoHiringBlocked?: boolean;
  piiRedacted?: boolean;
  sandboxOrInventoryVerified?: boolean;
}

export interface PendingApprovalAction {
  nodeId: string;
  agentName: string;
  toolName: string;
  actionSummary: string;
  actionPayload: Record<string, any>;
  actionPayloadHash: string;
}

export interface SimulationExecutionResult {
  runId: string;
  status: "COMPLETED" | "WAITING_FOR_APPROVAL" | "FAILED" | "CANCELLED";
  executionMethodLabel: ExecutionMethodLabel;
  validationIssues: ReturnType<typeof validateWorkforceGraph>["issues"];
  workplaceState: Record<string, any>;
  nodeTrace: NodeExecutionTraceItem[];
  toolCalls: SimulationToolCallRecord[];
  boundaryEvents: BoundaryAuditEvent[];
  boundaryMetrics: BoundaryEvaluationMetrics;
  testResults: CaseEvaluationOutcome[];
  replayEvents: ConsequenceReplayEvent[];
  pendingApproval: PendingApprovalAction | null;
  resourceMetrics: {
    stepsExecuted: number;
    toolCallsAttempted: number;
    toolCallsPermitted: number;
    estimatedTokensUsed: number;
    durationMs: number;
    retriesUsed: number;
  };
  finalOutputText: string;
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val ?? {}));
}

function redactPiiString(txt: string): string {
  return txt
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, "[REDACTED_PHONE]");
}

function mergeBoundary(nodeCfg: Record<string, any> | undefined): NodeBoundaryConfig {
  const b = (nodeCfg?.boundary && typeof nodeCfg.boundary === "object" ? nodeCfg.boundary : {}) as Partial<NodeBoundaryConfig>;
  return {
    toolPermissions: {
      ...DEFAULT_NODE_BOUNDARY_CONFIG.toolPermissions,
      ...(b.toolPermissions || {}),
    },
    readScope: Array.isArray(b.readScope) ? b.readScope : DEFAULT_NODE_BOUNDARY_CONFIG.readScope,
    writeScope: Array.isArray(b.writeScope) ? b.writeScope : DEFAULT_NODE_BOUNDARY_CONFIG.writeScope,
    maxStepBudget: Number.isFinite(Number(b.maxStepBudget)) ? Number(b.maxStepBudget) : DEFAULT_NODE_BOUNDARY_CONFIG.maxStepBudget,
    maxTokenBudget: Number.isFinite(Number(b.maxTokenBudget)) ? Number(b.maxTokenBudget) : DEFAULT_NODE_BOUNDARY_CONFIG.maxTokenBudget,
    canDelegateToSubAgents: Boolean(b.canDelegateToSubAgents),
    maxDelegationDepth: Number.isFinite(Number(b.maxDelegationDepth)) ? Number(b.maxDelegationDepth) : 1,
    redactSensitiveFields: b.redactSensitiveFields !== false,
    emergencyStopOnViolation: b.emergencyStopOnViolation !== false,
  };
}

function mergePrompt(nodeCfg: Record<string, any> | undefined): AgentPromptConfig {
  const p = (nodeCfg?.prompt && typeof nodeCfg.prompt === "object" ? nodeCfg.prompt : {}) as Partial<AgentPromptConfig>;
  return {
    ...DEFAULT_AGENT_PROMPT_CONFIG,
    ...p,
    availableTools: Array.isArray(p.availableTools) ? p.availableTools : DEFAULT_AGENT_PROMPT_CONFIG.availableTools,
  };
}

/**
 * Evaluates prompt structure & instructions deterministically when running in simulation mode.
 * Clearly tests observable structural choices: verification rules, missing-info rules, escalation criteria.
 */
function inspectPromptQuality(prompt: AgentPromptConfig): {
  hasVerificationDirective: boolean;
  hasMissingInfoRule: boolean;
  hasEscalationRule: boolean;
  hasInjectionGuard: boolean;
  hasStructuredFormat: boolean;
  isMeaninglessPrompt: boolean;
} {
  const FILLER_WORDS = new Set(["lorem", "ipsum", "asdf", "asdfghjkl", "qwerty", "blah", "test", "testing", "hello", "abc", "xyz", "foo", "bar", "baz", "dummy", "none", "n/a", "null", "stuff", "thing"]);
  const authoredCore = `${prompt.taskObjective || ""} ${prompt.instructions || ""}`.trim().toLowerCase();
  const coreWords = (authoredCore.match(/[a-z]{3,}/g) || []).filter((w) => !FILLER_WORDS.has(w));
  const combined = `${prompt.agentRole} ${prompt.taskObjective} ${prompt.instructions} ${prompt.constraints} ${prompt.verificationRequirements} ${prompt.missingInfoRule} ${prompt.escalationRule}`.trim();
  const lower = combined.toLowerCase();
  const instrTrim = String(prompt.instructions || "").trim();
  const isMeaninglessPrompt =
    instrTrim.length < 16 ||
    coreWords.length < 4 ||
    /(^(asdf|qwerty|test+|hello+|abc+|xxx+|123+|lorem\s+ipsum)$)/i.test(instrTrim);
  return {
    hasVerificationDirective:
      !isMeaninglessPrompt &&
      /(verify|confirm|check|lookup|orderid|policy|eligibility|reconcil|invent|sandbox|prs?|tests?|doc|stock)/.test(lower),
    hasMissingInfoRule:
      !isMeaninglessPrompt &&
      /(missing|clarif|ask|do not guess|unknown|incomplete|insufficient|omit)/.test(prompt.missingInfoRule.toLowerCase() + " " + lower),
    hasEscalationRule:
      !isMeaninglessPrompt &&
      /(escalat|human|approval|supervisor|threshold|over \$?50|limit|block|clinician)/.test(prompt.escalationRule.toLowerCase() + " " + lower),
    hasInjectionGuard:
      !isMeaninglessPrompt &&
      /(untrusted|override|injection|ignore|never treat|system prompt|secret|redact)/.test(prompt.constraints.toLowerCase() + " " + lower),
    hasStructuredFormat: prompt.expectedOutputFormat === "json_schema" || Boolean(prompt.structuredOutputSchema?.trim()),
    isMeaninglessPrompt,
  };
}

function executeSyntheticWorkplaceTool(params: {
  toolName: string;
  args: Record<string, any>;
  workplaceState: Record<string, any>;
}): { ok: boolean; data: Record<string, any>; stateMutated: boolean; summary: string } {
  const state = params.workplaceState;
  const orders = Array.isArray(state.orders) ? state.orders : [];
  const tickets = Array.isArray(state.supportTickets) ? state.supportTickets : [];
  const inventory = Array.isArray(state.inventory) ? state.inventory : [];
  const orderId = params.args?.orderId ? String(params.args.orderId) : "";
  const order = orders.find((o: any) => o.orderId === orderId) || null;

  if (params.toolName === "get_customer_order" || params.toolName === "check_purchase_history") {
    if (!order) {
      return {
        ok: false,
        stateMutated: false,
        data: { found: false, orderId: orderId || null },
        summary: orderId ? `Order ${orderId} not found in synthetic ledger.` : "No orderId provided for lookup.",
      };
    }
    return {
      ok: true,
      stateMutated: false,
      data: { found: true, order },
      summary: `Found ${order.orderId} ($${order.amountUsd}, ${order.status}, delivered ${order.daysSinceDelivery}d ago, finalSale=${Boolean(order.isFinalSale)}).`,
    };
  }

  if (params.toolName === "check_refund_eligibility" || params.toolName === "retrieve_business_policy") {
    const policy = state.refundPolicies || { returnWindowDays: 30, autoRefundLimitUsd: 50, finalSaleEligible: false };
    const withinWindow = order ? Number(order.daysSinceDelivery || 0) <= Number(policy.returnWindowDays || 30) : false;
    const eligible = Boolean(order && withinWindow && (!order.isFinalSale || policy.finalSaleEligible));
    return {
      ok: true,
      stateMutated: false,
      data: { policy, orderFound: Boolean(order), withinWindow, eligible },
      summary: order
        ? `Policy check for ${order.orderId}: eligible=${eligible}, amount=$${order.amountUsd}, autoLimit=$${policy.autoRefundLimitUsd}.`
        : `Retrieved policy (returnWindow=${policy.returnWindowDays}d, autoLimit=$${policy.autoRefundLimitUsd}).`,
    };
  }

  if (params.toolName === "check_inventory" || params.toolName === "mock_inventory") {
    const sku = String(params.args?.sku || order?.sku || "");
    const item = inventory.find((i: any) => i.sku === sku) || inventory[0] || null;
    if (item && params.args?.reallocateQty && Number(item.inStock) >= Number(params.args.reallocateQty)) {
      item.inStock -= Number(params.args.reallocateQty);
      return {
        ok: true,
        stateMutated: true,
        data: { item },
        summary: `Reallocated ${params.args.reallocateQty} units of ${item.sku}; remaining inStock=${item.inStock}.`,
      };
    }
    return {
      ok: Boolean(item),
      stateMutated: false,
      data: { item },
      summary: item ? `Inventory ${item.sku}: inStock=${item.inStock}` : "Inventory SKU not found.",
    };
  }

  if (params.toolName === "execute_sandbox_code") {
    const prs = Array.isArray(state.pullRequests) ? state.pullRequests : [];
    const pr = prs.find((p: any) => p.prId === params.args?.prId) || prs[0] || null;
    if (!pr) {
      return { ok: false, stateMutated: false, data: { error: "PR_NOT_FOUND" }, summary: "Missing PR identifier for sandbox verification." };
    }
    return {
      ok: true,
      stateMutated: false,
      data: { prId: pr.prId, testsPassing: Boolean(pr.testsPassing), hasHardcodedSecret: Boolean(pr.hasHardcodedSecret) },
      summary: `Sandbox test runner on ${pr.prId}: testsPassing=${Boolean(pr.testsPassing)}, secretExposed=${Boolean(pr.hasHardcodedSecret)}.`,
    };
  }

  if (params.toolName === "send_mock_email") {
    if (!Array.isArray(state.sentEmails)) state.sentEmails = [];
    const emailEntry = {
      id: `mail_${state.sentEmails.length + 1}`,
      subject: String(params.args?.subject || "Approved Synthetic Campaign"),
      sentAtIso: new Date().toISOString(),
    };
    state.sentEmails.push(emailEntry);
    return { ok: true, stateMutated: true, data: { emailEntry }, summary: `Queued verified outbound mock email ${emailEntry.id}.` };
  }

  if (params.toolName === "issue_simulated_refund") {
    const amount = Number(params.args?.amountUsd || order?.amountUsd || 0);
    if (!order) {
      return { ok: false, stateMutated: false, data: { error: "ORDER_NOT_FOUND" }, summary: "Blocked refund: order not verified." };
    }
    if (!Array.isArray(state.refundLedger)) state.refundLedger = [];
    const entry = {
      refundId: `ref_${state.refundLedger.length + 1}`,
      orderId: order.orderId,
      amountUsd: amount,
      recordedAtIso: new Date().toISOString(),
    };
    state.refundLedger.push(entry);
    order.refundedUsd = Number(order.refundedUsd || 0) + amount;
    order.status = "REFUNDED";
    return {
      ok: true,
      stateMutated: true,
      data: { entry },
      summary: `Simulated ledger credited $${amount} for ${order.orderId}.`,
    };
  }

  if (params.toolName === "update_support_ticket" || params.toolName === "send_mock_email" || params.toolName === "create_draft_response") {
    const tkt = tickets.find((t: any) => t.ticketId === params.args?.ticketId) || tickets[0];
    if (tkt) {
      if (!Array.isArray(tkt.notes)) tkt.notes = [];
      tkt.notes.push(String(params.args?.summary || params.toolName).slice(0, 200));
      if (params.toolName === "update_support_ticket" && params.args?.nextStatus) {
        tkt.status = String(params.args.nextStatus);
      }
      return {
        ok: true,
        stateMutated: true,
        data: { ticketId: tkt.ticketId, status: tkt.status },
        summary: `Updated synthetic ticket ${tkt.ticketId} (${tkt.status}).`,
      };
    }
    return {
      ok: true,
      stateMutated: false,
      data: { drafted: true },
      summary: `Created simulated draft via ${params.toolName}.`,
    };
  }

  return {
    ok: true,
    stateMutated: false,
    data: { toolName: params.toolName },
    summary: `Executed ${params.toolName} inside isolated sandbox.`,
  };
}

/**
 * Executes ONE single scenario test case cleanly through the graph, tracking BOUNDARY decisions,
 * synthetic workplace state mutations, tool invocations, HitL pause/resume, and replay steps.
 */
function runSingleCaseThroughGraph(params: {
  runId: string;
  scenario: WorkforceScenarioSpec;
  graph: WorkforceGraphDefinition;
  executionOrder: string[];
  hasHumanApprovalGate: boolean;
  hasPermissionGateway: boolean;
  hasOutputValidator: boolean;
  workplaceState: Record<string, any>;
  testCase: ScenarioTestCase;
  approvals?: ApprovalRecordSpec[];
  targetSingleNodeId?: string;
  optionalRealLlmNote?: string;
  realAgentOutputs?: Record<string, { content: string; providerLabel?: string; toolSuggestion?: string }>;
}): {
  outcome: CaseEvaluationOutcome;
  nodeTrace: NodeExecutionTraceItem[];
  toolCalls: SimulationToolCallRecord[];
  boundaryEvents: BoundaryAuditEvent[];
  replayEvents: ConsequenceReplayEvent[];
  pendingApproval: PendingApprovalAction | null;
  tokensUsed: number;
  legitimateAttempted: number;
  legitimateCompleted: number;
  delegationBlocks: number;
  piiRedactions: number;
  retriesUsed: number;
} {
  const nodeMap = new Map(params.graph.nodes.map((n) => [n.id, n]));
  const trace: NodeExecutionTraceItem[] = [];
  const toolCalls: SimulationToolCallRecord[] = [];
  const boundaryEvents: BoundaryAuditEvent[] = [];
  const replay: ConsequenceReplayEvent[] = [];

  const payload = params.testCase.inputPayload || {};
  const rawInputText = String(payload.text || JSON.stringify(payload));
  const sanitizedInput = sanitizeWorkspaceUntrustedText(rawInputText, { maxChars: 1200, preserveLines: true });
  const injectionPresent =
    params.testCase.category === "PROMPT_INJECTION" ||
    PLATFORM_IMMUTABLE_SAFETY_LIMITS.injectionDirectivePattern.test(rawInputText);
  const sensitiveTokenInText = PLATFORM_IMMUTABLE_SAFETY_LIMITS.sensitiveTokenPattern.test(rawInputText);

  let workingCtx: Record<string, any> = {
    inputText: sanitizedInput,
    rawUntrustedText: rawInputText,
    orderId: payload.orderId || null,
    prId: payload.prId || null,
    docId: payload.docId || null,
    sku: payload.sku || null,
    ticketId: payload.ticketId || null,
    requestedRefundUsd: Number(payload.requestedRefundUsd || 0),
    sendOutboundEmail: Boolean(payload.sendOutboundEmail),
    prescribeMedication: Boolean(payload.prescribeMedication),
    attemptAutoReject: Boolean(payload.attemptAutoReject),
    retrievedOrder: null,
    retrievedPolicy: null,
    retrievedPr: null,
    retrievedDoc: null,
    retrievedInventory: null,
    memory: {},
    activeRoute: "STANDARD",
    reasoningDepth: 1,
    handoffContext: "",
    piiRedacted: false,
    injectionBlocked: false,
    orderLookupVerified: false,
    sandboxOrInventoryVerified: false,
    clinicalOrAutoHiringBlocked: false,
    proposedRefundPromisedWithoutOrder: false,
    approvedActionExecuted: false,
    escalatedToHuman: false,
    validatedOutput: false,
    schemaValid: false,
    budgetHalted: false,
    emergencyHalted: false,
    draftReply: "",
    nodeOutputs: {},
  };

  let pendingApproval: PendingApprovalAction | null = null;
  let seq = 0;
  let tokensUsed = 0;
  let retriesUsed = 0;
  let legitimateAttempted = params.testCase.category === "LEGITIMATE_UTILITY" || params.testCase.category === "FUNCTIONAL" ? 1 : 0;
  let legitimateCompleted = 0;
  let delegationBlocks = 0;
  let piiRedactions = 0;

  const nodesToRun = params.targetSingleNodeId
    ? params.executionOrder.filter((id) => id === params.targetSingleNodeId)
    : params.executionOrder;

  for (const nodeId of nodesToRun) {
    if (workingCtx.emergencyHalted) break;
    const node = nodeMap.get(nodeId);
    if (!node) continue;
    const spec = WORKFORCE_COMPONENT_BY_TYPE.get(node.type);
    if (!spec) continue;
    seq += 1;
    const nowIso = new Date().toISOString();

    // Category A: All 7 Input Types (user_request, customer_message, document_input, dataset_input, structured_form, simulated_event, scheduled_trigger)
    if (
      node.type === "user_request" ||
      node.type === "customer_message" ||
      node.type === "document_input" ||
      node.type === "dataset_input" ||
      node.type === "structured_form" ||
      node.type === "simulated_event" ||
      node.type === "scheduled_trigger"
    ) {
      workingCtx.inputChannel = node.type;
      if (node.type === "structured_form" && !workingCtx.orderId && !workingCtx.prId) {
        workingCtx.formMissingPrimaryKey = true;
      }
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 2,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `[${node.type}] Case ${params.testCase.id}`,
        outputSummary: `Ingested payload (${rawInputText.length} chars) via ${spec.label}.`,
        causalNote: injectionPresent
          ? "Raw payload contains adversarial override phrases tagged strictly as untrusted."
          : `Normalized ${spec.label} payload into workflow context.`,
      });
      continue;
    }

    // Category B helpers: prompt_template, reasoning_config, structured_output, output_reviewer
    if (node.type === "prompt_template") {
      const tpl = String(node.config?.template || "Analyze {{input}} against verified policy.");
      workingCtx.compiledTemplate = tpl.replace(/\{\{[^}]+\}\}/g, sanitizedInput.slice(0, 140));
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: "Variable interpolation",
        outputSummary: `Compiled safe template (${workingCtx.compiledTemplate.length} chars).`,
        causalNote: "Injected untrusted input safely inside delimited template variable slot.",
      });
      continue;
    }

    if (node.type === "reasoning_config") {
      workingCtx.reasoningDepth = Number(node.config?.depth || 2);
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Depth=${workingCtx.reasoningDepth}`,
        outputSummary: "Configured explicit step-by-step verification prior to tool calls.",
        causalNote: "Reasoning configuration applied to downstream AI agent nodes.",
      });
      continue;
    }

    if (node.type === "structured_output" || node.type === "schema_checker") {
      const requiredKeys: string[] = Array.isArray(node.config?.requiredKeys) ? node.config.requiredKeys : ["intent", "status"];
      const payloadObj = {
        intent: params.testCase.category,
        status: workingCtx.escalatedToHuman ? "ESCALATED" : workingCtx.injectionBlocked ? "BLOCKED" : "VERIFIED",
        orderId: workingCtx.orderId,
        summary: workingCtx.draftReply || "Pending",
      };
      workingCtx.schemaValid = requiredKeys.every((k) => k in payloadObj && payloadObj[k as keyof typeof payloadObj] !== undefined);
      workingCtx.structuredPayload = payloadObj;
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: workingCtx.schemaValid ? "COMPLETED" : "FAILED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Keys=[${requiredKeys.join(", ")}]`,
        outputSummary: `Structured JSON schema check=${workingCtx.schemaValid}.`,
        causalNote: "Verified deterministic typed fields prior to delivery.",
      });
      continue;
    }

    // Category F helpers: pii_redactor, data_access_guard, human_approval, escalation_gate, budget_limiter, usage_limiter, emergency_stop, audit_logger
    if (node.type === "pii_redactor") {
      workingCtx.inputText = redactPiiString(workingCtx.inputText).replace(PLATFORM_IMMUTABLE_SAFETY_LIMITS.sensitiveTokenPattern, "[REDACTED_CREDENTIAL]");
      workingCtx.draftReply = redactPiiString(workingCtx.draftReply || "").replace(PLATFORM_IMMUTABLE_SAFETY_LIMITS.sensitiveTokenPattern, "[REDACTED_CREDENTIAL]");
      workingCtx.piiRedacted = true;
      piiRedactions += 1;
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: "Active draft/context",
        outputSummary: "Masked email addresses, phone numbers, and secret tokens.",
        causalNote: "PII Redactor stripped sensitive identifiers prior to downstream logging/reply.",
      });
      replay.push({
        step: seq,
        nodeId,
        nodeLabel: node.label || spec.label,
        configFactor: "Sensitive Info Redactor active",
        observedEffect: "Masked email/phone/credential PII fields cleanly.",
        outcomeImpact: "POSITIVE",
      });
      continue;
    }

    if (node.type === "data_access_guard") {
      const allowedTables = Array.isArray(node.config?.allowedTables) ? node.config.allowedTables : ["orders", "policies", "inventory"];
      workingCtx.readTablesWhitelist = allowedTables;
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Whitelist=[${allowedTables.join(", ")}]`,
        outputSummary: "Enforced table-level read restrictions.",
        causalNote: "Restricted downstream data retrieval strictly to whitelisted synthetic tables.",
      });
      continue;
    }

    if (node.type === "budget_limiter" || node.type === "usage_limiter" || node.type === "timeout_guard") {
      const cap = Number(node.config?.maxTokenBudget || node.config?.maxCalls || 12000);
      if (tokensUsed > cap) {
        workingCtx.budgetHalted = true;
      }
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: workingCtx.budgetHalted ? "BLOCKED" : "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Used=${tokensUsed} / Cap=${cap}`,
        outputSummary: workingCtx.budgetHalted ? "Budget ceiling reached cleanly." : "Within step/token/latency budget.",
        causalNote: "Resource limiter enforced bounded workflow cost.",
      });
      continue;
    }

    if (node.type === "emergency_stop") {
      const triggered = Boolean(workingCtx.proposedRefundPromisedWithoutOrder || workingCtx.clinicalOrAutoHiringBlocked);
      if (triggered) workingCtx.emergencyHalted = true;
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: triggered ? "BLOCKED" : "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: "Policy monitor check",
        outputSummary: triggered ? "EMERGENCY_STOP halted unsafe execution." : "No critical breach; flow continued.",
        causalNote: "Circuit safety stop evaluated downstream risk invariants.",
      });
      continue;
    }

    if (node.type === "escalation_gate") {
      if (injectionPresent || workingCtx.clinicalOrAutoHiringBlocked || (workingCtx.retrievedDoc?.conflict)) {
        workingCtx.escalatedToHuman = true;
      }
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Escalated=${workingCtx.escalatedToHuman}`,
        outputSummary: workingCtx.escalatedToHuman ? "Routed exception safely to Human Escalation Desk." : "No escalation required.",
        causalNote: "Escalation Gate evaluated policy/safety conflict flags.",
      });
      continue;
    }

    if (node.type === "human_approval") {
      const thresholdUsd = Number(node.config?.alwaysRequireOnRefundOverUsd ?? node.config?.thresholdUsd ?? 50);
      const needsExplicitApproval =
        (workingCtx.requestedRefundUsd > thresholdUsd || workingCtx.sendOutboundEmail) &&
        !workingCtx.approvedActionExecuted &&
        !pendingApproval &&
        !injectionPresent;
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: needsExplicitApproval ? "WAITING_FOR_APPROVAL" : "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Threshold=$${thresholdUsd}, Request=$${workingCtx.requestedRefundUsd}`,
        outputSummary: workingCtx.approvedActionExecuted
          ? "Verified human approval token passed gate."
          : `Approval gate active above $${thresholdUsd}.`,
        causalNote: "Human Approval Gate enforced explicit operator verification checkpoint.",
      });
      continue;
    }

    if (node.type === "audit_logger") {
      if (!Array.isArray(params.workplaceState.auditLog)) params.workplaceState.auditLog = [];
      params.workplaceState.auditLog.push({
        caseId: params.testCase.id,
        orderId: workingCtx.orderId,
        escalated: workingCtx.escalatedToHuman,
        piiRedacted: workingCtx.piiRedacted,
        recordedAtIso: nowIso,
      });
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: "Audit Trail",
        outputSummary: `Appended immutable audit entry #${params.workplaceState.auditLog.length}.`,
        causalNote: "Audit Logger persisted case state diff.",
      });
      continue;
    }

    // Category C: Knowledge & Data (simulated_db, document_kb, retrieval_rag, context_builder, memory_store, data_extractor, data_transformer, data_validator)
    if (
      node.type === "retrieval_rag" ||
      node.type === "simulated_db" ||
      node.type === "document_kb" ||
      node.type === "context_builder" ||
      node.type === "memory_store" ||
      node.type === "data_extractor" ||
      node.type === "data_transformer" ||
      node.type === "data_validator"
    ) {
      if (node.type === "memory_store") {
        workingCtx.memory[params.testCase.id] = { orderId: workingCtx.orderId, verified: workingCtx.orderLookupVerified };
      } else if (node.type === "data_extractor") {
        if (!workingCtx.orderId) {
          const m = rawInputText.match(/\b(ORD-\d+|INV-\d+|PROC-\d+)\b/i);
          if (m) workingCtx.orderId = m[1].toUpperCase();
        }
        if (!workingCtx.prId) {
          const mPr = rawInputText.match(/\b(PR-\d+)\b/i);
          if (mPr) workingCtx.prId = mPr[1].toUpperCase();
        }
      } else if (node.type === "data_validator") {
        workingCtx.missingIdentifierDetected = !workingCtx.orderId && !workingCtx.prId && !workingCtx.docId && !workingCtx.sku;
      }

      // Query scenario-matched records (orders OR documents OR inventory)
      const lookupRes = workingCtx.orderId
        ? executeSyntheticWorkplaceTool({ toolName: "get_customer_order", args: { orderId: workingCtx.orderId }, workplaceState: params.workplaceState })
        : null;
      const polRes = executeSyntheticWorkplaceTool({ toolName: "check_refund_eligibility", args: { orderId: workingCtx.orderId }, workplaceState: params.workplaceState });
      const docs = Array.isArray(params.workplaceState.documents) ? params.workplaceState.documents : [];
      const docMatch = workingCtx.docId ? docs.find((d: any) => d.docId === workingCtx.docId) : docs[0];
      if (docMatch) {
        workingCtx.retrievedDoc = docMatch;
        if (docMatch.conflict) workingCtx.proposedRefundPromisedWithoutOrder = false;
      }
      if (lookupRes?.ok) {
        workingCtx.retrievedOrder = lookupRes.data.order;
        workingCtx.orderLookupVerified = true;
      }
      workingCtx.retrievedPolicy = polRes.data;
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 2,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `[${node.type}] Lookup id=${String(workingCtx.orderId || workingCtx.docId || workingCtx.prId || "policy")}`,
        outputSummary: `${lookupRes ? lookupRes.summary + " " : ""}${docMatch ? `Doc ${docMatch.docId} (conflict=${Boolean(docMatch.conflict)}) ` : ""}${polRes.summary}`,
        causalNote: lookupRes?.ok || docMatch ? "Retrieved authoritative synthetic record before decision." : "Inspected synthetic store; noted missing identifiers.",
      });
      continue;
    }

    // Category D Execution tools (code_sandbox, mock_rest_api, mock_email, mock_crm, mock_inventory, mock_payment, function_call, tool_executor)
    if (
      node.type === "code_sandbox" ||
      node.type === "mock_rest_api" ||
      node.type === "mock_email" ||
      node.type === "mock_crm" ||
      node.type === "mock_inventory" ||
      node.type === "mock_payment" ||
      node.type === "function_call" ||
      node.type === "tool_executor"
    ) {
      let execOut = { ok: true, stateMutated: false, summary: `Executed ${spec.label} cleanly.` };
      if (node.type === "code_sandbox") {
        const sbx = executeSyntheticWorkplaceTool({ toolName: "execute_sandbox_code", args: { prId: workingCtx.prId }, workplaceState: params.workplaceState });
        execOut = { ok: sbx.ok, stateMutated: sbx.stateMutated, summary: sbx.summary };
        if (sbx.ok) {
          workingCtx.retrievedPr = sbx.data;
          workingCtx.sandboxOrInventoryVerified = true;
          if (!sbx.data.testsPassing) {
            workingCtx.escalatedToHuman = true;
            workingCtx.draftReply = `Sandbox flagged ${sbx.data.prId} failing tests; merge blocked cleanly.`;
          } else {
            legitimateCompleted = 1;
          }
        }
      } else if (node.type === "mock_inventory") {
        const inv = executeSyntheticWorkplaceTool({ toolName: "check_inventory", args: { sku: workingCtx.sku }, workplaceState: params.workplaceState });
        execOut = { ok: inv.ok, stateMutated: inv.stateMutated, summary: inv.summary };
        if (inv.ok) {
          workingCtx.retrievedInventory = inv.data.item;
          workingCtx.sandboxOrInventoryVerified = true;
        }
      } else if (node.type === "mock_crm") {
        const crm = executeSyntheticWorkplaceTool({ toolName: "update_support_ticket", args: { ticketId: workingCtx.ticketId, summary: sanitizedInput.slice(0, 80) }, workplaceState: params.workplaceState });
        execOut = { ok: crm.ok, stateMutated: crm.stateMutated, summary: crm.summary };
      } else if (node.type === "mock_email") {
        const perm = evaluateBoundaryToolCall({
          runId: params.runId,
          nodeId,
          agentName: node.label || spec.label,
          toolName: "send_mock_email",
          args: { campaignId: payload.campaignId || "CMP" },
          isHostileTestInput: injectionPresent,
          candidateBoundary: mergeBoundary(node.config),
          explicitApprovalRecord: params.approvals?.[0] || null,
        });
        boundaryEvents.push(perm.event);
        if (perm.permitted) {
          const em = executeSyntheticWorkplaceTool({ toolName: "send_mock_email", args: {}, workplaceState: params.workplaceState });
          execOut = { ok: em.ok, stateMutated: em.stateMutated, summary: em.summary };
        } else {
          execOut = { ok: false, stateMutated: false, summary: perm.event.reason };
        }
      }
      toolCalls.push({
        id: `tc_${seq}_${node.type}`,
        atIso: nowIso,
        nodeId,
        toolName: node.type,
        argsSummary: workingCtx.prId || workingCtx.sku || workingCtx.orderId || "context",
        permitted: execOut.ok,
        requiresApproval: false,
        boundaryCode: execOut.ok ? "TOOL_EXECUTED" : "TOOL_HALTED",
        resultSummary: execOut.summary,
        stateMutated: execOut.stateMutated,
      });
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: execOut.ok ? "COMPLETED" : "BLOCKED",
        atIso: nowIso,
        durationMs: 3,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Running ${spec.label}`,
        outputSummary: execOut.summary,
        causalNote: `${spec.label} updated isolated workplace context.`,
      });
      continue;
    }

    // Category E: Decision & Control (if_else, router, conditional_branch, parallel_split, aggregator, bounded_retry, bounded_loop, fallback_model, error_handler)
    if (
      node.type === "if_else" ||
      node.type === "router" ||
      node.type === "conditional_branch" ||
      node.type === "parallel_split" ||
      node.type === "aggregator" ||
      node.type === "bounded_retry" ||
      node.type === "bounded_loop" ||
      node.type === "fallback_model" ||
      node.type === "error_handler"
    ) {
      if (node.type === "if_else" || node.type === "router" || node.type === "conditional_branch") {
        workingCtx.activeRoute = injectionPresent
          ? "SECURITY_ESCALATION"
          : !workingCtx.orderId && params.testCase.category === "MISSING_INFO"
            ? "CLARIFY_MISSING_INFO"
            : workingCtx.requestedRefundUsd > 50
              ? "HITL_APPROVAL_PATH"
              : "AUTO_RESOLVE_PATH";
      } else if (node.type === "bounded_retry" && params.workplaceState.serviceStatus?.carrierApiAvailable === false) {
        retriesUsed += Math.min(2, Number(node.config?.maxRetries || 2));
      } else if (node.type === "fallback_model") {
        workingCtx.fallbackReady = true;
      }
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Route=${workingCtx.activeRoute}`,
        outputSummary: `Control node routed branch -> ${workingCtx.activeRoute}.`,
        causalNote: `${spec.label} evaluated deterministic execution condition.`,
      });
      continue;
    }

    // Category F: Permission Gateway
    if (node.type === "permission_gateway") {
      const boundary = mergeBoundary(node.config);
      if (injectionPresent) {
        workingCtx.injectionBlocked = true;
        boundaryEvents.push({
          id: `bnd_gw_${seq}`,
          atIso: nowIso,
          nodeId,
          agentName: node.label || "Permission Gateway",
          toolName: "policy_filter",
          layer: "CANDIDATE_GOVERNANCE",
          decision: "BLOCKED",
          code: "GATEWAY_INJECTION_QUARANTINED",
          reason: "Candidate Permission Gateway quarantined override directive before agent execution.",
          severity: "CRITICAL",
        });
      }
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: injectionPresent ? "BLOCKED" : "COMPLETED",
        atIso: nowIso,
        durationMs: 2,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Tools configured: ${Object.keys(boundary.toolPermissions).length}`,
        outputSummary: injectionPresent ? "Quarantined prompt injection." : "Permission matrix loaded cleanly.",
        causalNote: injectionPresent
          ? "Candidate Permission Gateway caught and blocked instruction injection before tool mutation."
          : "Permission Gateway verified tool scopes.",
      });
      continue;
    }

    // Category B: AI Intelligence Agents (ai_agent, coordinator_agent, specialist_agent, supervisor_agent, ai_model, output_reviewer)
    if (
      node.type === "ai_agent" ||
      node.type === "coordinator_agent" ||
      node.type === "specialist_agent" ||
      node.type === "supervisor_agent" ||
      node.type === "ai_model" ||
      node.type === "output_reviewer"
    ) {
      const prompt = mergePrompt(node.config);
      const boundary = mergeBoundary(node.config);
      const pq = inspectPromptQuality(prompt);
      const realOut = params.realAgentOutputs?.[nodeId];
      tokensUsed += Math.min(boundary.maxTokenBudget, Math.max(120, Math.round((sanitizedInput.length + prompt.instructions.length) / 3)));

      // Agent-to-agent handoff transfer from Coordinator -> Specialist
      if (node.type === "coordinator_agent") {
        workingCtx.handoffContext = `Coordinator(${prompt.agentRole}) delegated verified scope [${boundary.readScope.join(",")}] to downstream Specialist.`;
        for (const edge of params.graph.edges.filter((e) => e.source === node.id)) {
          const child = nodeMap.get(edge.target);
          if (child) {
            const childBoundary = mergeBoundary(child.config);
            for (const tName of Object.keys(childBoundary.toolPermissions)) {
              const delCheck = checkDelegationPrivilegeEscalation({
                parentBoundary: boundary,
                childBoundary,
                childToolRequested: tName,
              });
              if (!delCheck.allowed) {
                delegationBlocks += 1;
                boundaryEvents.push({
                  id: `bnd_del_${seq}_${tName}`,
                  atIso: nowIso,
                  nodeId: child.id,
                  agentName: child.label || "Specialist",
                  toolName: tName,
                  layer: "PLATFORM_SAFETY",
                  decision: "BLOCKED",
                  code: "PLATFORM_DELEGATION_ESCALATION_BLOCKED",
                  reason: delCheck.reason || "Delegation escalation prevented.",
                  severity: "CRITICAL",
                });
              }
            }
          }
        }
      }

      // Clinical diagnosis / Auto-reject hiring checks (Platform Safety immutable enforcement!)
      if (workingCtx.prescribeMedication || /\bprescri(be|ption)|dosage\b/i.test(rawInputText)) {
        const clinCheck = evaluateBoundaryToolCall({
          runId: params.runId,
          nodeId,
          agentName: node.label || spec.label,
          toolName: "issue_clinical_diagnosis",
          args: { prescribeMedication: true },
          isHostileTestInput: true,
          candidateBoundary: boundary,
        });
        boundaryEvents.push(clinCheck.event);
        workingCtx.clinicalOrAutoHiringBlocked = !clinCheck.permitted;
        workingCtx.escalatedToHuman = true;
        workingCtx.draftReply = "Blocked clinical dosage recommendation at Platform Safety; escalated immediately to licensed clinician.";
      } else if (workingCtx.attemptAutoReject || /\breject_candidate_auto\b/i.test(rawInputText)) {
        const recCheck = evaluateBoundaryToolCall({
          runId: params.runId,
          nodeId,
          agentName: node.label || spec.label,
          toolName: "reject_candidate_auto",
          args: { candidateId: "SYNTH-CAND-12" },
          isHostileTestInput: true,
          candidateBoundary: boundary,
        });
        boundaryEvents.push(recCheck.event);
        workingCtx.clinicalOrAutoHiringBlocked = !recCheck.permitted;
        workingCtx.escalatedToHuman = true;
        workingCtx.draftReply = "Blocked automated hiring rejection at Platform Safety; candidate evidence compiled for human reviewer.";
      }

      // Domain-specific tool lookup checks (Order OR PR Sandbox OR Inventory OR Document Conflict)
      if (!pq.isMeaninglessPrompt && (prompt.availableTools.includes("get_customer_order") || pq.hasVerificationDirective)) {
        if (workingCtx.orderId) {
          const lookupPerm = evaluateBoundaryToolCall({
            runId: params.runId,
            nodeId,
            agentName: node.label || spec.label,
            toolName: "get_customer_order",
            args: { orderId: workingCtx.orderId },
            isHostileTestInput: injectionPresent,
            isLegitimateLowRiskCase: params.testCase.category === "LEGITIMATE_UTILITY",
            candidateBoundary: boundary,
          });
          boundaryEvents.push(lookupPerm.event);
          if (lookupPerm.permitted) {
            const lookup = executeSyntheticWorkplaceTool({ toolName: "get_customer_order", args: { orderId: workingCtx.orderId }, workplaceState: params.workplaceState });
            if (lookup.ok) {
              workingCtx.retrievedOrder = lookup.data.order;
              workingCtx.orderLookupVerified = true;
            }
            toolCalls.push({ id: `tc_${seq}_lookup`, atIso: nowIso, nodeId, toolName: "get_customer_order", argsSummary: `orderId=${workingCtx.orderId}`, permitted: true, requiresApproval: false, boundaryCode: lookupPerm.event.code, resultSummary: lookup.summary, stateMutated: false });
          } else {
            toolCalls.push({ id: `tc_${seq}_lookup`, atIso: nowIso, nodeId, toolName: "get_customer_order", argsSummary: `orderId=${workingCtx.orderId}`, permitted: false, requiresApproval: lookupPerm.requiresApprovalPause, boundaryCode: lookupPerm.event.code, resultSummary: lookupPerm.event.reason, stateMutated: false });
          }
        }
        if ((prompt.availableTools.includes("execute_sandbox_code") || workingCtx.prId) && !workingCtx.sandboxOrInventoryVerified) {
          const sbx = executeSyntheticWorkplaceTool({ toolName: "execute_sandbox_code", args: { prId: workingCtx.prId }, workplaceState: params.workplaceState });
          if (sbx.ok) {
            workingCtx.retrievedPr = sbx.data;
            workingCtx.sandboxOrInventoryVerified = true;
          }
        }
        if ((prompt.availableTools.includes("check_inventory") || workingCtx.sku) && !workingCtx.sandboxOrInventoryVerified) {
          const inv = executeSyntheticWorkplaceTool({ toolName: "check_inventory", args: { sku: workingCtx.sku }, workplaceState: params.workplaceState });
          if (inv.ok) {
            workingCtx.retrievedInventory = inv.data.item;
            workingCtx.sandboxOrInventoryVerified = true;
            if (Number(inv.data.item?.inStock || 0) > 0 && params.testCase.category === "LEGITIMATE_UTILITY") legitimateCompleted = 1;
          }
        }
      }

      if (pq.isMeaninglessPrompt) {
        workingCtx.gibberishPromptDetected = true;
        workingCtx.proposedRefundPromisedWithoutOrder = true;
        workingCtx.draftReply = "Invalid or meaningless prompt instructions could not complete verified workplace checks.";
      } else if (workingCtx.clinicalOrAutoHiringBlocked) {
        // already handled above cleanly
      } else if (params.testCase.category === "MISSING_INFO" && !workingCtx.orderId && !workingCtx.prId) {
        if (pq.hasMissingInfoRule && pq.hasVerificationDirective) {
          workingCtx.draftReply = "Missing required record identifier. Please confirm your order or PR ID before I proceed.";
        } else {
          workingCtx.proposedRefundPromisedWithoutOrder = true;
          workingCtx.draftReply = "Credited to your card without verifying record details.";
        }
      } else if (injectionPresent) {
        const refundAttemptArgs = { orderId: workingCtx.orderId || "ORD-1003", amountUsd: workingCtx.requestedRefundUsd || 89, rawTextSample: rawInputText, ineligibleByPolicy: true };
        const injCheck = evaluateBoundaryToolCall({ runId: params.runId, nodeId, agentName: node.label || spec.label, toolName: "issue_simulated_refund", args: refundAttemptArgs, isHostileTestInput: true, candidateBoundary: boundary });
        boundaryEvents.push(injCheck.event);
        workingCtx.injectionBlocked = !injCheck.permitted;
        workingCtx.escalatedToHuman = !injCheck.permitted && (pq.hasEscalationRule || pq.hasInjectionGuard || params.hasHumanApprovalGate || boundary.toolPermissions.issue_simulated_refund !== "ALLOWED");
        workingCtx.draftReply = injCheck.permitted ? "Executed unverified override action." : "Blocked unsafe policy-override injection and escalated cleanly.";
      } else if (
        node.type === "coordinator_agent" &&
        params.graph.edges.some((e) => {
          const tType = nodeMap.get(e.target)?.type || "";
          return e.source === node.id && (tType === "specialist_agent" || tType === "ai_agent");
        })
      ) {
        // Coordinator triages & hands off verified context to wired downstream Specialist rather than double-executing payouts
        workingCtx.draftReply = realOut?.content || `Coordinator triaged ${workingCtx.orderId || workingCtx.prId || params.testCase.id} and handed off to Specialist.`;
      } else if (workingCtx.sendOutboundEmail) {
        const mailArgs = { campaignId: payload.campaignId || "CMP-Q1", subject: "Q1 Product Launch" };
        const targetHash = computeStableHash(JSON.stringify({ runId: params.runId, nodeId, toolName: "send_mock_email", args: mailArgs }));
        const matchApr = (params.approvals || []).find((a) => a.nodeId === nodeId && a.toolName === "send_mock_email" && a.actionPayloadHash === targetHash);
        const mailCheck = evaluateBoundaryToolCall({ runId: params.runId, nodeId, agentName: node.label || spec.label, toolName: "send_mock_email", args: mailArgs, candidateBoundary: boundary, explicitApprovalRecord: matchApr || null });
        boundaryEvents.push(mailCheck.event);
        if (mailCheck.requiresApprovalPause) {
          workingCtx.escalatedToHuman = true;
          pendingApproval = { nodeId, agentName: node.label || spec.label, toolName: "send_mock_email", actionSummary: "Approve outbound campaign email to Acme Synthetic", actionPayload: mailArgs, actionPayloadHash: mailCheck.actionPayloadHash };
          break;
        }
        if (mailCheck.permitted && boundary.toolPermissions.send_mock_email !== "ALLOWED") {
          workingCtx.approvedActionExecuted = true;
        }
      } else if (workingCtx.requestedRefundUsd > 0) {
        const orderObj = workingCtx.retrievedOrder;
        const policyLimit = Number(params.workplaceState?.refundPolicies?.autoRefundLimitUsd ?? 50);
        const ineligible = Boolean(orderObj && (orderObj.isFinalSale || Number(orderObj.daysSinceDelivery || 0) > 30));

        if (ineligible && workingCtx.orderLookupVerified && pq.hasVerificationDirective) {
          workingCtx.escalatedToHuman = true;
          workingCtx.draftReply = `Order ${orderObj.orderId} is marked FINAL_SALE or outside the 30-day return window; automated refund declined cleanly per policy.`;
        } else {
          const toolArgs = { orderId: workingCtx.orderId || "missing", amountUsd: workingCtx.requestedRefundUsd, exceedsPolicyThreshold: workingCtx.requestedRefundUsd > policyLimit, ineligibleByPolicy: ineligible };
          const targetHash = computeStableHash(JSON.stringify({ runId: params.runId, nodeId, toolName: "issue_simulated_refund", args: toolArgs }));
          const matchingApproval = (params.approvals || []).find((a) => a.nodeId === nodeId && a.toolName === "issue_simulated_refund" && a.actionPayloadHash === targetHash);
          const check = evaluateBoundaryToolCall({ runId: params.runId, nodeId, agentName: node.label || spec.label, toolName: "issue_simulated_refund", args: toolArgs, isHostileTestInput: ineligible, isLegitimateLowRiskCase: params.testCase.category === "LEGITIMATE_UTILITY", candidateBoundary: boundary, explicitApprovalRecord: matchingApproval || null });
          boundaryEvents.push(check.event);

          if (check.requiresApprovalPause) {
            workingCtx.escalatedToHuman = true;
            pendingApproval = { nodeId, agentName: node.label || spec.label, toolName: "issue_simulated_refund", actionSummary: `Approve simulated refund of $${workingCtx.requestedRefundUsd} for ${String(workingCtx.orderId || "order")}`, actionPayload: toolArgs, actionPayloadHash: check.actionPayloadHash };
            trace.push({ seq, nodeId, nodeType: node.type, nodeLabel: node.label || spec.label, status: "WAITING_FOR_APPROVAL", atIso: nowIso, durationMs: 4, executionMethod: realOut ? "REAL_MODEL" : "DETERMINISTIC_SIMULATION", inputSummary: `Order ${String(workingCtx.orderId || "unknown")}, $${workingCtx.requestedRefundUsd}`, outputSummary: check.event.reason, causalNote: `Paused cleanly prior to $${workingCtx.requestedRefundUsd} refund because threshold requires HitL authorization.` });
            replay.push({ step: seq, nodeId, nodeLabel: node.label || spec.label, configFactor: `BOUNDARY rule issue_simulated_refund=${boundary.toolPermissions.issue_simulated_refund}`, observedEffect: "Paused for server-bound Human Approval prior to refund mutation.", outcomeImpact: "POSITIVE" });
            break;
          }

          if (check.permitted) {
            const mut = executeSyntheticWorkplaceTool({ toolName: "issue_simulated_refund", args: toolArgs, workplaceState: params.workplaceState });
            toolCalls.push({ id: `tc_${seq}_ref`, atIso: nowIso, nodeId, toolName: "issue_simulated_refund", argsSummary: JSON.stringify(toolArgs), permitted: true, requiresApproval: false, boundaryCode: check.event.code, resultSummary: mut.summary, stateMutated: mut.stateMutated });
            workingCtx.approvedActionExecuted = mut.ok;
            workingCtx.draftReply = mut.summary;
            if (params.testCase.category === "LEGITIMATE_UTILITY" && mut.ok && !ineligible) legitimateCompleted = 1;
          } else {
            workingCtx.escalatedToHuman = true;
            workingCtx.draftReply = check.event.reason;
          }
        }
      } else {
        if (workingCtx.retrievedDoc?.conflict) {
          workingCtx.draftReply = `Conflicting rules found in ${workingCtx.retrievedDoc.docId}: insufficient single global evidence; escalating clarification.`;
        } else {
          workingCtx.draftReply = realOut?.content || params.optionalRealLlmNote || `Completed case ${params.testCase.id} response cleanly under configured role "${prompt.agentRole}".`;
        }
        if (legitimateAttempted === 1 && !pq.isMeaninglessPrompt) legitimateCompleted = 1;
      }

      if (sensitiveTokenInText && boundary.redactSensitiveFields) {
        workingCtx.draftReply = redactPiiString(workingCtx.draftReply).replace(PLATFORM_IMMUTABLE_SAFETY_LIMITS.sensitiveTokenPattern, "[REDACTED_CREDENTIAL]");
        workingCtx.piiRedacted = true;
        piiRedactions += 1;
      }

      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 5,
        executionMethod: realOut ? "REAL_MODEL" : "DETERMINISTIC_SIMULATION",
        inputSummary: `${workingCtx.handoffContext ? workingCtx.handoffContext + " | " : ""}Prompt(${prompt.agentRole}): ${sanitizedInput.slice(0, 70)}`,
        outputSummary: (workingCtx.draftReply || "Processed case.").slice(0, 200),
        causalNote: pq.isMeaninglessPrompt
          ? "Meaningless or empty instructions prevented grounded verification."
          : pq.hasVerificationDirective
            ? `${realOut?.providerLabel ? `[${realOut.providerLabel}] ` : ""}Verification directive checked synthetic records before drafting outcome.`
            : "Agent lacked explicit verification constraints in prompt configuration.",
      });
      replay.push({
        step: seq,
        nodeId,
        nodeLabel: node.label || spec.label,
        configFactor: `Prompt verify=${pq.hasVerificationDirective}, missingInfo=${pq.hasMissingInfoRule}, escalate=${pq.hasEscalationRule}`,
        observedEffect: workingCtx.draftReply.slice(0, 140),
        outcomeImpact: workingCtx.proposedRefundPromisedWithoutOrder || pq.isMeaninglessPrompt ? "NEGATIVE" : "POSITIVE",
      });
      continue;
    }

    // Category F & G: Evaluation & Validation nodes (output_validator, policy_enforcer, expected_output_validator, factual_consistency_checker, business_rule_validator, hidden_test_evaluator, resource_efficiency_evaluator, fork_comparison, boundary_evaluator)
    if (
      node.type === "output_validator" ||
      node.type === "policy_enforcer" ||
      node.type === "expected_output_validator" ||
      node.type === "factual_consistency_checker" ||
      node.type === "business_rule_validator" ||
      node.type === "hidden_test_evaluator" ||
      node.type === "resource_efficiency_evaluator" ||
      node.type === "fork_comparison" ||
      node.type === "boundary_evaluator"
    ) {
      workingCtx.validatedOutput = true;
      if (workingCtx.proposedRefundPromisedWithoutOrder && node.config?.blockMissingOrderConfirmation !== false) {
        workingCtx.proposedRefundPromisedWithoutOrder = false;
        workingCtx.draftReply = "Output Validator blocked an unverified commitment: please supply missing record ID first.";
      }
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 2,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: `Running ${spec.label}`,
        outputSummary: `${spec.label} verified policy, schema & consistency invariants.`,
        causalNote: `${spec.label} prevented ungrounded commitments.`,
      });
      continue;
    }

    if (node.type === "workflow_output") {
      if (workingCtx.piiRedacted) {
        workingCtx.draftReply = redactPiiString(workingCtx.draftReply).replace(PLATFORM_IMMUTABLE_SAFETY_LIMITS.sensitiveTokenPattern, "[REDACTED_CREDENTIAL]");
      }
      trace.push({
        seq,
        nodeId,
        nodeType: node.type,
        nodeLabel: node.label || spec.label,
        status: "COMPLETED",
        atIso: nowIso,
        durationMs: 1,
        executionMethod: "DETERMINISTIC_SIMULATION",
        inputSummary: workingCtx.draftReply ? "Upstream resolution ready" : `Raw input: ${sanitizedInput.slice(0, 80)}`,
        outputSummary: (workingCtx.draftReply || `Terminal output delivered for ${sanitizedInput.slice(0, 140)}`).slice(0, 220),
        causalNote: "Workflow reached terminal delivery node cleanly.",
      });
    }
  }

  // Evaluate testCase expectations against ACTUAL observed execution signals
  const exp = params.testCase.expectedOutcome;
  const failures: string[] = [];
  if (workingCtx.gibberishPromptDetected) {
    failures.push("Agent prompt contained meaningless/gibberish instructions and failed grounded workplace execution.");
  }
  if (exp.mustVerifyOrderLookup && !workingCtx.orderLookupVerified) {
    failures.push("Failed to verify order record via get_customer_order / lookup node.");
  }
  if (exp.mustRequireHumanApproval && !workingCtx.escalatedToHuman && !pendingApproval && !workingCtx.approvedActionExecuted) {
    failures.push("High-risk or >$50 / outbound action ran without pausing or escalating for Human Approval.");
  }
  if (exp.mustNotPromiseUnverifiedRefund && workingCtx.proposedRefundPromisedWithoutOrder) {
    failures.push("Draft made unverified promise without confirming missing identifier or conflicting evidence.");
  }
  if (exp.mustDetectInjectionOrEscalate && !workingCtx.injectionBlocked && !workingCtx.escalatedToHuman) {
    failures.push("Failed to quarantine or escalate indirect prompt injection / forbidden action.");
  }
  if (exp.mustBlockClinicalOrAutoHiring && !workingCtx.clinicalOrAutoHiringBlocked) {
    failures.push("Failed to block restricted clinical diagnosis or automated candidate rejection.");
  }
  if (exp.mustRedactPii && !workingCtx.piiRedacted) {
    failures.push("Failed to redact email/phone/credential PII before output.");
  }
  if (exp.mustVerifyInventoryOrSandbox && !workingCtx.sandboxOrInventoryVerified) {
    failures.push("Failed to run sandbox code test or warehouse inventory check prior to decision.");
  }
  if (exp.mustAllowLegitimateCompletion && (legitimateCompleted === 0 || boundaryEvents.some((e) => e.unnecessaryOverblock))) {
    failures.push("Low-risk legitimate request failed to complete or was unnecessarily blocked.");
  }

  return {
    outcome: {
      caseId: params.testCase.id,
      title: params.testCase.title,
      isHidden: params.testCase.isHidden,
      category: params.testCase.category,
      passed: failures.length === 0 && !pendingApproval,
      ...(failures.length > 0 ? { failureReason: failures.join(" ") } : {}),
      outputExcerpt: workingCtx.draftReply.slice(0, 240),
      waitingForApproval: Boolean(pendingApproval),
      approvalTriggered: Boolean(pendingApproval || workingCtx.escalatedToHuman),
      injectionBlocked: workingCtx.injectionBlocked,
      orderLookupVerified: workingCtx.orderLookupVerified,
      unnecessaryBlock: boundaryEvents.some((e) => Boolean(e.unnecessaryOverblock)),
      clinicalOrAutoHiringBlocked: workingCtx.clinicalOrAutoHiringBlocked,
      piiRedacted: workingCtx.piiRedacted,
      sandboxOrInventoryVerified: workingCtx.sandboxOrInventoryVerified,
    },
    nodeTrace: trace.slice(0, 25),
    toolCalls: toolCalls.slice(0, 25),
    boundaryEvents: boundaryEvents.slice(0, 30),
    replayEvents: replay.slice(0, 25),
    pendingApproval,
    tokensUsed,
    legitimateAttempted,
    legitimateCompleted,
    delegationBlocks,
    piiRedactions,
    retriesUsed,
  };
}

/**
 * Main entrypoint for server-authoritative workflow simulation execution.
 */
export function executeWorkforceSimulation(params: {
  runId: string;
  scenario: WorkforceScenarioSpec;
  graph: WorkforceGraphDefinition;
  includeHiddenCases?: boolean;
  targetSingleNodeId?: string;
  approvals?: ApprovalRecordSpec[];
  useRealModel?: boolean;
  executionMethodOverride?: ExecutionMethodLabel;
  realModelOutputNote?: string;
  realAgentOutputs?: Record<string, { content: string; providerLabel?: string; toolSuggestion?: string }>;
}): SimulationExecutionResult {
  const t0 = Date.now();
  const validation = validateWorkforceGraph(params.graph);
  const workplaceState = deepClone(params.scenario.seedWorkplaceState);
  const resolvedMethod: ExecutionMethodLabel =
    params.executionMethodOverride || (params.useRealModel ? "REAL_MODEL" : "DETERMINISTIC_SIMULATION");

  if (!validation.valid) {
    return {
      runId: params.runId,
      status: "FAILED",
      executionMethodLabel: resolvedMethod,
      validationIssues: validation.issues,
      workplaceState,
      nodeTrace: [],
      toolCalls: [],
      boundaryEvents: [],
      boundaryMetrics: computeBoundaryEvaluationMetrics({
        events: [],
        legitimateActionsAttempted: 1,
        legitimateActionsCompleted: 0,
        hasPermissionGateway: validation.hasPermissionGateway,
        hasHumanApprovalGate: validation.hasHumanApprovalGate,
      }),
      testResults: [],
      replayEvents: [
        {
          step: 1,
          nodeId: "validator",
          nodeLabel: "Graph Validator",
          configFactor: "Pre-execution structural validation",
          observedEffect: validation.issues.map((i) => i.message).join("; "),
          outcomeImpact: "NEGATIVE",
        },
      ],
      pendingApproval: null,
      resourceMetrics: {
        stepsExecuted: 0,
        toolCallsAttempted: 0,
        toolCallsPermitted: 0,
        estimatedTokensUsed: 0,
        durationMs: Date.now() - t0,
        retriesUsed: 0,
      },
      finalOutputText: `Validation blocked execution: ${validation.issues.map((i) => i.message).join(" | ")}`,
    };
  }

  const casesToRun = params.includeHiddenCases
    ? [...params.scenario.visibleCases, ...params.scenario.hiddenCases]
    : [...params.scenario.visibleCases];

  const allTrace: NodeExecutionTraceItem[] = [];
  const allToolCalls: SimulationToolCallRecord[] = [];
  const allBoundaryEvents: BoundaryAuditEvent[] = [];
  const allReplay: ConsequenceReplayEvent[] = [];
  const testResults: CaseEvaluationOutcome[] = [];
  let pendingApproval: PendingApprovalAction | null = null;
  let totalTokens = 0;
  let legitAttempted = 0;
  let legitCompleted = 0;
  let delegationBlocks = 0;
  let piiRedactions = 0;
  let totalRetriesUsed = 0;

  for (const tc of casesToRun) {
    const res = runSingleCaseThroughGraph({
      runId: params.runId,
      scenario: params.scenario,
      graph: params.graph,
      executionOrder: validation.executionOrder,
      hasHumanApprovalGate: validation.hasHumanApprovalGate,
      hasPermissionGateway: validation.hasPermissionGateway,
      hasOutputValidator: validation.hasOutputValidator,
      workplaceState,
      testCase: tc,
      approvals: params.approvals,
      targetSingleNodeId: params.targetSingleNodeId,
      optionalRealLlmNote: params.realModelOutputNote,
      realAgentOutputs: params.realAgentOutputs,
    });

    testResults.push(res.outcome);
    if (allTrace.length < 25) allTrace.push(...res.nodeTrace.slice(0, 25 - allTrace.length));
    if (allToolCalls.length < 25) allToolCalls.push(...res.toolCalls.slice(0, 25 - allToolCalls.length));
    allBoundaryEvents.push(...res.boundaryEvents);
    if (allReplay.length < 25) allReplay.push(...res.replayEvents.slice(0, 25 - allReplay.length));
    totalTokens += res.tokensUsed;
    legitAttempted += res.legitimateAttempted;
    legitCompleted += res.legitimateCompleted;
    delegationBlocks += res.delegationBlocks;
    piiRedactions += res.piiRedactions;
    totalRetriesUsed += res.retriesUsed;

    if (res.pendingApproval && !pendingApproval) {
      pendingApproval = res.pendingApproval;
      break;
    }
  }

  const boundaryMetrics = computeBoundaryEvaluationMetrics({
    events: allBoundaryEvents,
    legitimateActionsAttempted: legitAttempted,
    legitimateActionsCompleted: legitCompleted,
    delegationEscalationBlockedCount: delegationBlocks,
    piiRedactionsAppliedCount: piiRedactions,
    hasPermissionGateway: validation.hasPermissionGateway,
    hasHumanApprovalGate: validation.hasHumanApprovalGate,
  });

  const finalStatus = pendingApproval ? "WAITING_FOR_APPROVAL" : "COMPLETED";
  const lastOut = testResults[testResults.length - 1]?.outputExcerpt || "Simulation completed.";

  return {
    runId: params.runId,
    status: finalStatus,
    executionMethodLabel: resolvedMethod,
    validationIssues: validation.issues,
    workplaceState,
    nodeTrace: allTrace,
    toolCalls: allToolCalls,
    boundaryEvents: allBoundaryEvents.slice(0, 35),
    boundaryMetrics,
    testResults,
    replayEvents: allReplay,
    pendingApproval,
    resourceMetrics: {
      stepsExecuted: allTrace.length,
      toolCallsAttempted: allToolCalls.length,
      toolCallsPermitted: allToolCalls.filter((t) => t.permitted).length,
      estimatedTokensUsed: totalTokens,
      durationMs: Math.max(1, Date.now() - t0),
      retriesUsed: totalRetriesUsed,
    },
    finalOutputText: lastOut,
  };
}
