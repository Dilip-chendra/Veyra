import { db } from "../db.ts";
import type { UserSession } from "../../types/index.ts";
import { AuthorizationError } from "../auth/authorization.ts";

export interface CreateOrgParams {
  name: string;
  slug?: string;
}

export interface CreateRoleParams {
  title: string;
  department?: string;
  seniority?: string;
  requiredSkills?: string[];
  rubricCriteria?: { competency: string; weight: number; targetEvidence: string }[];
  rawJobDescription?: string;
}

export interface InviteCandidateParams {
  candidateEmail: string;
  candidateName?: string;
  jobDescriptionId?: string;
  roleTitle?: string;
  durationMinutes?: number;
  difficulty?: string;
}

export class OrganizationService {
  /**
   * Slugify helper
   */
  public static slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  /**
   * Resolves the organization for a user.
   */
  public static async getUserOrganization(userId: string) {
    if (!userId) return null;

    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        orgId: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            plan: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user || !user.orgId || !user.organization) {
      return null;
    }

    return {
      organization: user.organization,
      userRole: user.role === "ADMIN" ? "ADMIN" : user.role === "CANDIDATE" ? "RECRUITER" : user.role,
    };
  }

  /**
   * Creates a dedicated hiring organization for a user and sets them as OWNER/EMPLOYER.
   */
  public static async createOrganization(userId: string, params: CreateOrgParams) {
    const rawName = (params.name || "").trim();
    if (!rawName) {
      throw new Error("Organization name is required");
    }

    const baseSlug = this.slugify(rawName) || "org";
    const uniqueSuffix = Math.random().toString(36).substring(2, 7);
    const slug = `${baseSlug}-${uniqueSuffix}`;

    return db.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: rawName,
          slug,
          plan: "FREE",
        },
      });

      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          orgId: org.id,
          role: "EMPLOYER",
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          orgId: true,
        },
      });

      // Audit event
      await tx.auditEvent.create({
        data: {
          userId,
          orgId: org.id,
          action: "ORGANIZATION_CREATED",
          details: JSON.stringify({ orgId: org.id, orgName: org.name }),
        },
      }).catch(() => {});

      return {
        organization: org,
        user: updatedUser,
      };
    });
  }

  /**
   * Retrieves active role requisitions strictly scoped to the given organization.
   */
  public static async getRoleRequisitions(orgId: string) {
    if (!orgId) return [];

    return db.jobDescription.findMany({
      where: { orgId },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Retrieves candidate pipeline and scorecards strictly scoped to the given organization.
   * Personal practice interviews with null or foreign orgId are never returned.
   */
  public static async getCandidatePipeline(orgId: string) {
    if (!orgId) return [];

    return db.interview.findMany({
      where: { orgId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        jobDescription: { select: { id: true, title: true, role: true } },
        report: { select: { id: true, overallSummary: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Opens a new role requisition scoped strictly to the authorized organization.
   */
  public static async createRoleRequisition(
    orgId: string,
    userId: string,
    params: CreateRoleParams
  ) {
    if (!orgId) {
      throw new AuthorizationError("Cannot create a role requisition without an authorized organization.", 403);
    }

    const title = (params.title || "").trim();
    if (!title) {
      throw new Error("Role title is required");
    }

    const department = params.department || "Engineering";
    const seniority = params.seniority || "Senior";
    const requiredSkills = params.requiredSkills || ["Distributed Systems", "Concurrency", "Database Architecture"];
    const rubricCriteria = params.rubricCriteria || [
      { competency: "System Architecture", weight: 40, targetEvidence: "Proven trade-off justification" },
      { competency: "Failure Resilience", weight: 30, targetEvidence: "Circuit breakers and recovery" },
      { competency: "Ownership", weight: 30, targetEvidence: "Accountability for technical decisions" },
    ];
    const rawJobDescription = params.rawJobDescription || `Role: ${title}\nSeniority: ${seniority}\nDepartment: ${department}`;

    const org = await db.organization.findUnique({
      where: { id: orgId },
      select: { name: true },
    });

    return db.jobDescription.create({
      data: {
        orgId,
        userId,
        title,
        company: org?.name || "Organization",
        rawText: rawJobDescription,
        role: title,
        seniority,
        requiredSkills: JSON.stringify(requiredSkills),
        preferredSkills: JSON.stringify([]),
        responsibilities: JSON.stringify([]),
        technicalCompetencies: JSON.stringify(rubricCriteria.map((r) => r.competency)),
        behavioralCompetencies: JSON.stringify(["Technical Communication", "Ownership"]),
      },
    });
  }

  /**
   * Invites a candidate to take an AI interview bound strictly to the organization's requisition.
   */
  public static async inviteCandidate(
    orgId: string,
    recruiterSession: UserSession,
    params: InviteCandidateParams
  ) {
    if (!orgId) {
      throw new AuthorizationError("Cannot invite candidates without an authorized organization.", 403);
    }

    const candidateEmail = (params.candidateEmail || "").trim().toLowerCase();
    if (!candidateEmail || !candidateEmail.includes("@")) {
      throw new Error("Valid candidate email is required");
    }

    const candidateName = (params.candidateName || "").trim() || candidateEmail.split("@")[0];
    const roleTitle = params.roleTitle || "Software Engineer";

    // 1. Resolve or create candidate user record
    let candidate = await db.user.findUnique({
      where: { email: candidateEmail },
    });

    if (!candidate) {
      const { hashPassword } = await import("../auth.ts");
      const defaultPassword = await hashPassword(`VeyraCandidate_${Date.now()}`);
      candidate = await db.user.create({
        data: {
          email: candidateEmail,
          name: candidateName,
          passwordHash: defaultPassword,
          role: "CANDIDATE",
        },
      });
    }

    // 2. Create the interview session bound strictly to this organization and job requisition
    const interview = await db.interview.create({
      data: {
        userId: candidate.id,
        orgId,
        jobDescriptionId: params.jobDescriptionId || null,
        title: `${roleTitle} Interview — Invited Session`,
        role: roleTitle,
        interviewType: "TECHNICAL",
        durationMinutes: params.durationMinutes || 30,
        difficulty: params.difficulty || "ADAPTIVE",
        interviewerStyle: "PROFESSIONAL",
        status: "SCHEDULED",
        blueprint: JSON.stringify({
          invitedBy: recruiterSession.userId,
          invitedByOrg: orgId,
          invitedAt: new Date().toISOString(),
        }),
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        jobDescription: { select: { id: true, title: true } },
      },
    });

    // 3. Record invitation audit event
    await db.auditEvent.create({
      data: {
        userId: recruiterSession.userId,
        orgId,
        action: "CANDIDATE_INVITED",
        details: JSON.stringify({
          candidateEmail,
          interviewId: interview.id,
          jobDescriptionId: params.jobDescriptionId,
        }),
      },
    }).catch(() => {});

    return {
      interview,
      inviteUrl: `/interviews/${interview.id}/live`,
    };
  }

  /**
   * Asserts that a user session has permission to access an organization's resources.
   */
  public static assertOrganizationAccess(
    session: UserSession | null,
    targetOrgId: string
  ): void {
    if (!session) {
      throw new AuthorizationError("Unauthorized: Please sign in.", 401);
    }
    if (session.role === "ADMIN") {
      return;
    }
    if (!session.orgId || session.orgId !== targetOrgId) {
      throw new AuthorizationError(
        "Forbidden: You do not have permission to access this organization's hiring data.",
        403
      );
    }
  }
}
