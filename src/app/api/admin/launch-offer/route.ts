import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { LaunchOfferService } from "@/lib/services/launchOfferService";
import { db } from "@/lib/db";

export const runtime = "nodejs";

function isAuthorizedAdmin(session: any): boolean {
  if (!session?.userId) return false;
  if (session.role === "ADMIN" || session.role === "COFOUNDER") return true;
  const email = (session.email || "").toLowerCase().trim();
  return email === "dilip.madagari@gmail.com" || email === "sudhavalli.ommurali@gmail.com";
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!isAuthorizedAdmin(session)) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const config = await LaunchOfferService.getCampaignConfig();

    const [totalOfferPasses, totalApprovedOfferPasses] = await Promise.all([
      db.referralPassRequest.count({
        where: {
          OR: [{ grantedViaOffer: true }, { qualifyingOrderId: "FOUNDER_LAUNCH_OFFER" }],
        },
      }),
      db.referralPassRequest.count({
        where: {
          status: "APPROVED",
          OR: [{ grantedViaOffer: true }, { qualifyingOrderId: "FOUNDER_LAUNCH_OFFER" }],
        },
      }),
    ]);

    return NextResponse.json({
      success: true,
      config,
      metrics: {
        claimsCount: config.claimsCount,
        totalOfferPasses,
        totalApprovedOfferPasses,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to retrieve launch offer data" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!isAuthorizedAdmin(session)) {
      return NextResponse.json({ error: "Unauthorized access" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));

    const updated = await LaunchOfferService.updateConfig({
      campaignName: body.campaignName,
      primaryHeadline: body.primaryHeadline,
      supportingMessage: body.supportingMessage,
      badgeText: body.badgeText,
      enabled: body.enabled,
      applyToAll: body.applyToAll,
      excludedJobIds: body.excludedJobIds,
      startDate: body.startDate ? new Date(body.startDate) : body.startDate === null ? null : undefined,
      endDate: body.endDate ? new Date(body.endDate) : body.endDate === null ? null : undefined,
    });

    return NextResponse.json({ success: true, config: updated });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to update launch offer config" },
      { status: 500 }
    );
  }
}
