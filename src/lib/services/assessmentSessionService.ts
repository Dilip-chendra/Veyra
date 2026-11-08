import crypto from "crypto";
import type { AssessmentPolicyTier } from "../../types/index.ts";

export interface AssessmentSessionPayload {
  assessmentId: string;
  userId: string;
  orgId?: string | null;
  policyTier: AssessmentPolicyTier;
  sessionId: string;
  issuedAt: number;
  expiresAt: number;
}

interface ActiveSessionRecord {
  sessionId: string;
  userId: string;
  lastHeartbeat: number;
  ipAddress?: string;
  userAgent?: string;
}

export class AssessmentSessionService {
  private static SECRET =
    process.env.ASSESSMENT_SESSION_SECRET ||
    process.env.JWT_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "veyra-enterprise-assessment-secret-key-prod-994";

  // In-memory active session tracker for real-time concurrency detection
  private static activeSessions = new Map<string, ActiveSessionRecord>();

  /**
   * Generates a cryptographically signed assessment session token (HMAC-SHA256).
   */
  public static signAssessmentToken(params: {
    assessmentId: string;
    userId: string;
    orgId?: string | null;
    policyTier?: AssessmentPolicyTier;
    durationMinutes?: number;
  }): { token: string; sessionId: string; expiresAt: number } {
    const { assessmentId, userId, orgId = null, policyTier = "PROCTORED", durationMinutes = 45 } = params;
    const sessionId = `asess_${Date.now()}_${crypto.randomBytes(6).toString("hex")}`;
    const issuedAt = Date.now();
    // Expiration: assessment duration + 15 minute grace period for setup and review
    const expiresAt = issuedAt + (durationMinutes + 15) * 60 * 1000;

    const payload: AssessmentSessionPayload = {
      assessmentId,
      userId,
      orgId,
      policyTier,
      sessionId,
      issuedAt,
      expiresAt,
    };

    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature = crypto
      .createHmac("sha256", this.SECRET)
      .update(encodedPayload)
      .digest("base64url");

    return {
      token: `${encodedPayload}.${signature}`,
      sessionId,
      expiresAt,
    };
  }

  /**
   * Verifies an assessment session token and extracts validated payload.
   */
  public static verifyAssessmentToken(token: string): AssessmentSessionPayload | null {
    if (!token || typeof token !== "string") return null;

    const parts = token.trim().split(".");
    if (parts.length !== 2) return null;

    const [encodedPayload, receivedSignature] = parts;

    const expectedSignature = crypto
      .createHmac("sha256", this.SECRET)
      .update(encodedPayload)
      .digest("base64url");

    // Timing-safe comparison to prevent timing attacks
    const sigA = Buffer.from(receivedSignature);
    const sigB = Buffer.from(expectedSignature);
    if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
      return null;
    }

    try {
      const payload: AssessmentSessionPayload = JSON.parse(
        Buffer.from(encodedPayload, "base64url").toString("utf8")
      );

      // Check expiry
      if (Date.now() > payload.expiresAt) {
        return null;
      }

      return payload;
    } catch {
      return null;
    }
  }

  /**
   * Registers a heartbeat and detects concurrent active sessions for the same assessment.
   * If two distinct sessionIds heartbeat for the same assessmentId within 45s, a concurrent access flag is raised.
   */
  public static registerHeartbeat(params: {
    assessmentId: string;
    userId: string;
    sessionId: string;
    ipAddress?: string;
    userAgent?: string;
  }): { isConcurrent: boolean; hasConcurrentSession: boolean; originalSessionId?: string } {
    const { assessmentId, userId, sessionId, ipAddress, userAgent } = params;
    const now = Date.now();

    const existing = this.activeSessions.get(assessmentId);

    // Active session threshold: 45 seconds
    if (existing && existing.sessionId !== sessionId && now - existing.lastHeartbeat < 45000) {
      // Detected concurrent session attempt
      return {
        isConcurrent: true,
        hasConcurrentSession: true,
        originalSessionId: existing.sessionId,
      };
    }

    // Update active session record
    this.activeSessions.set(assessmentId, {
      sessionId,
      userId,
      lastHeartbeat: now,
      ipAddress,
      userAgent,
    });

    return { isConcurrent: false, hasConcurrentSession: false };
  }

  /**
   * Cleanly closes and removes active session tracking on completion or exit.
   */
  public static terminateSession(assessmentId: string, sessionId?: string): void {
    const existing = this.activeSessions.get(assessmentId);
    if (!sessionId || (existing && existing.sessionId === sessionId)) {
      this.activeSessions.delete(assessmentId);
    }
  }

  /**
   * Cleans up stale sessions (> 30 minutes inactivity).
   */
  public static cleanupStaleSessions(): void {
    const now = Date.now();
    for (const [id, record] of this.activeSessions.entries()) {
      if (now - record.lastHeartbeat > 30 * 60 * 1000) {
        this.activeSessions.delete(id);
      }
    }
  }
}
