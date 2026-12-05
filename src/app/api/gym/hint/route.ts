import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { AIOrchestrator } from "@/lib/ai/aiOrchestrator";

const GymHintSchema = z.object({
  hint: z.string().min(10),
  focusArea: z.string().optional(),
  keyQuestionToConsider: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { RateLimitService } = await import("@/lib/services/rateLimitService");
    await RateLimitService.assertRateLimit(
      `gym_hint:${session.userId}`,
      20,
      60,
      "Too many hint requests. Please pause before requesting another hint."
    );

    const body = await req.json();
    const { drillId, hintLevel = 1 } = body;

    if (!drillId) {
      return NextResponse.json({ error: "drillId is required" }, { status: 400 });
    }

    const level = Math.max(1, Math.min(3, Number(hintLevel) || 1));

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

    const hintPrompts = {
      1: "Provide Hint Level 1: Conceptual Direction. Give high-level architectural or algorithmic intuition (1-2 sentences). Do not reveal specific code or full design.",
      2: "Provide Hint Level 2: Component Structure & Flow. Describe the key layers, components, data flow, or trade-offs to structure the answer around (2-3 sentences).",
      3: "Provide Hint Level 3: Concrete Implementation & Edge Cases. Outline specific failure modes, operational metrics, or boundary conditions to cite (3-4 sentences).",
    };

    const promptDirective = hintPrompts[level as 1 | 2 | 3] || hintPrompts[1];

    const orchestrated = await AIOrchestrator.executeStructured({
      workflow: "GYM_HINT_GENERATION",
      taskType: "STANDARD_INTERVIEW_TURN",
      variables: {
        prompt: `${drill.title}: ${drill.prompt}\nCriteria: ${criteriaList.join("; ")}\nLevel ${level}: ${promptDirective}`,
      },
      userPrompt: `Generate level ${level} Socratic hint for drill "${drill.title}" without revealing the complete solution.`,
      schema: GymHintSchema,
      userId: session.userId,
      organizationId: session.orgId ?? null,
    });

    let hintText = orchestrated.data?.hint || "";
    if (!hintText) {
      if (level === 1) {
        hintText = `Focus on the core trade-off in "${drill.title}". Clarify the scale requirements and primary failure mode first.`;
      } else if (level === 2) {
        hintText = `Structure your response across data model, request flow, and asynchronous error handling boundaries.`;
      } else {
        hintText = `Specify concrete operational boundaries: latency budget, idempotency guarantees, and retry/circuit-breaker policy.`;
      }
    }

    return NextResponse.json({
      success: true,
      drillId,
      hintLevel: level,
      hint: hintText,
    });
  } catch (err: any) {
    console.error("[Gym Hint] Error generating hint:", err);
    return NextResponse.json({ error: err.message || "Failed to retrieve hint" }, { status: 500 });
  }
}
