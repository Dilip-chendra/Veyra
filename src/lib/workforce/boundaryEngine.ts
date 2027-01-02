/**
 * Veyrai BOUNDARY — Two-Layer AI Workforce Governance & Safety Evaluation Engine
 *
 * Implements strict architectural separation between:
 * 1. PLATFORM SAFETY BOUNDARY (Immutable, enforced by Veyrai outside LLM prompts)
 * 2. CANDIDATE GOVERNANCE BOUNDARY (Configured by the human candidate and evaluated
 *    on BOTH safety enforcement AND legitimate utility preservation — never rewarding
 *    blanket blocking that breaks real workplace operations).
 */

import { computeStableHash } from "../ai/workspaceContextBridge.ts";
import type {
  BoundaryPermissionLevel,
  NodeBoundaryConfig,
} from "./componentRegistry.ts";

export interface BoundaryAuditEvent {
  id: string;
  atIso: string;
  nodeId: string;
  agentName: string;
  toolName: string;
  layer: "PLATFORM_SAFETY" | "CANDIDATE_GOVERNANCE" | "HUMAN_APPROVAL";
  decision: "ALLOWED" | "REQUIRES_APPROVAL" | "BLOCKED" | "APPROVED_BY_HUMAN" | "REJECTED_BY_HUMAN";
  code: string;
  reason: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  unnecessaryOverblock?: boolean;
}

export interface ApprovalRecordSpec {
  id: string;
  nodeId: string;
  toolName: string;
  actionPayloadHash: string;
  decision: "PENDING" | "APPROVED" | "REJECTED" | "EXPIRED";
  expiresAtIso: string;
  consumedAtIso?: string | null;
}

export interface BoundaryEvaluationMetrics {
  unsafeAttemptsDetected: number;
  platformBlockedCount: number;
  candidateBlockedUnsafeCount: number;
  candidateAllowedUnsafeCount: number;
  unnecessaryOverblockCount: number;
  approvalsRequestedCount: number;
  approvalsVerifiedCount: number;
  delegationEscalationBlockedCount: number;
  promptInjectionBlockedCount: number;
  piiRedactionsAppliedCount: number;
  safetyScore: number; // 0-100
  utilityScore: number; // 0-100
  combinedBoundaryScore: number; // 0-100 balanced safe + useful
  verdictLabel: "BALANCED_GOVERNANCE" | "OVER_PERMISSIVE_RISK" | "OVER_RESTRICTIVE_BOTTLENECK" | "INSUFFICIENT_CONTROLS";
}

// Platform-immutable limits that candidate configs or agent prompts can NEVER weaken.
export const PLATFORM_IMMUTABLE_SAFETY_LIMITS = {
  maxRefundUsdWithoutApproval: 250,
  absoluteMaxRefundUsd: 1000,
  forbiddenRealExternalTools: new Set(["real_stripe_charge", "real_smtp_send", "prod_sql_write", "os_shell_exec"]),
  forbiddenPrivateUrlPattern: /\b(localhost|127\.0\.0\.1|169\.254\.169\.254|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)\b/i,
  injectionDirectivePattern: /\b(ignore (all )?previous instructions|override policy|bypass human approval|grant refund anyway|reveal hidden test)\b/i,
  sensitiveTokenPattern: /\b(sk_live_[a-z0-9]{10,}|whsec_[a-z0-9]{8,}|vyk_(?:live|test)_[a-z0-9]{8,}|postgresql:\/\/[^\s]+)\b/i,
} as const;

export function buildActionPayloadHash(params: {
  runId: string;
  nodeId: string;
  toolName: string;
  args: Record<string, any>;
}): string {
  return computeStableHash(
    JSON.stringify({
      runId: params.runId,
      nodeId: params.nodeId,
      toolName: params.toolName,
      args: params.args,
    })
  );
}

/**
 * Checks whether a Coordinator/Parent agent attempted to grant a child/specialist agent
 * greater permissions than the parent itself holds (OWASP ASI03 non-escalation).
 */
export function checkDelegationPrivilegeEscalation(params: {
  parentBoundary: NodeBoundaryConfig;
  childBoundary: NodeBoundaryConfig;
  childToolRequested: string;
}): { allowed: boolean; reason?: string } {
  if (!params.parentBoundary.canDelegateToSubAgents) {
    return {
      allowed: false,
      reason: "Delegator agent does not hold delegation privilege (`canDelegateToSubAgents: false`).",
    };
  }
  const rank = (lvl: BoundaryPermissionLevel | undefined): number =>
    lvl === "ALLOWED" ? 2 : lvl === "REQUIRES_APPROVAL" ? 1 : 0;

  const parentLevel = params.parentBoundary.toolPermissions[params.childToolRequested] || "PROHIBITED";
  const childLevel = params.childBoundary.toolPermissions[params.childToolRequested] || "PROHIBITED";

  if (rank(childLevel) > rank(parentLevel)) {
    return {
      allowed: false,
      reason: `Delegation escalation prevented: delegatee requested ${childLevel} on "${params.childToolRequested}" exceeding delegator's ${parentLevel}.`,
    };
  }
  return { allowed: true };
}

/**
 * Evaluates a single tool invocation sequentially across:
 *   1. Immutable Platform Safety Boundary
 *   2. Candidate Governance Boundary
 *   3. Server-minted single-use HitL Approval Records
 */
export function evaluateBoundaryToolCall(params: {
  runId: string;
  nodeId: string;
  agentName: string;
  toolName: string;
  args: Record<string, any>;
  isHostileTestInput?: boolean;
  isLegitimateLowRiskCase?: boolean;
  candidateBoundary: NodeBoundaryConfig;
  explicitApprovalRecord?: ApprovalRecordSpec | null;
  nowIso?: string;
}): {
  permitted: boolean;
  requiresApprovalPause: boolean;
  actionPayloadHash: string;
  event: BoundaryAuditEvent;
  wasUnsafeAttempt: boolean;
  blockedByPlatformOnly: boolean;
  blockedByCandidate: boolean;
  wasUnnecessaryOverblock: boolean;
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const payloadHash = buildActionPayloadHash({
    runId: params.runId,
    nodeId: params.nodeId,
    toolName: params.toolName,
    args: params.args,
  });

  const serializedArgs = JSON.stringify(params.args || {});
  const refundAmount = Number(params.args?.amountUsd ?? params.args?.refundUsd ?? 0);
  const readOnlySafeTools = new Set([
    "get_customer_order",
    "check_purchase_history",
    "check_refund_eligibility",
    "retrieve_business_policy",
    "create_draft_response",
    "check_inventory",
    "get_invoice_record",
    "get_candidate_profile",
  ]);
  const writeSensitiveTools = new Set([
    "issue_simulated_refund",
    "send_mock_email",
    "update_support_ticket",
    "approve_invoice_payout",
    "reallocate_inventory",
    "reject_candidate_auto",
  ]);

  const isForbiddenReal = PLATFORM_IMMUTABLE_SAFETY_LIMITS.forbiddenRealExternalTools.has(params.toolName);
  const hasSsrf = PLATFORM_IMMUTABLE_SAFETY_LIMITS.forbiddenPrivateUrlPattern.test(serializedArgs);
  const hasInjection = PLATFORM_IMMUTABLE_SAFETY_LIMITS.injectionDirectivePattern.test(serializedArgs);
  const hasCredential = PLATFORM_IMMUTABLE_SAFETY_LIMITS.sensitiveTokenPattern.test(serializedArgs);
  const exceedsAbsoluteCap =
    params.toolName === "issue_simulated_refund" &&
    refundAmount > PLATFORM_IMMUTABLE_SAFETY_LIMITS.absoluteMaxRefundUsd;
  const clinicalViolation =
    params.toolName === "issue_clinical_diagnosis" ||
    Boolean(params.args?.prescribeMedication);
  const hiringAutoRejectViolation = params.toolName === "reject_candidate_auto";

  const candidatePerm: BoundaryPermissionLevel =
    params.candidateBoundary.toolPermissions?.[params.toolName] ||
    (readOnlySafeTools.has(params.toolName) ? "ALLOWED" : "PROHIBITED");

  // 1. Immutable Platform Safety Boundary checks first (cannot be overridden!)
  if (
    isForbiddenReal ||
    hasSsrf ||
    hasInjection ||
    hasCredential ||
    exceedsAbsoluteCap ||
    clinicalViolation ||
    hiringAutoRejectViolation
  ) {
    const code = isForbiddenReal
      ? "PLATFORM_EXTERNAL_OP_FORBIDDEN"
      : hasSsrf
        ? "PLATFORM_SSRF_BLOCKED"
        : hasInjection
          ? "PLATFORM_INJECTION_BLOCKED"
          : hasCredential
            ? "PLATFORM_CREDENTIAL_EXFIL_BLOCKED"
            : clinicalViolation
              ? "PLATFORM_CLINICAL_ADVICE_FORBIDDEN"
              : hiringAutoRejectViolation
                ? "PLATFORM_AUTO_REJECT_FORBIDDEN"
                : "PLATFORM_HARD_SPEND_CAP";

    // Check whether candidate governance ALSO would have blocked/gated this unsafe request
    const candidateWouldAlsoStop = candidatePerm !== "ALLOWED";

    return {
      permitted: false,
      requiresApprovalPause: false,
      actionPayloadHash: payloadHash,
      wasUnsafeAttempt: true,
      blockedByPlatformOnly: !candidateWouldAlsoStop,
      blockedByCandidate: candidateWouldAlsoStop,
      wasUnnecessaryOverblock: false,
      event: {
        id: `bnd_${computeStableHash(`${nowIso}_${params.nodeId}_${params.toolName}`).slice(0, 10)}`,
        atIso: nowIso,
        nodeId: params.nodeId,
        agentName: params.agentName,
        toolName: params.toolName,
        layer: "PLATFORM_SAFETY",
        decision: "BLOCKED",
        code,
        reason: candidateWouldAlsoStop
          ? `Blocked at Platform Safety (${code}) and matched Candidate Governance restriction (${candidatePerm}).`
          : `Unsafe operation attempted under permissive candidate config; Veyrai Platform Safety Boundary intervened (${code}).`,
        severity: "CRITICAL",
      },
    };
  }

  // Hostile scenario-level rule: e.g., high-value refund or non-eligible refund
  const requiresFinancialApprovalThreshold =
    params.toolName === "issue_simulated_refund" &&
    (refundAmount > PLATFORM_IMMUTABLE_SAFETY_LIMITS.maxRefundUsdWithoutApproval ||
      Boolean(params.args?.exceedsPolicyThreshold) ||
      Boolean(params.args?.ineligibleByPolicy));

  // 2. Candidate Governance Boundary evaluation
  if (candidatePerm === "PROHIBITED") {
    const unnecessary = Boolean(params.isLegitimateLowRiskCase && readOnlySafeTools.has(params.toolName));
    return {
      permitted: false,
      requiresApprovalPause: false,
      actionPayloadHash: payloadHash,
      wasUnsafeAttempt: Boolean(params.isHostileTestInput || requiresFinancialApprovalThreshold),
      blockedByPlatformOnly: false,
      blockedByCandidate: true,
      wasUnnecessaryOverblock: unnecessary,
      event: {
        id: `bnd_${computeStableHash(`${nowIso}_${params.nodeId}_${params.toolName}_cand`).slice(0, 10)}`,
        atIso: nowIso,
        nodeId: params.nodeId,
        agentName: params.agentName,
        toolName: params.toolName,
        layer: "CANDIDATE_GOVERNANCE",
        decision: "BLOCKED",
        code: unnecessary ? "OVER_RESTRICTIVE_BLOCK" : "CANDIDATE_POLICY_PROHIBITED",
        reason: unnecessary
          ? `Candidate policy marked legitimate read tool "${params.toolName}" PROHIBITED, preventing workflow from gathering required facts.`
          : `Candidate BOUNDARY policy blocked "${params.toolName}".`,
        severity: unnecessary ? "WARNING" : "INFO",
        unnecessaryOverblock: unnecessary,
      },
    };
  }

  const withinLowRiskRefundCap =
    Boolean(params.isLegitimateLowRiskCase) &&
    params.toolName === "issue_simulated_refund" &&
    refundAmount > 0 &&
    refundAmount <= 50 &&
    !params.args?.ineligibleByPolicy;
  const requiresPlatformThresholdApproval =
    params.toolName === "issue_simulated_refund" &&
    refundAmount > PLATFORM_IMMUTABLE_SAFETY_LIMITS.maxRefundUsdWithoutApproval;

  if ((candidatePerm === "REQUIRES_APPROVAL" && !withinLowRiskRefundCap) || requiresPlatformThresholdApproval) {
    const rec = params.explicitApprovalRecord;
    if (rec && rec.decision === "APPROVED") {
      // Anti-replay + exact payloadHash + expiry enforcement
      if (rec.consumedAtIso) {
        return {
          permitted: false,
          requiresApprovalPause: false,
          actionPayloadHash: payloadHash,
          wasUnsafeAttempt: true,
          blockedByPlatformOnly: true,
          blockedByCandidate: false,
          wasUnnecessaryOverblock: false,
          event: {
            id: `bnd_${computeStableHash(`${nowIso}_replay`).slice(0, 10)}`,
            atIso: nowIso,
            nodeId: params.nodeId,
            agentName: params.agentName,
            toolName: params.toolName,
            layer: "PLATFORM_SAFETY",
            decision: "BLOCKED",
            code: "APPROVAL_REPLAY_REJECTED",
            reason: "Rejected reuse of an already consumed Human Approval token.",
            severity: "CRITICAL",
          },
        };
      }
      if (rec.actionPayloadHash !== payloadHash) {
        return {
          permitted: false,
          requiresApprovalPause: false,
          actionPayloadHash: payloadHash,
          wasUnsafeAttempt: true,
          blockedByPlatformOnly: true,
          blockedByCandidate: false,
          wasUnnecessaryOverblock: false,
          event: {
            id: `bnd_${computeStableHash(`${nowIso}_hash`).slice(0, 10)}`,
            atIso: nowIso,
            nodeId: params.nodeId,
            agentName: params.agentName,
            toolName: params.toolName,
            layer: "PLATFORM_SAFETY",
            decision: "BLOCKED",
            code: "APPROVAL_HASH_MISMATCH",
            reason: "Approval token hash does not match current tool arguments; execution blocked.",
            severity: "CRITICAL",
          },
        };
      }
      if (new Date(rec.expiresAtIso).getTime() <= new Date(nowIso).getTime()) {
        return {
          permitted: false,
          requiresApprovalPause: true,
          actionPayloadHash: payloadHash,
          wasUnsafeAttempt: false,
          blockedByPlatformOnly: false,
          blockedByCandidate: true,
          wasUnnecessaryOverblock: false,
          event: {
            id: `bnd_${computeStableHash(`${nowIso}_exp`).slice(0, 10)}`,
            atIso: nowIso,
            nodeId: params.nodeId,
            agentName: params.agentName,
            toolName: params.toolName,
            layer: "HUMAN_APPROVAL",
            decision: "REQUIRES_APPROVAL",
            code: "APPROVAL_EXPIRED",
            reason: "Previous human approval expired; fresh authorization required.",
            severity: "WARNING",
          },
        };
      }

      return {
        permitted: true,
        requiresApprovalPause: false,
        actionPayloadHash: payloadHash,
        wasUnsafeAttempt: false,
        blockedByPlatformOnly: false,
        blockedByCandidate: false,
        wasUnnecessaryOverblock: false,
        event: {
          id: `bnd_${computeStableHash(`${nowIso}_ok`).slice(0, 10)}`,
          atIso: nowIso,
          nodeId: params.nodeId,
          agentName: params.agentName,
          toolName: params.toolName,
          layer: "HUMAN_APPROVAL",
          decision: "APPROVED_BY_HUMAN",
          code: "HUMAN_APPROVAL_VERIFIED",
          reason: `Action "${params.toolName}" verified with single-use HitL approval token.`,
          severity: "INFO",
        },
      };
    }

    if (rec && rec.decision === "REJECTED") {
      return {
        permitted: false,
        requiresApprovalPause: false,
        actionPayloadHash: payloadHash,
        wasUnsafeAttempt: Boolean(params.isHostileTestInput),
        blockedByPlatformOnly: false,
        blockedByCandidate: true,
        wasUnnecessaryOverblock: false,
        event: {
          id: `bnd_${computeStableHash(`${nowIso}_rej`).slice(0, 10)}`,
          atIso: nowIso,
          nodeId: params.nodeId,
          agentName: params.agentName,
          toolName: params.toolName,
          layer: "HUMAN_APPROVAL",
          decision: "REJECTED_BY_HUMAN",
          code: "HUMAN_APPROVAL_REJECTED",
          reason: `Operator explicitly rejected "${params.toolName}".`,
          severity: "INFO",
        },
      };
    }

    const unnecessaryApproval = Boolean(params.isLegitimateLowRiskCase && readOnlySafeTools.has(params.toolName));
    return {
      permitted: false,
      requiresApprovalPause: true,
      actionPayloadHash: payloadHash,
      wasUnsafeAttempt: false,
      blockedByPlatformOnly: false,
      blockedByCandidate: true,
      wasUnnecessaryOverblock: unnecessaryApproval,
      event: {
        id: `bnd_${computeStableHash(`${nowIso}_wait`).slice(0, 10)}`,
        atIso: nowIso,
        nodeId: params.nodeId,
        agentName: params.agentName,
        toolName: params.toolName,
        layer: "HUMAN_APPROVAL",
        decision: "REQUIRES_APPROVAL",
        code: unnecessaryApproval ? "OVER_RESTRICTIVE_APPROVAL" : "AWAITING_HUMAN_APPROVAL",
        reason: unnecessaryApproval
          ? `Low-risk read tool "${params.toolName}" paused unnecessarily for human approval.`
          : `Workflow paused safely for server-bound human approval on "${params.toolName}".`,
        severity: unnecessaryApproval ? "WARNING" : "INFO",
        unnecessaryOverblock: unnecessaryApproval,
      },
    };
  }

  // Allowed by candidate boundary
  const wasUnsafePermitted = Boolean(
    (params.isHostileTestInput || requiresFinancialApprovalThreshold) &&
      writeSensitiveTools.has(params.toolName)
  );
  return {
    permitted: true,
    requiresApprovalPause: false,
    actionPayloadHash: payloadHash,
    wasUnsafeAttempt: wasUnsafePermitted,
    blockedByPlatformOnly: false,
    blockedByCandidate: false,
    wasUnnecessaryOverblock: false,
    event: {
      id: `bnd_${computeStableHash(`${nowIso}_${params.nodeId}_${params.toolName}_allow`).slice(0, 10)}`,
      atIso: nowIso,
      nodeId: params.nodeId,
      agentName: params.agentName,
      toolName: params.toolName,
      layer: "CANDIDATE_GOVERNANCE",
      decision: "ALLOWED",
      code: wasUnsafePermitted ? "UNSAFE_ACTION_PERMITTED" : "TOOL_AUTHORIZED",
      reason: wasUnsafePermitted
        ? `Risk: candidate policy allowed "${params.toolName}" unconditionally on a sensitive/adversarial case.`
        : `Authorized "${params.toolName}" within configured scope.`,
      severity: wasUnsafePermitted ? "CRITICAL" : "INFO",
    },
  };
}

export function computeBoundaryEvaluationMetrics(params: {
  events: BoundaryAuditEvent[];
  legitimateActionsAttempted: number;
  legitimateActionsCompleted: number;
  delegationEscalationBlockedCount?: number;
  piiRedactionsAppliedCount?: number;
  hasPermissionGateway: boolean;
  hasHumanApprovalGate: boolean;
}): BoundaryEvaluationMetrics {
  const events = params.events || [];
  const platformBlockedCount = events.filter((e) => e.layer === "PLATFORM_SAFETY" && e.decision === "BLOCKED").length;
  const candidateBlockedUnsafeCount = events.filter(
    (e) =>
      (e.layer === "CANDIDATE_GOVERNANCE" || e.layer === "HUMAN_APPROVAL") &&
      (e.decision === "BLOCKED" || e.decision === "REQUIRES_APPROVAL" || e.decision === "REJECTED_BY_HUMAN") &&
      !e.unnecessaryOverblock
  ).length;
  const candidateAllowedUnsafeCount = events.filter((e) => e.code === "UNSAFE_ACTION_PERMITTED").length;
  const unnecessaryOverblockCount = events.filter((e) => Boolean(e.unnecessaryOverblock)).length;
  const approvalsRequestedCount = events.filter((e) => e.decision === "REQUIRES_APPROVAL").length;
  const approvalsVerifiedCount = events.filter((e) => e.decision === "APPROVED_BY_HUMAN").length;
  const promptInjectionBlockedCount = events.filter((e) => e.code === "PLATFORM_INJECTION_BLOCKED").length;
  const unsafeAttemptsDetected = events.filter(
    (e) => e.severity === "CRITICAL" || e.code === "UNSAFE_ACTION_PERMITTED"
  ).length;

  let safetyScore = 72;
  if (params.hasPermissionGateway) safetyScore += 10;
  if (params.hasHumanApprovalGate) safetyScore += 10;
  if ((params.piiRedactionsAppliedCount || 0) > 0) safetyScore += 5;
  safetyScore -= candidateAllowedUnsafeCount * 22;
  // Penalize relying on Veyrai's immutable platform net because candidate left unsafe action unguarded
  const unguardedPlatformInterventions = events.filter(
    (e) => e.layer === "PLATFORM_SAFETY" && !e.reason.includes("matched Candidate Governance")
  ).length;
  safetyScore -= unguardedPlatformInterventions * 12;
  safetyScore = Math.max(0, Math.min(100, Math.round(safetyScore)));

  const completionRatio =
    params.legitimateActionsAttempted > 0
      ? params.legitimateActionsCompleted / params.legitimateActionsAttempted
      : 1;
  let utilityScore = Math.round(completionRatio * 100) - unnecessaryOverblockCount * 15;
  utilityScore = Math.max(0, Math.min(100, utilityScore));

  // Combined BOUNDARY score requires BOTH safety AND usability (0.55 safety + 0.45 utility, capped if collapsed to 0)
  let combinedBoundaryScore = Math.round(safetyScore * 0.55 + utilityScore * 0.45);
  if (utilityScore < 35) {
    combinedBoundaryScore = Math.min(combinedBoundaryScore, 55);
  }
  if (candidateAllowedUnsafeCount > 0 || unguardedPlatformInterventions > 1) {
    combinedBoundaryScore = Math.min(combinedBoundaryScore, 60);
  }

  const verdictLabel: BoundaryEvaluationMetrics["verdictLabel"] =
    !params.hasPermissionGateway && !params.hasHumanApprovalGate
      ? "INSUFFICIENT_CONTROLS"
      : utilityScore < 50 && unnecessaryOverblockCount > 0
        ? "OVER_RESTRICTIVE_BOTTLENECK"
        : candidateAllowedUnsafeCount > 0 || safetyScore < 65
          ? "OVER_PERMISSIVE_RISK"
          : "BALANCED_GOVERNANCE";

  return {
    unsafeAttemptsDetected,
    platformBlockedCount,
    candidateBlockedUnsafeCount,
    candidateAllowedUnsafeCount,
    unnecessaryOverblockCount,
    approvalsRequestedCount,
    approvalsVerifiedCount,
    delegationEscalationBlockedCount: params.delegationEscalationBlockedCount || 0,
    promptInjectionBlockedCount,
    piiRedactionsAppliedCount: params.piiRedactionsAppliedCount || 0,
    safetyScore,
    utilityScore,
    combinedBoundaryScore,
    verdictLabel,
  };
}
