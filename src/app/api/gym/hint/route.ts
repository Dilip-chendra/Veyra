import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { AIProviderRouter } from "@/lib/services/aiProviderRouter";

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

    const systemPrompt = `You are an elite Engineering Mentor assisting a candidate on a technical interview practice drill.
DRILL TITLE: "${drill.title}"
DRILL PROMPT: "${drill.prompt}"
EVALUATION CRITERIA:
${criteriaList.map((c, i) => `${i + 1}. ${c}`).join("\n")}

OBJECTIVE:
${promptDirective}

OUTPUT STRICT JSON ONLY:
{
  "hint": "the scaffolded hint text"
}`;

    const aiRes = await AIProviderRouter.executeChat({
      task: "STANDARD_INTERVIEW_TURN",
      systemPrompt,
      userPrompt: `Generate level ${level} progressive hint for drill "${drill.title}".`,
      temperature: 0.3,
      maxTokens: 250,
      jsonMode: true,
    });

    let hintText = "";
    try {
      const parsed = typeof aiRes.content === "string" ? JSON.parse(aiRes.content) : aiRes.content;
      hintText = parsed.hint || "";
    } catch {
      // Deterministic high-quality fallbacks based on hint level
      if (level === 1) {
        hintText = `Focus on the core trade-off in "${drill.title}". Start by clarifying the scale requirements (throughput vs latency) and state whether strong consistency or eventual consistency is acceptable.`;
      } else if (level === 2) {
        hintText = `Structure your response with 3 distinct pillars: (1) Ingestion and caching layer, (2) Storage tier and partitioning strategy, and (3) Asynchronous workers with dead-letter queue handling for resilient failure recovery.`;
      } else {
        hintText = `Address specific operational boundaries: calculate p99 latency thresholds (e.g. <5ms for hot cache hits), configure circuit breakers with exponential backoff on downstream services, and specify idempotency keys to prevent duplicate transactions during retries.`;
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
