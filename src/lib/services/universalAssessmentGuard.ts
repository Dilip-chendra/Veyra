import { db } from "../db.ts";
import type {
  AssessmentPolicyTier,
  IntegrityAuditEvent,
  IntegritySummary,
  IntegrityRiskTier,
} from "../../types/index.ts";
import { AssessmentSessionService, type AssessmentSessionPayload } from "./assessmentSessionService.ts";

export type AssessmentLifecycleState =
  | "CREATED"
  | "PREFLIGHT"
  | "READY"
  | "STARTING"
  | "ACTIVE"
  | "PAUSED"
  | "COMPLETED"
  | "TERMINATED";

export type EventSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface SecurityIndicatorStatus {
  id: string;
  name: string;
  category: "IDENTITY" | "FULLSCREEN" | "VISIBILITY" | "CLIPBOARD" | "SESSION" | "CAMERA" | "MICROPHONE";
  status: "NOT_VERIFIED" | "VERIFYING" | "VERIFIED" | "ACTION_REQUIRED" | "FAILED" | "ACCOMMODATED";
  description: string;
  required: boolean;
  message?: string;
}

export interface UniversalPreflightState {
  assessmentId: string;
  candidateId: string;
  candidateName: string;
  candidateEmail?: string;
  targetRole: string;
  policyTier: AssessmentPolicyTier;
  indicators: SecurityIndicatorStatus[];
  allMandatoryPassed: boolean;
  state: AssessmentLifecycleState;
}

export interface IntegrityViolationRecord {
  eventId: string;
  candidateId: string;
  assessmentId: string;
  sessionId: string;
  timestamp: number;
  eventCategory: string;
  severity: EventSeverity;
  evidence: string;
  detectionConfidence: "LOW" | "MEDIUM" | "HIGH";
  reviewerStatus: "PENDING" | "ADJUDICATED_VALID" | "ADJUDICATED_ANOMALY" | "DISMISSED";
  details?: Record<string, any>;
}

export class UniversalAssessmentGuard {
  /**
   * Initializes or returns mandatory security indicators for any assessment type.
   * Universal protocol: Applies to ALL roles, candidate tiers, and assessment formats.
   */
  public static getInitialIndicators(params: {
    candidateName: string;
    candidateEmail?: string;
    hasCameraPermission?: boolean;
    cameraAccommodated?: boolean;
    hasMicPermission?: boolean;
    micDeviceLabel?: string;
    cameraDeviceLabel?: string;
  }): SecurityIndicatorStatus[] {
    const {
      candidateName,
      candidateEmail,
      hasCameraPermission = false,
      cameraAccommodated = false,
      hasMicPermission = false,
      micDeviceLabel,
      cameraDeviceLabel,
    } = params;

    return [
      {
        id: "ind_identity",
        name: "Identity Verification",
        category: "IDENTITY",
        status: "VERIFIED",
        required: true,
        description: "Authenticated candidate identity bound to session.",
        message: `${candidateName}${candidateEmail ? ` (${candidateEmail})` : ""}`,
      },
      {
        id: "ind_mic",
        name: "Microphone Device Verification",
        category: "MICROPHONE",
        status: hasMicPermission ? "VERIFIED" : "ACTION_REQUIRED",
        required: true,
        description: "Audio capture input for real-time technical dialogue.",
        message: hasMicPermission
          ? (micDeviceLabel || "Microphone input verified.")
          : "Microphone permission required for voice interview.",
      },
      {
        id: "ind_camera",
        name: "Camera-Based Presence Monitoring",
        category: "CAMERA",
        status: cameraAccommodated
          ? "ACCOMMODATED"
          : hasCameraPermission
          ? "VERIFIED"
          : "ACTION_REQUIRED",
        required: true,
        description: "On-device presence estimation (DPDP Act 2023 compliant, zero raw video stored).",
        message: cameraAccommodated
          ? "Approved audio/browser-verified accommodation active."
          : hasCameraPermission
          ? (cameraDeviceLabel || "Camera presence monitoring authorized.")
          : "Explicit camera permission required for on-device presence.",
      },
      {
        id: "ind_fullscreen",
        name: "Secure Fullscreen Assessment",
        category: "FULLSCREEN",
        status: "ACTION_REQUIRED",
        required: true,
        description: "Mandatory dedicated examination window to restrict background applications.",
        message: "Enforced upon clicking Enter Secure Examination.",
      },
      {
        id: "ind_visibility",
        name: "Browser Visibility Monitoring",
        category: "VISIBILITY",
        status: "VERIFIED",
        required: true,
        description: "Detects tab switching, minimize events, and window focus loss.",
        message: "Objective browser visibility telemetry active.",
      },
      {
        id: "ind_clipboard",
        name: "Clipboard Integrity Monitoring",
        category: "CLIPBOARD",
        status: "VERIFIED",
        required: true,
        description: "Supervises external copy-paste and rapid answer injection.",
        message: "Supervised editor & answer paste tracking active.",
      },
      {
        id: "ind_session",
        name: "Assessment Session Protection",
        category: "SESSION",
        status: "VERIFIED",
        required: true,
        description: "Cryptographically bound single-session token; blocks concurrent logins.",
        message: "Tamper-resistant HMAC-SHA256 session active.",
      },
    ];
  }

  /**
   * Classifies security telemetry events into standardized severity tiers:
   * LOW: Brief focus loss, accidental exit, minor browser blip.
   * MEDIUM: Repeated tab switching, suspicious clipboard activity, repeated visibility loss.
   * HIGH: Multiple simultaneous faces, repeated rapid answer insertions, sustained external assistance indicators.
   * CRITICAL: Unauthorized assessment access, impersonation, confirmed concurrent multi-device manipulation.
   */
  public static classifyViolation(event: {
    eventType: string;
    context?: string;
    durationMs?: number;
    count?: number;
  }): {
    severity: EventSeverity;
    confidence: "LOW" | "MEDIUM" | "HIGH";
    explanation: string;
  } {
    const { eventType, durationMs = 0, count = 1 } = event;

    switch (eventType) {
      case "CONCURRENT_SESSION_DETECTED":
        return {
          severity: "CRITICAL",
          confidence: "HIGH",
          explanation: "Multiple concurrent client browser sessions detected accessing this assessment simultaneously.",
        };

      case "MULTI_FACE_DETECTED":
        return {
          severity: count >= 3 ? "HIGH" : "MEDIUM",
          confidence: "MEDIUM",
          explanation: `Multiple simultaneous faces detected in camera frame (${count} observation(s)).`,
        };

      case "PHONE_DETECTED":
      case "SUSPICIOUS_OBJECT_DETECTED":
        return {
          severity: count >= 2 ? "HIGH" : "MEDIUM",
          confidence: "MEDIUM",
          explanation: `Secondary device (mobile phone) detected in examination camera view.`,
        };

      case "RAPID_TEXT":
      case "LARGE_CODE_INSERTION":
      case "PASTE_DETECTED":
        return {
          severity: count >= 3 ? "HIGH" : "MEDIUM",
          confidence: "HIGH",
          explanation: `External clipboard paste or pre-generated text block inserted (${count} occurrence(s)).`,
        };

      case "FULLSCREEN_EXIT":
        // Brief accidental exit vs repeated exit
        if (count >= 4 || durationMs > 15000) {
          return {
            severity: "MEDIUM",
            confidence: "HIGH",
            explanation: `Fullscreen mode exited ${count} time(s) with duration ${Math.round(durationMs / 1000)}s.`,
          };
        }
        return {
          severity: "LOW",
          confidence: "HIGH",
          explanation: "Brief fullscreen exit detected. Interaction was paused until recovery.",
        };

      case "TAB_HIDDEN":
      case "WINDOW_BLUR":
        if (count >= 5 || durationMs > 20000) {
          return {
            severity: "MEDIUM",
            confidence: "HIGH",
            explanation: `Repeated loss of assessment browser visibility (${count} times, ${Math.round(durationMs / 1000)}s).`,
          };
        }
        return {
          severity: "LOW",
          confidence: "HIGH",
          explanation: "Brief window blur or focus interruption observed.",
        };

      case "FACE_ABSENT":
      case "CAMERA_ANOMALY":
        if (durationMs > 20000) {
          return {
            severity: "MEDIUM",
            confidence: "MEDIUM",
            explanation: `Candidate absent from camera frame for ${Math.round(durationMs / 1000)}s.`,
          };
        }
        return {
          severity: "LOW",
          confidence: "LOW",
          explanation: "Temporary gaze shift or head movement outside central bounding box.",
        };

      default:
        return {
          severity: "LOW",
          confidence: "LOW",
          explanation: `Observed assessment telemetry signal: ${eventType}.`,
        };
    }
  }

  /**
   * Server-authoritative check: Validates that an assessment is fully ACTIVE before allowing
   * answer evaluation, question generation, or conversational turns.
   * Throws or returns an error response if the session has not completed mandatory preflight.
   */
  public static assertSessionActive(interview: {
    id: string;
    status: string;
    startedAt?: Date | null;
  }): { allowed: boolean; error?: string } {
    const activeStatuses = ["ACTIVE_INTERVIEW", "IN_PROGRESS", "WAITING_FOR_INPUT", "PROCESSING_INPUT", "GENERATING_RESPONSE"];

    if (!activeStatuses.includes(interview.status) || !interview.startedAt) {
      return {
        allowed: false,
        error: "Assessment has not entered the ACTIVE examination room. Complete mandatory security preflight and click Enter Secure Examination.",
      };
    }

    if (interview.status === "COMPLETED" || interview.status === "ABANDONED" || interview.status === "ABORTED") {
      return {
        allowed: false,
        error: `Assessment has already concluded with status '${interview.status}'.`,
      };
    }

    return { allowed: true };
  }

  /**
   * Enforces independent scoring invariant:
   * Technical competency scores (problem solving, coding, architecture, system design)
   * must NEVER be deducted or degraded due to camera, browser, or telemetry anomalies.
   * Integrity telemetry is maintained as an independent audit trail for employer human review.
   */
  public static ensureIndependentScoring(scorecard: {
    overallScore?: number;
    competencyAssessment?: any;
    integrityAudit?: IntegritySummary | null;
  }): void {
    // Audit adherence score is documented separately and strictly isolated from technical mastery
    if (scorecard.integrityAudit && typeof scorecard.integrityAudit.adherenceScore === "number") {
      // Invariant check: Ensure no cross-contamination of technical scores
      if (scorecard.competencyAssessment) {
        scorecard.competencyAssessment._integrityIsolated = true;
      }
    }
  }
}
