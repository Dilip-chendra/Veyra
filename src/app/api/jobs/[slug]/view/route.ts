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
    const isBot = /bot|crawler|spider|slurp|bingpreview|headless|lighthouse|prerender/i.test(userAgent);

    // Skip session/DB work completely for crawler or browser prefetch pings
    if (isPrefetch || isBot) {
      return NextResponse.json({ success: true, ignored: true, reason: isPrefetch ? "prefetch" : "bot" });
    }

    // Optional user session
    let userId: string | null = null;
    let isAdmin = false;
    try {
      const session = await getSessionFromRequest(req);
      if (session?.userId) {
        userId = session.userId;
        const emailLower = typeof session.email === "string" ? session.email.toLowerCase().trim() : "";
        if (
          session.role === "ADMIN" ||
          session.role === "COFOUNDER" ||
          emailLower === "dilip.madagari@gmail.com" ||
          emailLower === "sudhavalli.ommurali@gmail.com"
        ) {
          isAdmin = true;
        }
      }
    } catch (e) {}

    let body: any = {};
    try {
      body = await req.json();
    } catch (e) {
      // Beacon or empty payload
    }

    const anonymousVisitorId = body?.visitorId || null;
    const durationMs = typeof body?.durationMs === "number" ? body.durationMs : undefined;

    const result = await JobService.recordQualifiedView({
      slug,
      userId,
      anonymousVisitorId,
      userAgent,
      isAdmin,
      isPrefetch,
      durationMs,
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to record view" },
      { status: 500 }
    );
  }
}
