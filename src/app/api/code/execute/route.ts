import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { CodeExecutionService } from "@/lib/services/codeExecutionService";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { InfraMonitor } from "@/lib/observability/infraMonitor";
import { AuthorizationError, AuthorizationService } from "@/lib/auth/authorization";
import { enforceOrganizationExecutionAllowance } from "@/lib/services/organizationProvisioningService";
import { generateEquivalentCodingInputs } from "@/lib/integrity/sharedIntegrityEngine";

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const session = await getSessionFromRequest(req);
  const clientIp = RateLimitService.getClientIp(req);
  const isGuest = !session;

  // Rate Limiting Policy
  if (session) {
    // Authenticated user: 15 executions per minute across instances
    try {
      await RateLimitService.assertRateLimit(
        `code_exec:${session.userId}`,
        15,
        60,
        "Code execution rate limit exceeded (max 15 executions per minute)."
      );
    } catch (rateErr: any) {
      return NextResponse.json(
        { error: rateErr.message, isGuest: false },
        { status: 429 }
      );
    }
  } else {
    // Guest execution: safe public access for online compiler landing pages
    // 6 executions per minute, 30 executions per hour per client IP
    try {
      await RateLimitService.assertRateLimit(
        `code_exec_guest_min:${clientIp}`,
        6,
        60,
        "Guest execution rate limit reached (6 runs per minute). Sign up for a free Veyrai account for higher limits and AI code analysis."
      );
      await RateLimitService.assertRateLimit(
        `code_exec_guest_hr:${clientIp}`,
        30,
        3600,
        "Hourly guest execution limit reached. Create a free account to continue running code and practicing interviews."
      );
    } catch (rateErr: any) {
      return NextResponse.json(
        { error: rateErr.message, isGuest: true, requiresAuth: true },
        { status: 429 }
      );
    }
  }

  try {
    const body = await req.json();
    const language = (body.language || "python").toLowerCase().trim();
    const code = body.code || body.sourceCode || "";
    const stdin = body.stdin || "";
    const testCases = body.testCases || [];

    if (session?.orgId) {
      try {
        const policy = await enforceOrganizationExecutionAllowance({
          actor: session,
          orgId: session.orgId,
          requiredFeature: "LIVE_CODING",
          consumeSlot: false,
        });
        if (!policy.allowed) {
          return NextResponse.json({ error: policy.reason || "Organisation quota/feature restricted" }, { status: 403 });
        }
      } catch (policyErr: any) {
        if (policyErr instanceof AuthorizationError) {
          return NextResponse.json({ error: policyErr.message }, { status: policyErr.statusCode });
        }
        throw policyErr;
      }
    }

    if (!code || !code.trim()) {
      return NextResponse.json({ error: "Source code cannot be empty" }, { status: 400 });
    }

    // Resource limits: 32 KB for guests, 64 KB for authenticated users
    const maxCodeSize = isGuest ? 32768 : 65536;
    if (code.length > maxCodeSize) {
      return NextResponse.json(
        { error: `Source code exceeds maximum allowed size (${isGuest ? "32 KB for guests" : "64 KB"}).` },
        { status: 400 }
      );
    }

    // Maximum stdin size: 4 KB for guests, 16 KB for authenticated users
    const maxStdinSize = isGuest ? 4096 : 16384;
    if (stdin.length > maxStdinSize) {
      return NextResponse.json(
        { error: `Standard input exceeds maximum allowed size (${isGuest ? "4 KB for guests" : "16 KB"}).` },
        { status: 400 }
      );
    }

    // Language allowlist check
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

    let hiddenTestsSummary: { total: number; passed: number; failed: number; allPassed: boolean } | undefined;
    let verifiedInterviewIdForEvent: string | null = null;
    if (session && body.interviewId && typeof body.interviewId === "string") {
      const ownedIv = await db.interview.findUnique({
        where: { id: body.interviewId },
        select: { id: true, userId: true, orgId: true, status: true, blueprint: true },
      });
      if (!ownedIv) {
        return NextResponse.json({ error: "Interview not found" }, { status: 404 });
      }
      if (!AuthorizationService.canAccessInterview(session, ownedIv)) {
        return NextResponse.json({ error: "Forbidden: Cannot attach code execution to another candidate's interview" }, { status: 403 });
      }
      if (ownedIv.status === "COMPLETED") {
        return NextResponse.json({ error: "Cannot mutate completed interview session" }, { status: 400 });
      }
      verifiedInterviewIdForEvent = ownedIv.id;

      if (body.verifyHiddenTests === true && ownedIv.blueprint) {
        try {
          const ivBp = JSON.parse(String(ownedIv.blueprint));
          const hiddenCases = Array.isArray(ivBp?.roundState?.codingProblem?.hiddenTestCases)
            ? ivBp.roundState.codingProblem.hiddenTestCases
            : [];
          if (hiddenCases.length > 0) {
            const hiddenExec = await CodeExecutionService.executeCode(language, code, "", hiddenCases);
            const resultsArr = Array.isArray(hiddenExec.testResults) ? hiddenExec.testResults : [];
            const passedCount = resultsArr.filter((r: any) => Boolean(r?.passed)).length;
            hiddenTestsSummary = {
              total: hiddenCases.length,
              passed: passedCount,
              failed: Math.max(0, hiddenCases.length - passedCount),
              allPassed: hiddenCases.length > 0 && passedCount === hiddenCases.length,
            };
          }
        } catch {}
      }
    }

    const equivalentProbes = generateEquivalentCodingInputs(Array.isArray(testCases) ? testCases : []);

    // Record server-side audit events concurrently for authenticated users
    if (session) {
      await Promise.allSettled([
        db.auditEvent.create({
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
        }),
        verifiedInterviewIdForEvent
          ? db.interviewEvent.create({
              data: {
                interviewId: verifiedInterviewIdForEvent,
                eventType: "CODE_EXECUTED",
                payload: JSON.stringify({
                  language,
                  problemId: typeof body.problemId === "string" ? body.problemId : null,
                  executedAtIso: new Date().toISOString(),
                  code: code.slice(0, 10000),
                  exitCode: executionResult.exitCode,
                  timedOut: Boolean((executionResult as any).timedOut),
                  executionTimeMs: executionResult.executionTimeMs,
                  stdout: String(executionResult.stdout || "").slice(0, 1400),
                  stderr: String(executionResult.stderr || "").slice(0, 1400),
                  testResults: executionResult.testResults || [],
                  ...(hiddenTestsSummary ? { hiddenTestsSummary } : {}),
                }),
              },
            })
          : Promise.resolve(),
        import("@/lib/services/partnerReferralService").then(({ PartnerReferralService }) =>
          PartnerReferralService.trackProductActivity({
            userId: session.userId,
            eventType: "CODING_PRACTICE",
            eventReference: verifiedInterviewIdForEvent || "SANDBOX",
            metadata: { language },
          })
        ),
      ]);
    }

    InfraMonitor.recordRouteHit({
      route: "/api/code/execute",
      status: 200,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json({
      ...executionResult,
      ...(hiddenTestsSummary ? { hiddenTestsSummary } : {}),
      equivalentProbeCount: equivalentProbes.length,
      complexityAnalysis,
      isGuest,
    });
  } catch (err: any) {
    InfraMonitor.recordRouteHit({
      route: "/api/code/execute",
      status: 500,
      durationMs: Date.now() - startedAt,
    });
    return NextResponse.json({ error: err.message || "Failed to execute code" }, { status: 500 });
  }
}
