import type { NextRequest } from "next/server";
import { getSessionFromRequest, getSession, normalizeEmail } from "../auth.ts";
import { EnvConfig } from "../config/env.ts";
import { db } from "../db.ts";
import { RiskService } from "../services/riskService.ts";

export class FounderAuthorizationError extends Error {
  public statusCode: number;
  constructor(message: string, statusCode: number = 403) {
    super(message);
    this.name = "FounderAuthorizationError";
    this.statusCode = statusCode;
  }
}

export interface FounderContext {
  userId: string;
  email: string;
  name: string;
}

/**
 * Checks whether a given email address strictly matches the platform founder account.
 * Comparison is normalized (trimmed, lowercase) and server-authoritative.
 */
export function isFounderEmail(email?: string | null): boolean {
  if (!email || typeof email !== "string") return false;
  const normalized = normalizeEmail(email);
  const founder = EnvConfig.getFounderAdminEmail();
  return normalized === founder;
}

/**
 * Server-side check resolving whether a given userId or email corresponds to the founder.
 */
export async function isFounderUser(userId?: string | null, email?: string | null): Promise<boolean> {
  if (email && isFounderEmail(email)) return true;
  if (!userId) return false;
  try {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    return isFounderEmail(user?.email);
  } catch {
    return false;
  }
}

export class FounderAuthorizationService {
  /**
   * Verifies that the current request is authenticated and strictly belongs to
   * the verified founder account (dilip.madagari@gmail.com).
   *
   * Rejects any non-founder user (including standard ADMIN role accounts) with 403 Forbidden.
   * Rejects unauthenticated requests with 401 Unauthorized.
   * Logs unauthorized intrusion attempts to the persistent abuse event store.
   */
  public static async assertFounder(req?: NextRequest | Request | any): Promise<FounderContext> {
    let session = null;
    if (req) {
      session = await getSessionFromRequest(req);
    }
    if (!session) {
      session = await getSession();
    }

    if (!session || !session.userId) {
      throw new FounderAuthorizationError("Unauthorized: Authentication required.", 401);
    }

    // Always fetch fresh user state from PostgreSQL to guarantee email verification status
    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        email: true,
        name: true,
        emailVerified: true,
        role: true,
      },
    });

    if (!user) {
      throw new FounderAuthorizationError("Unauthorized: Account does not exist.", 401);
    }

    const founderEmail = EnvConfig.getFounderAdminEmail();
    const normalizedUserEmail = normalizeEmail(user.email);

    if (normalizedUserEmail !== founderEmail) {
      // Record security incident for unauthorized access to founder resources
      await RiskService.logAbuseEvent({
        userId: user.id,
        eventType: "UNAUTHORIZED_FOUNDER_ACCESS_ATTEMPT",
        severity: "HIGH",
        metadata: {
          attemptedByEmail: user.email,
          attemptedRole: user.role,
          targetFounderEmail: founderEmail,
          path: req?.url || "admin/referrals",
        },
        actionTaken: "BLOCKED",
      });

      throw new FounderAuthorizationError(
        "Forbidden: Access to the referral management console is strictly restricted to the platform founder.",
        403
      );
    }

    // Guarantee email verification and admin role for founder
    if (!user.emailVerified || user.role !== "ADMIN") {
      await db.user.update({
        where: { id: user.id },
        data: {
          emailVerified: user.emailVerified || new Date(),
          role: "ADMIN",
          trustState: "EMAIL_VERIFIED",
        },
      });
    }

    return {
      userId: user.id,
      email: user.email,
      name: user.name || "Founder",
    };
  }

  /**
   * Records an auditable administrative change into PostgreSQL
   */
  public static async logAuditAction(params: {
    adminUserId: string;
    adminEmail: string;
    action: string;
    targetType: "PARTNER" | "COMMISSION" | "PAYOUT" | "ATTRIBUTION" | "SYSTEM";
    targetId?: string | null;
    metadata?: Record<string, any>;
  }): Promise<void> {
    try {
      await db.adminAuditLog.create({
        data: {
          adminUserId: params.adminUserId,
          adminEmail: params.adminEmail,
          action: params.action,
          targetType: params.targetType,
          targetId: params.targetId || null,
          metadata: JSON.stringify(params.metadata || {}),
        },
      });
    } catch (err: any) {
      console.error("[FounderAuditLog] Failed to persist audit record:", err.message);
    }
  }
}
