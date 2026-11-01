import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { CodeExecutionService } from "@/lib/services/codeExecutionService";
import { RateLimitService } from "@/lib/services/rateLimitService";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required to execute code in sandbox." },
      { status: 401 }
    );
  }

  // Durable Rate Limit: max 15 code executions per user per minute across instances
  try {
    await RateLimitService.assertRateLimit(
      `code_exec:${session.userId}`,
      15,
      60,
      "Code execution rate limit exceeded (max 15 executions per minute)."
    );
  } catch (rateErr: any) {
    return NextResponse.json(
      { error: rateErr.message },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const language = (body.language || "python").toLowerCase().trim();
    const code = body.code || body.sourceCode || "";
    const stdin = body.stdin || "";
    const testCases = body.testCases || [];

    if (!code || !code.trim()) {
      return NextResponse.json({ error: "Source code cannot be empty" }, { status: 400 });
    }

    // Maximum source size: 64 KB (Phase 2 Requirement)
    if (code.length > 65536) {
      return NextResponse.json(
        { error: "Source code exceeds maximum allowed size (64 KB)." },
        { status: 400 }
      );
    }

    // Maximum stdin size: 16 KB (Phase 2 Requirement)
    if (stdin.length > 16384) {
      return NextResponse.json(
        { error: "Standard input exceeds maximum allowed size (16 KB)." },
        { status: 400 }
      );
    }

    // Language allowlist check (Phase 2 Requirement)
    if (!CodeExecutionService.ALLOWED_LANGUAGES.has(language)) {
      return NextResponse.json(
        {
          error: `Language "${language}" is not permitted. Allowed: ${Array.from(
            CodeExecutionService.ALLOWED_LANGUAGES
          ).join(", ")}`,
        },
        { status: 400 }
      );
    }

    const executionResult = await CodeExecutionService.executeCode(language, code, stdin, testCases);
    const complexityAnalysis = CodeExecutionService.analyzeComplexity(code);

    // Record server-side audit event (Phase 2 Requirement)
    try {
      await db.auditEvent.create({
        data: {
          userId: session.userId,
          action: "CODE_EXECUTED",
          details: JSON.stringify({
            language,
            exitCode: executionResult.exitCode,
            executionTimeMs: executionResult.executionTimeMs,
            codeLength: code.length,
          }),
        },
      });

      if (body.interviewId) {
        await db.interviewEvent.create({
          data: {
            interviewId: body.interviewId,
            eventType: "CODE_EXECUTED",
            payload: JSON.stringify({
              language,
              code: code.slice(0, 10000), // bounded size
              exitCode: executionResult.exitCode,
              executionTimeMs: executionResult.executionTimeMs,
              testResults: executionResult.testResults || [],
            }),
          },
        });
      }

      // Track partner activity
      const { PartnerReferralService } = await import("@/lib/services/partnerReferralService");
      await PartnerReferralService.trackProductActivity({
        userId: session.userId,
        eventType: "CODING_PRACTICE",
        eventReference: body.interviewId || "SANDBOX",
        metadata: { language },
      }).catch(() => {});
    } catch {}

    return NextResponse.json({
      ...executionResult,
      complexityAnalysis,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to execute code" }, { status: 500 });
  }
}
