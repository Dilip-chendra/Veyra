import { db } from "../db.ts";
import { AuthorizationService, AuthorizationError } from "../auth/authorization.ts";
import { isFounderEmail } from "../auth/rbac.ts";
import { PaymentRequiredError } from "./entitlementService.ts";
import { RateLimitService } from "./rateLimitService.ts";

export type ProtectedResourceType =
  | "INTERVIEW_CREATION"
  | "INTERVIEW_TURN"
  | "TTS_GENERATION"
  | "STT_TOKEN"
  | "CODE_EXECUTION"
  | "REPORT_VIEW";

export class ResourceAccessService {
  /**
   * Centralized access policy checker evaluating authentication, verification,
   * tenant ownership, risk state, and rate limits before expensive work begins.
   */
  public static async assertCanAccess(params: {
    userId: string;
    resource: ProtectedResourceType;
    interviewId?: string;
    orgId?: string | null;
    sessionRole?: string;
  }): Promise<void> {
    const { userId, resource, interviewId, orgId, sessionRole = "CANDIDATE" } = params;

    // 1. Fetch user status
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        trustState: true,
        phoneVerified: true,
      },
    });

    if (!user) {
      throw new AuthorizationError("Unauthorized: Account does not exist.", 401);
    }

    const isFounder = isFounderEmail(user.email);

    if (!isFounder && user.trustState === "SUSPENDED") {
      throw new AuthorizationError(
        "Account suspended due to policy violations. Please contact support.",
        403
      );
    }

    // 2. Resource-Specific Ownership & Policy Enforcement
    if (interviewId) {
      const interview = await db.interview.findUnique({
        where: { id: interviewId },
        select: { id: true, userId: true, orgId: true, status: true },
      });

      if (!interview) {
        throw new AuthorizationError("Interview session not found.", 404);
      }

      AuthorizationService.assertInterviewAccess(
        { userId, email: user.email || "", name: "", role: (user.role || sessionRole) as any, orgId },
        interview
      );
    }

    // Founder account has unlimited operations across all interview, voice, code & report endpoints
    if (isFounder) {
      return;
    }

    // 3. Expensive Resource Rate Limiting & Risk Gates
    switch (resource) {
      case "INTERVIEW_CREATION": {
        // Enforce rate limit: max 5 interview creations per 15 mins per user
        await RateLimitService.assertRateLimit(
          `create_iv:${userId}`,
          5,
          900,
          "Too many interview sessions created recently. Please finish existing sessions."
        );
        break;
      }

      case "INTERVIEW_TURN": {
        // Enforce rate limit: max 30 turns per minute per interview session
        if (interviewId) {
          await RateLimitService.assertRateLimit(
            `turn_iv:${interviewId}`,
            30,
            60,
            "Turn rate limit exceeded. Please wait a moment between responses."
          );
        }
        break;
      }

      case "TTS_GENERATION": {
        // TTS voice synthesis: max 25 calls per minute per user
        await RateLimitService.assertRateLimit(
          `tts_user:${userId}`,
          25,
          60,
          "Voice generation rate limit exceeded. Please wait a moment."
        );
        break;
      }

      case "STT_TOKEN": {
        // STT token minting: max 10 requests per 5 minutes per user
        await RateLimitService.assertRateLimit(
          `stt_token:${userId}`,
          10,
          300,
          "Speech recognition session limit exceeded. Please wait."
        );
        break;
      }

      case "CODE_EXECUTION": {
        // Code execution sandbox: max 10 executions per minute per user
        await RateLimitService.assertRateLimit(
          `code_exec:${userId}`,
          10,
          60,
          "Code execution limit exceeded. Please wait a moment."
        );
        break;
      }

      case "REPORT_VIEW": {
        // Report view: max 20 fetches per 5 minutes
        await RateLimitService.assertRateLimit(
          `report_view:${userId}`,
          20,
          300,
          "Report access rate limit exceeded."
        );
        break;
      }
    }
  }
}
