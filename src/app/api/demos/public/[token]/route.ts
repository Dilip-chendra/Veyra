import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "../../../../../lib/db.ts";
import {
  normalizeOrganizationType,
  parseEnabledFeatures,
} from "../../../../../lib/services/tenantAccessService.ts";
import { recordServerMilestoneSafe } from "../../../../../lib/services/siteAnalyticsService.ts";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const cleanToken = String(token || "").trim();
    if (!cleanToken || !/^[a-f0-9]{16,128}$/i.test(cleanToken)) {
      return NextResponse.json({ error: "Demonstration not found" }, { status: 404 });
    }

    const tokenHash = crypto.createHash("sha256").update(cleanToken).digest("hex");
    const demo = await db.customerDemoPreview.findUnique({
      where: { tokenHash },
    });

    if (!demo) {
      return NextResponse.json({ error: "Demonstration not found" }, { status: 404 });
    }

    if (demo.status === "REVOKED") {
      return NextResponse.json(
        { error: "This demonstration preview has been revoked by Veyrai.", status: "REVOKED" },
        { status: 410 }
      );
    }

    if (demo.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: "This personalised demonstration link has expired.", status: "EXPIRED" },
        { status: 410 }
      );
    }

    await db.customerDemoPreview
      .update({
        where: { id: demo.id },
        data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
      })
      .catch(() => null);
    recordServerMilestoneSafe("demo_viewed").catch(() => null);

    return NextResponse.json(
      {
        demo: {
          organizationName: demo.organizationName,
          organizationType: normalizeOrganizationType(demo.organizationType),
          logoUrl: demo.logoUrl,
          primaryColor: demo.primaryColor,
          secondaryColor: demo.secondaryColor,
          aiInterviewerName: demo.aiInterviewerName,
          welcomeMessage: demo.welcomeMessage,
          enabledFeatures: parseEnabledFeatures(demo.enabledFeaturesJson),
          expiresAt: demo.expiresAt,
          isSampleDemo: true,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      }
    );
  } catch (err) {
    console.error("[GET /api/demos/public/[token]]", err);
    return NextResponse.json({ error: "Failed to load demonstration preview" }, { status: 500 });
  }
}
