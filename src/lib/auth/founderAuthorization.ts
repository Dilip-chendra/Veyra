import type { NextRequest } from "next/server";
import { getSessionFromRequest, getSession, normalizeEmail } from "../auth.ts";
import { EnvConfig } from "../config/env.ts";
import { db } from "../db.ts";
import { RiskService } from "../services/riskService.ts";
import {
  FOUNDER_EMAIL,
  COFOUNDER_EMAIL,
  hasPermission,
  isFounderEmail,
  isCoFounderEmail,
  isFounderOrCoFounderEmail,
} from "./rbac.ts";
import type { PlatformPermission } from "./rbac.ts";

export {
  FOUNDER_EMAIL,
  COFOUNDER_EMAIL,
  isFounderEmail,
  isCoFounderEmail,
  isFounderOrCoFounderEmail,
  hasPermission,
};

export class FounderAuthorizationError extends Error {
  public statusCode: number;
  constructor(message: string, statusCode: number = 403) {
    super(message);
    this.name = "FounderAuthorizationError";
    this.statusCode = statusCode;
  }
}

export interface AdminAuthContext {
  userId: string;
  email: string;
  name: string;
  role: string;
}

export type FounderContext = AdminAuthContext;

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
   * Helper to retrieve and authenticate user session from NextRequest or cookie store.
   */
  private static async getAuthenticatedUser(req?: NextRequest | Request | any) {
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

    let user: {
      id: string;
      email: string;
      name: string | null;
      emailVerified: Date | null;
      role: string;
    } | null = null;

    try {
      user = await db.user.findUnique({
        where: { id: session.userId },
        select: {
          id: true,
          email: true,
          name: true,
          emailVerified: true,
          role: true,
        },
      });
    } catch (dbErr: any) {
      const allowDegraded = process.env.ALLOW_DEGRADED_JWT_FALLBACK !== "false";
      if (allowDegraded && isFounderEmail(session.email)) {
        return {
          id: session.userId,
          email: session.email,
          name: session.name || "Founder",
          emailVerified: new Date(),
          role: "ADMIN",
        };
      }
      throw new FounderAuthorizationError(
        "Database temporarily unavailable while verifying your account session.",
        503
      );
    }

    if (!user) {
      throw new FounderAuthorizationError("Unauthorized: Account does not exist.", 401);
    }

    return user;
  }

  /**
   * Verifies that the current request is authenticated and strictly belongs to
   * the verified founder account (dilip.madagari@gmail.com).
   *
   * Used for the 3 restricted admin modules:
   * 1. Referrals & Affiliates
   * 2. Member Announcements
   * 3. Platform Observability
   *
   * Rejects any non-founder user (including COFOUNDER) with 403 Forbidden.
   */
  public static async assertFounder(req?: NextRequest | Request | any): Promise<FounderContext> {
    const user = await this.getAuthenticatedUser(req);
    const founderEmail = EnvConfig.getFounderAdminEmail();
    const normalizedUserEmail = normalizeEmail(user.email);

    if (normalizedUserEmail !== founderEmail) {
      // Record security incident for unauthorized access to founder-only restricted resources
      await RiskService.logAbuseEvent({
        userId: user.id,
        eventType: "UNAUTHORIZED_FOUNDER_ACCESS_ATTEMPT",
        severity: "HIGH",
        metadata: {
          attemptedByEmail: user.email,
          attemptedRole: user.role,
          targetFounderEmail: founderEmail,
          path: req?.url || "admin/restricted-module",
        },
        actionTaken: "BLOCKED",
      }).catch(() => {});

      throw new FounderAuthorizationError(
        "Forbidden: You don't have permission to access this section.",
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
      }).catch(() => {});
    }

    return {
      userId: user.id,
      email: user.email,
      name: user.name || "Founder",
      role: "ADMIN",
    };
  }

  /**
   * Verifies that the current request has permission for operational admin features
   * such as Jobs & Internships management, referral pass requests, company branding, etc.
   *
   * Permits BOTH:
   * 1. Platform Founder (dilip.madagari@gmail.com)
   * 2. Platform Co-Founder (sudhavalli.ommurali@gmail.com / COFOUNDER role)
   */
  public static async assertJobsAdmin(req?: NextRequest | Request | any): Promise<AdminAuthContext> {
    return this.assertPermission(req, "jobs_admin");
  }

  /**
   * Alias for operational administrative access
   */
  public static async assertAdminOrCoFounder(req?: NextRequest | Request | any): Promise<AdminAuthContext> {
    return this.assertJobsAdmin(req);
  }

  /**
   * General RBAC permission assertion
   */
  public static async assertPermission(
    req: NextRequest | Request | any,
    permission: PlatformPermission
  ): Promise<AdminAuthContext> {
    const user = await this.getAuthenticatedUser(req);
    const normalizedEmail = normalizeEmail(user.email);

    const allowed = hasPermission(user, permission);
    if (!allowed) {
      await RiskService.logAbuseEvent({
        userId: user.id,
        eventType: "UNAUTHORIZED_PERMISSION_ATTEMPT",
        severity: "MEDIUM",
        metadata: {
          attemptedByEmail: user.email,
          attemptedRole: user.role,
          requiredPermission: permission,
          path: req?.url || "admin/action",
        },
        actionTaken: "BLOCKED",
      }).catch(() => {});

      throw new FounderAuthorizationError(
        "Forbidden: You don't have permission to access this section.",
        403
      );
    }

    // Auto-guarantee role persistence and verification for founder only
    if (normalizedEmail === FOUNDER_EMAIL && (user.role !== "ADMIN" || !user.emailVerified)) {
      await db.user.update({
        where: { id: user.id },
        data: {
          role: "ADMIN",
          trustState: "EMAIL_VERIFIED",
          emailVerified: user.emailVerified || new Date(),
        },
      }).catch(() => {});
    }

    return {
      userId: user.id,
      email: user.email,
      name: user.name || "Founder",
      role: user.role,
    };
  }

  /**
   * Records an auditable administrative change into PostgreSQL
   */
  public static async logAuditAction(params: {
    adminUserId: string;
    adminEmail: string;
    action: string;
    targetType: "PARTNER" | "COMMISSION" | "PAYOUT" | "ATTRIBUTION" | "SYSTEM" | "JOB";
    targetId?: string | null;
    metadata?: Record<string, any>;
  }): Promise<void> {
    try {
      await db.adminAuditLog.create({
        data: {
          adminUserId: params.adminUserId,
          adminEmail: params.adminEmail,
          action: params.action,
          targetType: params.targetType as any,
          targetId: params.targetId || null,
          metadata: JSON.stringify(params.metadata || {}),
        },
      });
    } catch (err: any) {
      console.error("[FounderAuditLog] Failed to persist audit record:", err.message);
    }
  }
}
