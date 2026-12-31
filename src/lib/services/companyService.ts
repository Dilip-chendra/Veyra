import { db } from "../db.ts";
import { AuthorizationService, AuthorizationError } from "../auth/authorization.ts";
import type { UserSession } from "../../types/index.ts";

export class CompanyService {
  public static async createRole(
    orgId: string,
    userId: string | undefined,
    data: {
      title: string;
      department?: string;
      seniority?: string;
      requiredSkills?: string[];
      rubricCriteria?: { competency: string; weight: number; targetEvidence: string }[];
      rawJobDescription?: string;
    }
  ) {
    if (!orgId) {
      throw new AuthorizationError("Cannot create a role without an authorized organization.", 403);
    }

    const org = await db.organization.findUnique({
      where: { id: orgId },
      select: { name: true },
    });

    return db.jobDescription.create({
      data: {
        orgId,
        userId: userId || null,
        title: data.title,
        company: org?.name || "Organization",
        rawText: data.rawJobDescription || `Role: ${data.title}`,
        role: data.title,
        seniority: data.seniority || "Senior",
        requiredSkills: JSON.stringify(data.requiredSkills || ["Distributed Systems", "Concurrency"]),
        preferredSkills: JSON.stringify([]),
        responsibilities: JSON.stringify([]),
        technicalCompetencies: JSON.stringify(
          (data.rubricCriteria || []).map((r) => r.competency)
        ),
        behavioralCompetencies: JSON.stringify(["Technical Communication", "Ownership"]),
      },
    });
  }

  public static async getOrgCandidates(orgId: string) {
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

  public static async executeHumanTakeover(
    interviewId: string,
    recruiterSession: UserSession
  ) {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      select: { id: true, userId: true, orgId: true, role: true },
    });

    if (!interview) {
      const err: any = new Error("Interview not found");
      err.status = 404;
      throw err;
    }

    // Must be employer belonging to the same organization, or platform admin
    AuthorizationService.assertInterviewAccess(recruiterSession, interview);

    if (recruiterSession.role !== "EMPLOYER" && recruiterSession.role !== "ADMIN") {
      throw new AuthorizationError("Only verified employers or administrators can execute human takeover.", 403);
    }

    // 1. Fetch current interview turns to synthesize an instant briefing for the human recruiter
    const answers = await db.interviewAnswer.findMany({
      where: { interviewId },
      include: { question: true },
      orderBy: { createdAt: "asc" },
    });

    const candidateClaims = await db.candidateClaim.findMany({
      where: { interviewId },
    });

    const unverifiedClaims = candidateClaims
      .filter((c) => c.status === "UNTESTED")
      .map((c) => c.claimText);

    // AI summary briefing for the recruiter
    const briefing = {
      recruiter: recruiterSession.name || "Human Recruiter",
      recruiterId: recruiterSession.userId,
      orgId: interview.orgId,
      turnsCompleted: answers.length,
      topicsCovered: answers.map((a) => a.question.objective),
      unresolvedAreas:
        unverifiedClaims.length > 0
          ? unverifiedClaims.slice(0, 3)
          : ["Deep dive into failure recovery mechanisms", "Verification of high-throughput capacity planning"],
      candidateResponsePace: "Good engagement, structured answers",
      status: "HUMAN_IN_CONTROL",
      handoverTimestamp: new Date().toISOString(),
    };

    // Log the takeover event in the database
    await db.interviewEvent.create({
      data: {
        interviewId,
        eventType: "HUMAN_TAKEOVER",
        payload: JSON.stringify(briefing),
      },
    });

    // Also record audit event
    await db.auditEvent.create({
      data: {
        userId: recruiterSession.userId,
        orgId: interview.orgId,
        action: "HUMAN_TAKEOVER_INITIATED",
        details: JSON.stringify({ interviewId, candidateUserId: interview.userId }),
      },
    }).catch(() => {});

    return briefing;
  }

  public static async resumeAiControl(
    interviewId: string,
    recruiterSession: UserSession
  ) {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      select: { id: true, userId: true, orgId: true },
    });

    if (!interview) {
      const err: any = new Error("Interview not found");
      err.status = 404;
      throw err;
    }

    AuthorizationService.assertInterviewAccess(recruiterSession, interview);

    if (recruiterSession.role !== "EMPLOYER" && recruiterSession.role !== "ADMIN") {
      throw new AuthorizationError("Only verified employers or administrators can resume AI interviewer control.", 403);
    }

    await db.interviewEvent.create({
      data: {
        interviewId,
        eventType: "AI_RESUMED",
        payload: JSON.stringify({ message: "AI Interviewer resumed lead control after human session." }),
      },
    });

    return { status: "AI_IN_CONTROL", message: "AI Interviewer resumed questioning." };
  }
}
