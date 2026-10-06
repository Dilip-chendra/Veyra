import { db } from "../db.ts";
import type { InterviewReportData } from "../../types/index.ts";

export interface CandidateIntelligenceSummary {
  userId: string;
  overallReadiness: number;
  scores: {
    technicalDepth: number;
    architecture: number;
    problemSolving: number;
    communication: number;
    ownership: number;
  };
  totalInterviews: number;
  topStrengths: { area: string; level: string; evidenceQuote: string }[];
  activeWeaknesses: { area: string; severity: string; frequency: number; isResolved: boolean }[];
  verifiedClaimsCount: number;
  unverifiedClaimsCount: number;
  readinessLevel: "NEEDS_FOUNDATION" | "DEVELOPING" | "INTERVIEW_READY" | "COMPETITIVE_OFFER";
}

export interface InterviewPrepMemoryContext {
  userId: string;
  recurringWeaknesses: string[];
  establishedStrengths: string[];
  previousInterviewsCount: number;
  recentClaimsToProbe: string[];
  baselineReadinessScore: number;
}

export class CandidateIntelligenceService {
  /**
   * Records interview results into the persistent candidate intelligence graph.
   * Updates weaknesses, strengths, readiness metrics, and generates micro-drills.
   */
  public static async recordInterviewOutcome(interviewId: string): Promise<void> {
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      include: {
        report: true,
        claims: true,
        user: { include: { profile: true } },
      },
    });

    if (!interview || !interview.report) return;

    const userId = interview.userId;

    // 1. Parse report data safely
    let gaps: { area: string; reason: string; impact?: string }[] = [];
    let technicalEvidence: { competency: string; evidenceQuote: string; context?: string }[] = [];
    let questionBreakdown: any[] = [];

    try {
      gaps = JSON.parse(interview.report.gaps || "[]");
    } catch {}
    try {
      technicalEvidence = JSON.parse(interview.report.technicalEvidence || "[]");
    } catch {}
    try {
      questionBreakdown = JSON.parse(interview.report.questionBreakdown || "[]");
    } catch {}

    // 2. Persist or increment CandidateWeaknesses
    for (const gap of gaps) {
      if (!gap.area) continue;
      const cleanArea = gap.area.trim();

      const existing = await db.candidateWeakness.findFirst({
        where: {
          userId,
          area: cleanArea,
          isResolved: false,
        },
      });

      if (existing) {
        await db.candidateWeakness.update({
          where: { id: existing.id },
          data: {
            frequency: existing.frequency + 1,
            observedIn: `Observed in ${interview.role} (${new Date().toLocaleDateString()})`,
            severity: existing.frequency >= 2 ? "HIGH" : "MEDIUM",
          },
        });
      } else {
        await db.candidateWeakness.create({
          data: {
            userId,
            interviewId,
            area: cleanArea,
            severity: "MEDIUM",
            observedIn: `Identified during ${interview.role} interview`,
            frequency: 1,
            isResolved: false,
          },
        });
      }
    }

    // 3. Persist CandidateStrengths with evidence quotes
    for (const item of technicalEvidence) {
      if (!item.competency || !item.evidenceQuote) continue;
      const cleanArea = item.competency.trim();

      const existing = await db.candidateStrength.findFirst({
        where: {
          userId,
          area: cleanArea,
        },
      });

      if (existing) {
        await db.candidateStrength.update({
          where: { id: existing.id },
          data: {
            level: "EXCEPTIONAL",
            evidenceQuote: item.evidenceQuote.slice(0, 500),
          },
        });
      } else {
        await db.candidateStrength.create({
          data: {
            userId,
            interviewId,
            area: cleanArea,
            level: "STRONG",
            evidenceQuote: item.evidenceQuote.slice(0, 500),
          },
        });
      }
    }

    // 4. Compute Multidimensional Readiness Scores (0 - 100)
    const deepAnswersCount = questionBreakdown.filter(
      (q) => q.demonstratedCompetency && !q.demonstratedCompetency.toLowerCase().includes("general")
    ).length;
    const totalQuestions = Math.max(1, questionBreakdown.length);
    const depthRatio = deepAnswersCount / totalQuestions;

    // Technical depth: based on verified items & question depth
    const technicalDepthScore = Math.min(100, Math.max(35, Math.round(depthRatio * 50 + technicalEvidence.length * 10)));

    // Architecture score: presence of trade-offs, scaling evidence
    const hasArchEvidence = technicalEvidence.some((e) =>
      /architecture|system|scalability|performance|latency/i.test(e.competency)
    );
    const architectureScore = hasArchEvidence ? Math.min(95, technicalDepthScore + 10) : Math.max(40, technicalDepthScore - 15);

    // Problem solving score: based on gap severity and STAR structure
    const problemSolvingScore = Math.max(30, Math.min(100, 100 - gaps.length * 12));

    // Communication score: pacing and clarity
    const communicationScore = Math.min(95, Math.max(45, Math.round(65 + depthRatio * 30)));

    // Ownership score: verified claims vs challenged
    const verifiedClaims = interview.claims.filter((c) => c.status === "VERIFIED").length;
    const challengedClaims = interview.claims.filter((c) => c.status === "CHALLENGED" || c.status === "UNSUPPORTED").length;
    const ownershipScore = Math.min(100, Math.max(40, 70 + verifiedClaims * 8 - challengedClaims * 15));

    // Composite Overall Readiness Score
    const overallReadinessScore = Math.round(
      technicalDepthScore * 0.3 +
        architectureScore * 0.25 +
        problemSolvingScore * 0.2 +
        communicationScore * 0.15 +
        ownershipScore * 0.1
    );

    // 5. Update CandidateProfile with new persistent scores
    await db.candidateProfile.upsert({
      where: { userId },
      update: {
        overallReadinessScore,
        technicalDepthScore,
        architectureScore,
        problemSolvingScore,
        communicationScore,
        ownershipScore,
      },
      create: {
        userId,
        targetRole: interview.role,
        experienceLevel: "Mid-Level",
        overallReadinessScore,
        technicalDepthScore,
        architectureScore,
        problemSolvingScore,
        communicationScore,
        ownershipScore,
      },
    });

    // 6. Generate interactive micro-drills linked to active training exercises
    const trainingPlan = await db.trainingPlan.findFirst({
      where: { interviewId },
      include: { exercises: true },
    });

    if (trainingPlan && trainingPlan.exercises.length > 0) {
      for (const exercise of trainingPlan.exercises) {
        // Create targeted micro-drill
        await db.microDrill.create({
          data: {
            userId,
            trainingExerciseId: exercise.id,
            title: exercise.title,
            drillType:
              exercise.exerciseType === "TARGETED_DRILL"
                ? "BEHAVIORAL_STAR"
                : exercise.exerciseType === "CODING_CHALLENGE"
                ? "CODE_REFACTOR"
                : exercise.exerciseType === "SYSTEM_DESIGN_CHALLENGE"
                ? "SYSTEM_DESIGN"
                : "PROJECT_DEFENSE",
            prompt: exercise.content.slice(0, 1000),
            idealCriteria: JSON.stringify([
              "Clear cause-and-effect reasoning",
              "Concrete operational metrics (p99 latency, error budget)",
              "Personal technical ownership and trade-off acknowledgement",
            ]),
            timeLimitSeconds: 300, // 5-minute timed drill
          },
        });
      }
    }
  }

  /**
   * Retrieves full candidate intelligence summary for dashboard and profile views.
   */
  public static async getCandidateIntelligenceSummary(userId: string): Promise<CandidateIntelligenceSummary> {
    const profile = await db.candidateProfile.findUnique({
      where: { userId },
    });

    const interviewsCount = await db.interview.count({
      where: { userId, status: "COMPLETED" },
    });

    const strengths = await db.candidateStrength.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 6,
    });

    const weaknesses = await db.candidateWeakness.findMany({
      where: { userId, isResolved: false },
      orderBy: [{ frequency: "desc" }, { createdAt: "desc" }],
      take: 6,
    });

    const claims = await db.candidateClaim.findMany({
      where: { userId },
    });

    const verifiedClaims = claims.filter((c) => c.status === "VERIFIED").length;
    const unverifiedClaims = claims.filter((c) => c.status !== "VERIFIED").length;

    const overall = profile?.overallReadinessScore || 0;
    let readinessLevel: CandidateIntelligenceSummary["readinessLevel"] = "NEEDS_FOUNDATION";
    if (overall >= 85) readinessLevel = "COMPETITIVE_OFFER";
    else if (overall >= 70) readinessLevel = "INTERVIEW_READY";
    else if (overall >= 50) readinessLevel = "DEVELOPING";

    return {
      userId,
      overallReadiness: overall,
      scores: {
        technicalDepth: profile?.technicalDepthScore || 0,
        architecture: profile?.architectureScore || 0,
        problemSolving: profile?.problemSolvingScore || 0,
        communication: profile?.communicationScore || 0,
        ownership: profile?.ownershipScore || 0,
      },
      totalInterviews: interviewsCount,
      topStrengths: strengths.map((s) => ({
        area: s.area,
        level: s.level,
        evidenceQuote: s.evidenceQuote,
      })),
      activeWeaknesses: weaknesses.map((w) => ({
        area: w.area,
        severity: w.severity,
        frequency: w.frequency,
        isResolved: w.isResolved,
      })),
      verifiedClaimsCount: verifiedClaims,
      unverifiedClaimsCount: unverifiedClaims,
      readinessLevel,
    };
  }

  /**
   * Injects longitudinal memory of past interviews into a new interview turn context.
   * Guarantees that Turn 1 of Interview N+1 knows the candidate's history.
   */
  public static async getInterviewPrepMemory(userId: string): Promise<InterviewPrepMemoryContext> {
    const weaknesses = await db.candidateWeakness.findMany({
      where: { userId, isResolved: false },
      orderBy: { frequency: "desc" },
      take: 3,
      select: { area: true },
    });

    const strengths = await db.candidateStrength.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { area: true },
    });

    const unverifiedClaims = await db.candidateClaim.findMany({
      where: { userId, status: "UNTESTED" },
      take: 3,
      select: { claimText: true },
    });

    const profile = await db.candidateProfile.findUnique({
      where: { userId },
      select: { overallReadinessScore: true },
    });

    const pastInterviewsCount = await db.interview.count({
      where: { userId, status: "COMPLETED" },
    });

    return {
      userId,
      recurringWeaknesses: weaknesses.map((w) => w.area),
      establishedStrengths: strengths.map((s) => s.area),
      previousInterviewsCount: pastInterviewsCount,
      recentClaimsToProbe: unverifiedClaims.map((c) => c.claimText),
      baselineReadinessScore: profile?.overallReadinessScore || 0,
    };
  }
}
