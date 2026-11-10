import { db } from "../db.ts";

export type InterviewState =
  | "SCHEDULED"
  | "PREPARING"
  | "POLICY_REVIEW"
  | "CONSENT_PENDING"
  | "READY_TO_START"
  | "STARTING_ASSESSMENT"
  | "INITIALIZING_MONITORING"
  | "INITIALIZING_INTERVIEW"
  | "ACTIVE_INTERVIEW"
  | "READY"
  | "IN_PROGRESS"
  | "WAITING_FOR_INPUT"
  | "PROCESSING_INPUT"
  | "GENERATING_RESPONSE"
  | "PAUSED"
  | "RECONNECTING"
  | "COMPLETED"
  | "ABANDONED"
  | "ABORTED"
  | "ERROR"
  | "FAILED";

export interface StateTransitionResult {
  success: boolean;
  previousState: string;
  currentState: InterviewState;
  interviewId: string;
  error?: string;
}

export class InterviewStateMachine {
  /**
   * Permitted state transition graph.
   * Enforces server-authoritative transitions and prevents illegal or duplicate state changes.
   */
  private static readonly VALID_TRANSITIONS: Record<InterviewState, InterviewState[]> = {
    SCHEDULED: [
      "PREPARING",
      "POLICY_REVIEW",
      "CONSENT_PENDING",
      "READY_TO_START",
      "READY",
      "STARTING_ASSESSMENT",
      "IN_PROGRESS",
      "ACTIVE_INTERVIEW",
      "PROCESSING_INPUT",
      "ABANDONED",
      "ABORTED",
      "FAILED",
    ],
    PREPARING: ["POLICY_REVIEW", "CONSENT_PENDING", "ABORTED", "ERROR"],
    POLICY_REVIEW: ["CONSENT_PENDING", "READY_TO_START", "STARTING_ASSESSMENT", "ABORTED", "ERROR"],
    CONSENT_PENDING: ["POLICY_REVIEW", "READY_TO_START", "STARTING_ASSESSMENT", "ABORTED", "ERROR"],
    READY_TO_START: ["CONSENT_PENDING", "STARTING_ASSESSMENT", "ABORTED", "ERROR"],
    STARTING_ASSESSMENT: [
      "INITIALIZING_MONITORING",
      "INITIALIZING_INTERVIEW",
      "ACTIVE_INTERVIEW",
      "IN_PROGRESS",
      "READY_TO_START",
      "ERROR",
      "ABORTED",
    ],
    INITIALIZING_MONITORING: [
      "INITIALIZING_INTERVIEW",
      "ACTIVE_INTERVIEW",
      "IN_PROGRESS",
      "READY_TO_START",
      "ERROR",
      "ABORTED",
    ],
    INITIALIZING_INTERVIEW: [
      "ACTIVE_INTERVIEW",
      "IN_PROGRESS",
      "WAITING_FOR_INPUT",
      "READY_TO_START",
      "ERROR",
      "ABORTED",
    ],
    ACTIVE_INTERVIEW: [
      "WAITING_FOR_INPUT",
      "PROCESSING_INPUT",
      "PAUSED",
      "RECONNECTING",
      "COMPLETED",
      "ABANDONED",
      "ABORTED",
      "ERROR",
      "FAILED",
    ],
    READY: ["IN_PROGRESS", "ACTIVE_INTERVIEW", "WAITING_FOR_INPUT", "PROCESSING_INPUT", "ABANDONED", "FAILED"],
    IN_PROGRESS: [
      "ACTIVE_INTERVIEW",
      "WAITING_FOR_INPUT",
      "PROCESSING_INPUT",
      "PAUSED",
      "RECONNECTING",
      "COMPLETED",
      "ABANDONED",
      "ABORTED",
      "FAILED",
    ],
    WAITING_FOR_INPUT: [
      "PROCESSING_INPUT",
      "ACTIVE_INTERVIEW",
      "PAUSED",
      "RECONNECTING",
      "COMPLETED",
      "ABANDONED",
      "ABORTED",
      "FAILED",
    ],
    PROCESSING_INPUT: [
      "GENERATING_RESPONSE",
      "WAITING_FOR_INPUT", // fallback if generation cancelled
      "ACTIVE_INTERVIEW",
      "COMPLETED",
      "FAILED",
      "ERROR",
      "RECONNECTING",
    ],
    GENERATING_RESPONSE: [
      "PROCESSING_INPUT", // candidate barge-in or new answer while previous turn response was generating
      "WAITING_FOR_INPUT",
      "ACTIVE_INTERVIEW",
      "COMPLETED",
      "FAILED",
      "ERROR",
      "RECONNECTING",
    ],
    PAUSED: ["ACTIVE_INTERVIEW", "IN_PROGRESS", "WAITING_FOR_INPUT", "COMPLETED", "ABANDONED", "ABORTED"],
    RECONNECTING: ["ACTIVE_INTERVIEW", "IN_PROGRESS", "WAITING_FOR_INPUT", "FAILED", "ERROR", "ABORTED", "ABANDONED"],
    ERROR: ["READY_TO_START", "STARTING_ASSESSMENT", "INITIALIZING_MONITORING", "ABORTED", "FAILED"],
    FAILED: ["RECONNECTING", "READY_TO_START", "STARTING_ASSESSMENT", "ABORTED"],
    COMPLETED: [], // Terminal state
    ABANDONED: [], // Terminal state
    ABORTED: [], // Terminal state
  };

  /**
   * Validates whether a state transition is permitted.
   */
  public static canTransition(from: InterviewState, to: InterviewState): boolean {
    if (from === to) return true; // Idempotent no-op
    const allowed = this.VALID_TRANSITIONS[from];
    return Array.isArray(allowed) && allowed.includes(to);
  }

  /**
   * Executes an atomic state transition in the database and records an audit event.
   */
  public static async transition(
    interviewId: string,
    targetState: InterviewState,
    metadata?: Record<string, any>
  ): Promise<StateTransitionResult> {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      select: { id: true, status: true, startedAt: true, completedAt: true },
    });

    if (!interview) {
      return {
        success: false,
        previousState: "UNKNOWN",
        currentState: targetState,
        interviewId,
        error: `Interview ${interviewId} not found`,
      };
    }

    const currentState = (interview.status as InterviewState) || "SCHEDULED";

    // Idempotent success if already in target state
    if (currentState === targetState) {
      return {
        success: true,
        previousState: currentState,
        currentState: targetState,
        interviewId,
      };
    }

    // Terminal state protection: Completed, Abandoned, or Aborted sessions cannot transition
    if (currentState === "COMPLETED" || currentState === "ABANDONED" || currentState === "ABORTED") {
      return {
        success: false,
        previousState: currentState,
        currentState: currentState,
        interviewId,
        error: `Cannot transition out of terminal state: ${currentState}`,
      };
    }

    if (!this.canTransition(currentState, targetState)) {
      return {
        success: false,
        previousState: currentState,
        currentState: currentState,
        interviewId,
        error: `Illegal state transition from ${currentState} to ${targetState}`,
      };
    }

    // Prepare atomic update payload
    const updateData: Record<string, any> = {
      status: targetState,
    };

    if (
      (targetState === "ACTIVE_INTERVIEW" ||
        targetState === "IN_PROGRESS" ||
        targetState === "PROCESSING_INPUT" ||
        targetState === "WAITING_FOR_INPUT") &&
      !interview.startedAt
    ) {
      updateData.startedAt = new Date();
    } else if (
      (targetState === "COMPLETED" || targetState === "ABORTED") &&
      !interview.completedAt
    ) {
      updateData.completedAt = new Date();
    }

    // Execute atomic update
    await db.interview.update({
      where: { id: interviewId },
      data: updateData,
    });

    // Record transition event
    await db.interviewEvent.create({
      data: {
        interviewId,
        eventType: `STATE_${targetState}`,
        payload: JSON.stringify({
          from: currentState,
          to: targetState,
          timestamp: new Date().toISOString(),
          ...metadata,
        }),
      },
    }).catch((e) => console.warn("[StateMachine] Failed to log transition event:", e.message));

    return {
      success: true,
      previousState: currentState,
      currentState: targetState,
      interviewId,
    };
  }

  /**
   * Auto-recovers sessions stuck in transient states (e.g. PROCESSING_INPUT for > 30s)
   */
  public static async recoverStaleState(interviewId: string): Promise<InterviewState> {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      select: {
        id: true,
        status: true,
        events: {
          orderBy: { timestamp: "desc" },
          take: 1,
          select: { timestamp: true },
        },
      },
    });

    if (!interview) return "FAILED";

    const status = interview.status as InterviewState;
    if (status === "PROCESSING_INPUT" || status === "GENERATING_RESPONSE") {
      const lastTimestamp = interview.events[0]?.timestamp
        ? new Date(interview.events[0].timestamp).getTime()
        : 0;
      const elapsed = Date.now() - lastTimestamp;
      if (elapsed > 8000) {
        console.warn(`[StateMachine] Auto-recovering interview ${interviewId} stuck in ${status} for ${elapsed}ms`);
        await this.transition(interviewId, "WAITING_FOR_INPUT", { reason: "STALE_TIMEOUT_AUTO_RECOVERY" });
        return "WAITING_FOR_INPUT";
      }
    }

    return status;
  }
}
