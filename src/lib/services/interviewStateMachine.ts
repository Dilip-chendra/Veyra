import { db } from "../db.ts";

export type InterviewState =
  | "INITIALIZING"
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
  | "ASKING_QUESTION"
  | "WAITING_FOR_CANDIDATE"
  | "WAITING_FOR_INPUT"
  | "RECORDING_RESPONSE"
  | "PROCESSING_TRANSCRIPT"
  | "PROCESSING_INPUT"
  | "GENERATING_FOLLOW_UP"
  | "GENERATING_RESPONSE"
  | "SPEAKING_RESPONSE"
  | "PAUSED"
  | "RECOVERING_CONNECTION"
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
    INITIALIZING: [
      "READY",
      "ASKING_QUESTION",
      "ACTIVE_INTERVIEW",
      "INITIALIZING_MONITORING",
      "INITIALIZING_INTERVIEW",
      "FAILED",
      "ERROR",
      "ABORTED",
    ],
    SCHEDULED: [
      "PREPARING",
      "POLICY_REVIEW",
      "CONSENT_PENDING",
      "READY_TO_START",
      "READY",
      "STARTING_ASSESSMENT",
      "ACTIVE_INTERVIEW",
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
      "INITIALIZING",
      "READY",
      "ACTIVE_INTERVIEW",
      "IN_PROGRESS",
      "READY_TO_START",
      "ERROR",
      "ABORTED",
    ],
    INITIALIZING_MONITORING: [
      "INITIALIZING_INTERVIEW",
      "INITIALIZING",
      "READY",
      "ACTIVE_INTERVIEW",
      "IN_PROGRESS",
      "READY_TO_START",
      "ERROR",
      "ABORTED",
    ],
    INITIALIZING_INTERVIEW: [
      "ACTIVE_INTERVIEW",
      "READY",
      "ASKING_QUESTION",
      "IN_PROGRESS",
      "WAITING_FOR_INPUT",
      "WAITING_FOR_CANDIDATE",
      "READY_TO_START",
      "ERROR",
      "ABORTED",
    ],
    ACTIVE_INTERVIEW: [
      "WAITING_FOR_INPUT",
      "WAITING_FOR_CANDIDATE",
      "ASKING_QUESTION",
      "SPEAKING_RESPONSE",
      "RECORDING_RESPONSE",
      "PROCESSING_TRANSCRIPT",
      "PROCESSING_INPUT",
      "PAUSED",
      "RECONNECTING",
      "RECOVERING_CONNECTION",
      "COMPLETED",
      "ABANDONED",
      "ABORTED",
      "ERROR",
      "FAILED",
    ],
    READY: [
      "IN_PROGRESS",
      "ACTIVE_INTERVIEW",
      "ASKING_QUESTION",
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "PROCESSING_INPUT",
      "PAUSED",
      "ABANDONED",
      "FAILED",
    ],
    IN_PROGRESS: [
      "ACTIVE_INTERVIEW",
      "ASKING_QUESTION",
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "PROCESSING_INPUT",
      "PAUSED",
      "RECONNECTING",
      "RECOVERING_CONNECTION",
      "COMPLETED",
      "ABANDONED",
      "ABORTED",
      "FAILED",
    ],
    ASKING_QUESTION: [
      "SPEAKING_RESPONSE",
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "PAUSED",
      "RECOVERING_CONNECTION",
      "FAILED",
      "ERROR",
      "COMPLETED",
    ],
    SPEAKING_RESPONSE: [
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "RECORDING_RESPONSE",
      "PAUSED",
      "RECOVERING_CONNECTION",
      "FAILED",
      "ERROR",
      "COMPLETED",
    ],
    WAITING_FOR_CANDIDATE: [
      "RECORDING_RESPONSE",
      "PROCESSING_TRANSCRIPT",
      "PROCESSING_INPUT",
      "PAUSED",
      "RECOVERING_CONNECTION",
      "COMPLETED",
      "FAILED",
    ],
    RECORDING_RESPONSE: [
      "PROCESSING_TRANSCRIPT",
      "PROCESSING_INPUT",
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "PAUSED",
      "RECOVERING_CONNECTION",
      "FAILED",
    ],
    PROCESSING_TRANSCRIPT: [
      "GENERATING_FOLLOW_UP",
      "GENERATING_RESPONSE",
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "ACTIVE_INTERVIEW",
      "PAUSED",
      "RECOVERING_CONNECTION",
      "COMPLETED",
      "FAILED",
    ],
    GENERATING_FOLLOW_UP: [
      "SPEAKING_RESPONSE",
      "ASKING_QUESTION",
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "ACTIVE_INTERVIEW",
      "PAUSED",
      "RECOVERING_CONNECTION",
      "COMPLETED",
      "FAILED",
    ],
    WAITING_FOR_INPUT: [
      "PROCESSING_INPUT",
      "PROCESSING_TRANSCRIPT",
      "RECORDING_RESPONSE",
      "ACTIVE_INTERVIEW",
      "PAUSED",
      "RECONNECTING",
      "RECOVERING_CONNECTION",
      "COMPLETED",
      "ABANDONED",
      "ABORTED",
      "FAILED",
    ],
    PROCESSING_INPUT: [
      "GENERATING_RESPONSE",
      "GENERATING_FOLLOW_UP",
      "SPEAKING_RESPONSE",
      "WAITING_FOR_INPUT",
      "WAITING_FOR_CANDIDATE",
      "ACTIVE_INTERVIEW",
      "COMPLETED",
      "FAILED",
      "ERROR",
      "RECONNECTING",
      "RECOVERING_CONNECTION",
    ],
    GENERATING_RESPONSE: [
      "PROCESSING_INPUT",
      "PROCESSING_TRANSCRIPT",
      "SPEAKING_RESPONSE",
      "WAITING_FOR_INPUT",
      "WAITING_FOR_CANDIDATE",
      "ACTIVE_INTERVIEW",
      "COMPLETED",
      "FAILED",
      "ERROR",
      "RECONNECTING",
      "RECOVERING_CONNECTION",
    ],
    PAUSED: [
      "ACTIVE_INTERVIEW",
      "IN_PROGRESS",
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "SPEAKING_RESPONSE",
      "COMPLETED",
      "ABANDONED",
      "ABORTED",
    ],
    RECOVERING_CONNECTION: [
      "ACTIVE_INTERVIEW",
      "IN_PROGRESS",
      "WAITING_FOR_CANDIDATE",
      "WAITING_FOR_INPUT",
      "SPEAKING_RESPONSE",
      "FAILED",
      "ERROR",
      "ABORTED",
      "ABANDONED",
      "COMPLETED",
    ],
    RECONNECTING: ["ACTIVE_INTERVIEW", "IN_PROGRESS", "WAITING_FOR_INPUT", "WAITING_FOR_CANDIDATE", "FAILED", "ERROR", "ABORTED", "ABANDONED"],
    ERROR: ["READY_TO_START", "READY", "STARTING_ASSESSMENT", "INITIALIZING_MONITORING", "ABORTED", "FAILED"],
    FAILED: ["RECOVERING_CONNECTION", "RECONNECTING", "READY_TO_START", "READY", "INITIALIZING", "STARTING_ASSESSMENT", "ABORTED"],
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

  public static isValidTransition(from: InterviewState, to: InterviewState): boolean {
    return this.canTransition(from, to);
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
