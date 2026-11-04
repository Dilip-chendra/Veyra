import { db } from "../db.ts";

export type InterviewState =
  | "SCHEDULED"
  | "READY"
  | "IN_PROGRESS"
  | "WAITING_FOR_INPUT"
  | "PROCESSING_INPUT"
  | "GENERATING_RESPONSE"
  | "PAUSED"
  | "RECONNECTING"
  | "COMPLETED"
  | "ABANDONED"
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
    SCHEDULED: ["READY", "IN_PROGRESS", "PROCESSING_INPUT", "ABANDONED", "FAILED"],
    READY: ["IN_PROGRESS", "WAITING_FOR_INPUT", "PROCESSING_INPUT", "ABANDONED", "FAILED"],
    IN_PROGRESS: [
      "WAITING_FOR_INPUT",
      "PROCESSING_INPUT",
      "PAUSED",
      "RECONNECTING",
      "COMPLETED",
      "ABANDONED",
      "FAILED",
    ],
    WAITING_FOR_INPUT: [
      "PROCESSING_INPUT",
      "PAUSED",
      "RECONNECTING",
      "COMPLETED",
      "ABANDONED",
      "FAILED",
    ],
    PROCESSING_INPUT: [
      "GENERATING_RESPONSE",
      "WAITING_FOR_INPUT", // fallback if generation cancelled
      "COMPLETED",
      "FAILED",
      "RECONNECTING",
    ],
    GENERATING_RESPONSE: [
      "PROCESSING_INPUT", // candidate barge-in or new answer while previous turn response was generating
      "WAITING_FOR_INPUT",
      "COMPLETED",
      "FAILED",
      "RECONNECTING",
    ],
    PAUSED: ["IN_PROGRESS", "WAITING_FOR_INPUT", "COMPLETED", "ABANDONED"],
    RECONNECTING: ["IN_PROGRESS", "WAITING_FOR_INPUT", "FAILED", "ABANDONED"],
    COMPLETED: [], // Terminal state
    ABANDONED: [], // Terminal state
    FAILED: ["RECONNECTING"], // May recover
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

    // Terminal state protection: Completed or Abandoned sessions cannot transition
    if (currentState === "COMPLETED" || currentState === "ABANDONED") {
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
      (targetState === "IN_PROGRESS" ||
        targetState === "PROCESSING_INPUT" ||
        targetState === "WAITING_FOR_INPUT") &&
      !interview.startedAt
    ) {
      updateData.startedAt = new Date();
    } else if (targetState === "COMPLETED" && !interview.completedAt) {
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
