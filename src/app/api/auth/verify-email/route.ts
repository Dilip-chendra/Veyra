import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { IdentityService } from "@/lib/services/identityService";
import { RateLimitService } from "@/lib/services/rateLimitService";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const clientIp = RateLimitService.getClientIp(req);

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action || "REQUEST_TOKEN";

    if (action === "REQUEST_TOKEN") {
      await RateLimitService.assertRateLimit(
        `email_verify_req:${session.userId}`,
        5,
        900,
        "Too many verification requests. Please wait a few minutes."
      );

      const res = await IdentityService.requestEmailVerification({
        userId: session.userId,
        email: session.email,
        ipAddress: clientIp,
      });

      return NextResponse.json(res);
    }

    if (action === "VERIFY_TOKEN") {
      const token = typeof body.token === "string" ? body.token.trim() : "";
      if (!token) {
        return NextResponse.json({ error: "Verification token is required" }, { status: 400 });
      }

      const success = await IdentityService.verifyEmailToken(token);
      if (!success) {
        return NextResponse.json({ error: "Invalid or expired email verification token" }, { status: 400 });
      }

      try {
        const { ReviewerAccessService } = await import("@/lib/services/reviewerAccessService");
        await ReviewerAccessService.ensureReviewerAccess(session.userId);
      } catch {}

      return NextResponse.json({ success: true, message: "Email successfully verified!" });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to process email verification" }, { status: err.statusCode || 400 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");

  if (!token) {
    return NextResponse.json({ error: "Token is required" }, { status: 400 });
  }

  const success = await IdentityService.verifyEmailToken(token);
  if (!success) {
    return NextResponse.json({ error: "Invalid or expired email verification token" }, { status: 400 });
  }

  return NextResponse.json({ success: true, message: "Email successfully verified!" });
}
