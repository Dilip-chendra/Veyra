import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { AIOrchestrator } from "@/lib/ai/aiOrchestrator";

const GymEvalSchema = z.object({
  score: z.number().min(0).max(100),
  rubricBreakdown: z.object({
    technicalDepth: z.string().min(5),
    architecturalRigor: z.string().min(5),
    communicationPrecision: z.string().min(5),
  }),
  strengths: z.array(z.string().min(3)).min(1).max(4),
  weaknesses: z.array(z.string().min(3)).min(1).max(4),
  revisedAnswer: z.string().min(20),
});

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { RateLimitService } = await import("@/lib/services/rateLimitService");
    await RateLimitService.assertRateLimit(
      `gym_sub:${session.userId}`,
      15,
      300,
      "Too many drill evaluation requests. Please wait a moment."
    );

    const { drillId, responseText } = await req.json();

    if (!drillId || !responseText || !responseText.trim()) {
      return NextResponse.json({ error: "Drill ID and response text are required" }, { status: 400 });
    }

    const drill = await db.microDrill.findUnique({
      where: { id: drillId },
    });

    if (!drill || drill.userId !== session.userId) {
      return NextResponse.json({ error: "Drill not found or access denied" }, { status: 404 });
    }

    let criteriaList: string[] = [];
    try {
      criteriaList = JSON.parse(drill.idealCriteria || "[]");
    } catch {}

    const orchestrated = await AIOrchestrator.executeStructured({
      workflow: "GYM_DRILL_EVALUATION",
      taskType: "DEEP_EVALUATION",
      variables: {
        title: drill.title,
        prompt: drill.prompt,
        criteria: criteriaList.map((c, i) => `${i + 1}. ${c}`).join("\n"),
      },
      userPrompt: `CANDIDATE RESPONSE:\n"${responseText.trim()}"\n\nEvaluate strictly against the rubric criteria and provide a repaired gold-standard answer grounded in the candidate's premise.`,
      schema: GymEvalSchema,
      sourceContextText: responseText.trim(),
      userId: session.userId,
      organizationId: session.orgId ?? null,
    });

    if (!orchestrated.success || !orchestrated.data) {
      return NextResponse.json(
        {
          error: "Drill evaluation temporarily unavailable due to malformed AI output. Your answer was not scored with a fabricated value; please retry.",
          qualityIssues: orchestrated.issues,
        },
        { status: 503 }
      );
    }

    const evalData = orchestrated.data;
    const finalScore = Math.max(0, Math.min(100, Math.round(evalData.score)));
    const prevBest = drill.bestScore || 0;
    const deltaImprovement = prevBest > 0 ? finalScore - prevBest : 0;

    // Create DrillAttempt
    const attempt = await db.drillAttempt.create({
      data: {
        drillId: drill.id,
        userId: session.userId,
        userResponse: responseText.trim(),
        score: finalScore,
        rubricBreakdown: JSON.stringify(evalData.rubricBreakdown || {}),
        strengths: JSON.stringify(evalData.strengths || []),
        weaknesses: JSON.stringify(evalData.weaknesses || []),
        revisedAnswer: evalData.revisedAnswer || "",
        deltaImprovement,
      },
    });

    // Update drill best score and attempt count
    await db.microDrill.update({
      where: { id: drill.id },
      data: {
        attemptsCount: drill.attemptsCount + 1,
        bestScore: Math.max(prevBest, finalScore),
      },
    });

    // ── Update Candidate Profile Readiness Scores ────────────────────────
    let updatedReadinessScore: number | null = null;
    try {
      const profile = await db.candidateProfile.findUnique({
        where: { userId: session.userId },
      });
      if (profile) {
        const readinessBoost = finalScore >= 80 ? 2 : finalScore >= 70 ? 1 : 0;
        updatedReadinessScore = Math.min(100, profile.overallReadinessScore + readinessBoost);
        await db.candidateProfile.update({
          where: { userId: session.userId },
          data: {
            overallReadinessScore: updatedReadinessScore,
            technicalDepthScore: Math.min(100, profile.technicalDepthScore + (finalScore >= 80 ? 2 : 1)),
          },
        });
      }
    } catch (profErr: any) {
      console.warn("[Gym Submit] Failed to update profile readiness:", profErr.message);
    }

    // ── Resolve Candidate Weakness (Threshold: 75+) ─────────────────────────
    let resolvedWeaknessArea: string | null = null;
    if (finalScore >= 75) {
      const activeWeakness = await db.candidateWeakness.findFirst({
        where: {
          userId: session.userId,
          isResolved: false,
          area: { contains: drill.title.split(":")[0]?.trim() || "Cache" },
        },
      });

      if (activeWeakness) {
        await db.candidateWeakness.update({
          where: { id: activeWeakness.id },
          data: {
            isResolved: true,
            resolutionNotes: `Resolved via micro-drill "${drill.title}" (Score: ${finalScore}/100 on ${new Date().toLocaleDateString()})`,
          },
        });
        resolvedWeaknessArea = activeWeakness.area;
      }
    }

    // ── Generate Auto-Transfer Exercise (Threshold: 80+) ─────────────────────
    let transferExerciseId: string | null = null;
    if (finalScore >= 80) {
      try {
        const transferTitle = `[Transfer] ${drill.title.split(":")[0]?.trim() || "Architecture"}: Cross-Domain Scenario`;
        const existingTransfer = await db.microDrill.findFirst({
          where: {
            userId: session.userId,
            title: transferTitle,
          },
        });

        if (!existingTransfer) {
          const newTransfer = await db.microDrill.create({
            data: {
              userId: session.userId,
              trainingExerciseId: drill.trainingExerciseId,
              title: transferTitle,
              drillType: drill.drillType === "BEHAVIORAL_STAR" ? "SYSTEM_DESIGN" : drill.drillType,
              prompt: `Now apply the principles you mastered in "${drill.title}" to a different domain. Imagine designing a real-time event streaming pipeline processing 100k events/sec with strict idempotency and zero data loss during regional outages. Outline your architectural strategy, boundary contracts, and failure mitigations.`,
              idealCriteria: JSON.stringify([
                "Idempotency keys and deduplication storage",
                "Dead-letter queues and retry mechanisms with exponential backoff",
                "Multi-region replication with partition tolerance",
                "Clear latency and throughput telemetry targets",
              ]),
              timeLimitSeconds: 180,
            },
          });
          transferExerciseId = newTransfer.id;
        } else {
          transferExerciseId = existingTransfer.id;
        }
      } catch (transferErr: any) {
        console.warn("[Gym Submit] Failed to create transfer exercise:", transferErr.message);
      }
    }

    return NextResponse.json({
      success: true,
      attemptId: attempt.id,
      score: finalScore,
      rubricBreakdown: evalData.rubricBreakdown,
      strengths: evalData.strengths,
      weaknesses: evalData.weaknesses,
      revisedAnswer: evalData.revisedAnswer,
      deltaImprovement,
      resolvedWeaknessArea,
      transferExerciseId,
      updatedReadinessScore,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to submit drill answer" }, { status: 500 });
  }
}
