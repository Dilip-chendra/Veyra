import type { UserSession } from "../../types/index.ts";
import { db } from "../db.ts";

export class AuthorizationError extends Error {
  public statusCode: number;
  constructor(message: string, statusCode: number = 403) {
    super(message);
    this.name = "AuthorizationError";
    this.statusCode = statusCode;
  }
}

/**
 * Centralized Authorization Service (Phase 1 Tenant Security)
 * 
 * Rules:
 * 1. Candidate owns resource
 * 2. OR resource belongs to candidate's authorized organization AND session is employer of that organization
 * 3. OR session role is ADMIN
 * 
 * EMPLOYER must NEVER act as a global database bypass.
 */
export class AuthorizationService {
  /**
   * Verifies access to an interview session.
   */
  public static canAccessInterview(
    session: UserSession,
    interview: { userId: string; orgId?: string | null }
  ): boolean {
    if (session.role === "ADMIN") return true;
    if (session.userId === interview.userId) return true;

    // Employer access is strictly scoped to the same organization
    if (session.role === "EMPLOYER" && session.orgId && interview.orgId) {
      return session.orgId === interview.orgId;
    }

    return false;
  }

  /**
   * Database-verified interview access check: verifies live OrganizationMember status,
   * active Organization status, and least-privilege TRAINER_RECRUITER assignment scope
   * so revoked members with stale JWT orgId cannot access org interviews.
   */
  public static async canAccessInterviewStrict(
    session: UserSession,
    interview: { userId: string; orgId?: string | null; blueprint?: string | null }
  ): Promise<boolean> {
    if (session.role === "ADMIN") return true;
    if (session.userId === interview.userId) return true;
    if (session.role !== "EMPLOYER" || !session.orgId || !interview.orgId) {
      return false;
    }
    if (session.orgId !== interview.orgId) {
      return false;
    }

    const { buildPrismaTenantStore, resolveTenantContext } = await import(
      "../services/organizationProvisioningService.ts"
    );
    const { canAccessOrgScopedInterview } = await import("../services/tenantAccessService.ts");
    const store = buildPrismaTenantStore();
    try {
      const resolved = await resolveTenantContext(session, interview.orgId, store);
      if (!resolved.organization || !resolved.membership) return false;
      if (resolved.organization.status !== "ACTIVE" || resolved.membership.status !== "ACTIVE") {
        return false;
      }
      return canAccessOrgScopedInterview({
        actor: session,
        membershipRole: resolved.membership.orgRole,
        interview: {
          userId: interview.userId,
          orgId: interview.orgId,
          blueprint: interview.blueprint,
        },
      });
    } catch {
      return false;
    }
  }

  public static assertInterviewAccess(
    session: UserSession,
    interview: { id: string; userId: string; orgId?: string | null }
  ): void {
    if (!this.canAccessInterview(session, interview)) {
      throw new AuthorizationError(
        "Forbidden: You do not have permission to access or modify this interview session.",
        403
      );
    }
  }

  /**
   * Verifies access to candidate resources (resumes, projects, repositories, claims, etc.)
   */
  public static canAccessUserResource(
    session: UserSession,
    resourceUserId: string
  ): boolean {
    if (session.role === "ADMIN") return true;
    return session.userId === resourceUserId;
  }

  public static assertUserResourceAccess(
    session: UserSession,
    resourceUserId: string,
    resourceName: string = "resource"
  ): void {
    if (!this.canAccessUserResource(session, resourceUserId)) {
      throw new AuthorizationError(
        `Forbidden: You do not have permission to access this ${resourceName}.`,
        403
      );
    }
  }

  /**
   * Validates that attached resources (resumeId, projectId, jobDescriptionId) belong to the caller.
   * Prevents cross-tenant resource hijacking during interview creation.
   */
  public static async validateResourceOwnership(
    session: UserSession,
    attachments: {
      resumeId?: string | null;
      projectId?: string | null;
      jobDescriptionId?: string | null;
    }
  ): Promise<void> {
    if (session.role === "ADMIN") return;

    if (attachments.resumeId) {
      const resume = await db.resume.findUnique({
        where: { id: attachments.resumeId },
        select: { userId: true },
      });
      if (!resume || resume.userId !== session.userId) {
        throw new AuthorizationError(
          "Forbidden: Attached resume does not belong to your account.",
          403
        );
      }
    }

    if (attachments.projectId) {
      const project = await db.project.findUnique({
        where: { id: attachments.projectId },
        select: { userId: true },
      });
      if (!project || project.userId !== session.userId) {
        throw new AuthorizationError(
          "Forbidden: Attached project does not belong to your account.",
          403
        );
      }
    }

    if (attachments.jobDescriptionId) {
      const jd = await db.jobDescription.findUnique({
        where: { id: attachments.jobDescriptionId },
        select: { userId: true, orgId: true },
      });
      if (
        !jd ||
        (jd.orgId && session.orgId !== jd.orgId) ||
        (!jd.orgId && jd.userId && jd.userId !== session.userId)
      ) {
        throw new AuthorizationError(
          "Forbidden: Attached job description does not belong to your account or organization.",
          403
        );
      }
    }
  }
}
