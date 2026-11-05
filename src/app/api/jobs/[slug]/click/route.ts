import { NextRequest, NextResponse } from "next/server";
import { JobService } from "@/lib/services/jobService";
import { getSessionFromRequest } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const userAgent = req.headers.get("user-agent") || "";
    const purpose = (req.headers.get("purpose") || req.headers.get("sec-purpose") || "").toLowerCase();
    const isPrefetch = purpose.includes("prefetch") || purpose.includes("preview");

    const session = await getSessionFromRequest(req);
    if (!session || !session.userId) {
      return NextResponse.json(
        { error: "Authentication required to apply or access opportunity links." },
        { status: 401 }
      );
    }

    const userId = session.userId;
    const emailLower = typeof session.email === "string" ? session.email.toLowerCase().trim() : "";
    const isAdmin =
      session.role === "ADMIN" ||
      session.role === "COFOUNDER" ||
      emailLower === "dilip.madagari@gmail.com" ||
      emailLower === "sudhavalli.ommurali@gmail.com";

    let body: any = {};
    try {
      body = await req.json();
    } catch (e) {}

    const anonymousVisitorId = body?.visitorId || null;

    const result = await JobService.recordApplyClick(slug, {
      userId,
      anonymousVisitorId,
      userAgent,
      isAdmin,
      isPrefetch,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to record click" },
      { status: 500 }
    );
  }
}
