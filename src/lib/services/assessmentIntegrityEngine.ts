import type {
  IntegrityAuditEvent,
  IntegritySummary,
  IntegrityRiskTier,
  AssessmentPolicyTier,
} from "../../types/index.ts";

export interface IntegrityIndicator {
  layer: string;
  signalName: string;
  severity: "INFO" | "LOW" | "MEDIUM" | "ELEVATED" | "CRITICAL";
  confidence: "LOW" | "MEDIUM" | "HIGH";
  count: number;
  description: string;
  evidenceTimestamp?: number;
}

export interface AssessmentRiskEvaluation {
  assessmentId: string;
  riskTier: IntegrityRiskTier;
  compositeRiskScore: number; // 0-100 (0 is cleanest, 100 is highest anomaly density)
  adherenceScore: number; // 0-100 (100 is cleanest)
  indicators: IntegrityIndicator[];
  summaryStatement: string;
  policyCompliance: {
    policyTier: AssessmentPolicyTier;
    compliant: boolean;
    violationsCount: number;
  };
  recommendation: "PROCEED" | "REVIEW_NOTED" | "MANUAL_AUDIT_RECOMMENDED" | "INVESTIGATION_REQUIRED";
}

export class AssessmentIntegrityEngine {
  /**
   * Evaluates comprehensive assessment integrity based on recorded audit events and telemetry.
   *
   * Invariant: Never declares a candidate "guilty of cheating".
   * Formulates transparent, evidence-backed indicators with severity and confidence ratings.
   */
  public static evaluateSession(params: {
    assessmentId: string;
    summary: IntegritySummary;
    policyTier?: AssessmentPolicyTier;
  }): AssessmentRiskEvaluation {
    const { assessmentId, summary, policyTier = "PROCTORED" } = params;
    const indicators: IntegrityIndicator[] = [];

    let riskScore = 0;

    // 1. Browser Fullscreen Adherence
    if (summary.fullscreenExits > 0) {
      const exitSeverity = summary.fullscreenExits >= 4 ? "ELEVATED" : summary.fullscreenExits >= 2 ? "MEDIUM" : "LOW";
      riskScore += summary.fullscreenExits * 8;
      indicators.push({
        layer: "Browser Environment",
        signalName: "FULLSCREEN_EXIT",
        severity: exitSeverity,
        confidence: "HIGH",
        count: summary.fullscreenExits,
        description: `Candidate exited fullscreen mode ${summary.fullscreenExits} time(s). Interaction was halted until recovery.`,
      });
    }

    // 2. Tab Visibility & Window Blur
    if (summary.tabSwitches > 0) {
      const tabSeverity = summary.tabSwitches >= 5 ? "ELEVATED" : summary.tabSwitches >= 2 ? "MEDIUM" : "LOW";
      riskScore += summary.tabSwitches * 6;
      indicators.push({
        layer: "Browser Environment",
        signalName: "TAB_HIDDEN",
        severity: tabSeverity,
        confidence: "HIGH",
        count: summary.tabSwitches,
        description: `Browser tab visibility loss recorded ${summary.tabSwitches} time(s) during conversational answering.`,
      });
    }

    // 3. Clipboard Pastes & Instant Insertion
    if (summary.pastesRecorded > 0) {
      const pasteSeverity = summary.pastesRecorded >= 3 ? "ELEVATED" : "MEDIUM";
      riskScore += summary.pastesRecorded * 10;
      indicators.push({
        layer: "Input & Behavioral",
        signalName: "PASTE_DETECTED",
        severity: pasteSeverity,
        confidence: "HIGH",
        count: summary.pastesRecorded,
        description: `External clipboard paste event recorded on ${summary.pastesRecorded} answer field(s).`,
      });
    }

    // 4. Camera & Attention Anomalies
    if (summary.cameraAnomalies > 0) {
      const camSeverity = summary.cameraAnomalies >= 4 ? "ELEVATED" : "LOW";
      riskScore += summary.cameraAnomalies * 5;
      indicators.push({
        layer: "Vision & Presence",
        signalName: "CAMERA_ANOMALY",
        severity: camSeverity,
        confidence: "MEDIUM",
        count: summary.cameraAnomalies,
        description: `Sustained gaze or head orientation deviation recorded ${summary.cameraAnomalies} time(s). (May occur when thinking or using multi-monitor setups).`,
      });
    }

    // 4b. Secondary Device / Mobile Phone Detection
    const phoneCount = summary.phoneDetections || 0;
    if (phoneCount > 0) {
      const phoneSeverity = phoneCount >= 2 ? "CRITICAL" : "ELEVATED";
      riskScore += phoneCount * 25;
      indicators.push({
        layer: "Vision & Object Detection",
        signalName: "PHONE_DETECTED",
        severity: phoneSeverity,
        confidence: "HIGH",
        count: phoneCount,
        description: `Secondary electronic mobile device detected in camera field across ${phoneCount} interval(s). Review proctoring telemetry frames.`,
      });
    }

    // 4c. Downward Reading Glances Pattern
    const readingCount = summary.readingGlancesCount || 0;
    if (readingCount > 0) {
      const readingSeverity = readingCount >= 3 ? "MEDIUM" : "LOW";
      riskScore += Math.min(24, readingCount * 8);
      indicators.push({
        layer: "Vision & Presence",
        signalName: "DOWNWARD_READING_DETECTED",
        severity: readingSeverity,
        confidence: "MEDIUM",
        count: readingCount,
        description: `Repeated downward vertical reading posture detected (${readingCount} time(s)). Adaptive technical follow-up questions initiated.`,
      });
    }

    // 5. Multi-Face Detection
    const multiFaceCount = summary.multiFaceEvents || 0;
    if (multiFaceCount > 0) {
      riskScore += multiFaceCount * 18;
      indicators.push({
        layer: "Vision & Presence",
        signalName: "MULTI_FACE_DETECTED",
        severity: "ELEVATED",
        confidence: "MEDIUM",
        count: multiFaceCount,
        description: `Multiple face profiles observed simultaneously in camera view across ${multiFaceCount} interval(s).`,
      });
    }

    // 5b. Blocked Paste Attempts (Strict Policy Enforcement)
    const blockedCount = summary.blockedPastesCount || 0;
    if (blockedCount > 0) {
      riskScore += blockedCount * 10;
      indicators.push({
        layer: "Input & Behavioral",
        signalName: "PASTE_BLOCKED",
        severity: blockedCount >= 3 ? "ELEVATED" : "MEDIUM",
        confidence: "HIGH",
        count: blockedCount,
        description: `${blockedCount} external paste attempt(s) intercepted and blocked under strict assessment policy.`,
      });
    }

    // 5c. Suspicious Code Insertions
    const suspiciousInsertions = summary.suspiciousInsertionsCount || 0;
    if (suspiciousInsertions > 0) {
      riskScore += suspiciousInsertions * 15;
      indicators.push({
        layer: "Code Integrity",
        signalName: "LARGE_CODE_INSERTION",
        severity: "MEDIUM",
        confidence: "HIGH",
        count: suspiciousInsertions,
        description: `Discontinuous code growth: ${suspiciousInsertions} high-volume burst insertion(s) detected without organic typing progression.`,
      });
    }

    // 6. Code Similarity
    const similarity = summary.codeSimilarityScore || 0;
    if (similarity >= 85) {
      riskScore += 25;
      indicators.push({
        layer: "Code Integrity",
        signalName: "CODE_SIMILARITY_FLAG",
        severity: "ELEVATED",
        confidence: "HIGH",
        count: 1,
        description: `Submitted code displays ${similarity}% structural similarity to benchmark solutions. Verbal code defense recommended.`,
      });
    }

    // 7. Concurrent Sessions
    const concurrentCount = summary.concurrentSessions || 0;
    if (concurrentCount > 0) {
      riskScore += 35;
      indicators.push({
        layer: "Session Security",
        signalName: "CONCURRENT_SESSION_DETECTED",
        severity: "CRITICAL",
        confidence: "HIGH",
        count: concurrentCount,
        description: `Simultaneous active assessment sessions detected across multiple clients.`,
      });
    }

    // Clamp risk score to 0-100
    const compositeRiskScore = Math.min(100, Math.max(0, riskScore));
    const adherenceScore = Math.max(0, 100 - compositeRiskScore);

    // Determine Risk Tier
    let riskTier: IntegrityRiskTier = "LOW";
    let recommendation: AssessmentRiskEvaluation["recommendation"] = "PROCEED";
    let summaryStatement = "Assessment conducted with high environment adherence. Telemetry indicates standard authentic candidate engagement.";

    if (compositeRiskScore >= 65 || concurrentCount > 0) {
      riskTier = "CRITICAL";
      recommendation = "INVESTIGATION_REQUIRED";
      summaryStatement = "Multiple independent high-severity integrity signals recorded. Dedicated human review required before making consequential decisions.";
    } else if (compositeRiskScore >= 35 || summary.fullscreenExits >= 3) {
      riskTier = "HIGH";
      recommendation = "MANUAL_AUDIT_RECOMMENDED";
      summaryStatement = "Several environment deviations noted during assessment. Reviewer verification recommended.";
    } else if (compositeRiskScore >= 15 || summary.tabSwitches >= 2) {
      riskTier = "MEDIUM";
      recommendation = "REVIEW_NOTED";
      summaryStatement = "Minor isolated focus shifts recorded. No evidence of systemic integrity breach.";
    }

    return {
      assessmentId,
      riskTier,
      compositeRiskScore,
      adherenceScore,
      indicators,
      summaryStatement,
      policyCompliance: {
        policyTier,
        compliant: riskTier === "LOW" || riskTier === "MEDIUM",
        violationsCount: indicators.length,
      },
      recommendation,
    };
  }
}
