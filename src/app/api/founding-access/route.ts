import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { DeviceService } from "@/lib/services/deviceService";
import { FoundingAccessService } from "@/lib/services/foundingAccessService";

export const runtime = "nodejs";

/**
 * GET /api/founding-access
 * Returns the public offer parameters & seat availability (if unauthenticated)
 * or full personal grant + fair-use status (if authenticated).
 */
export async function GET(req: NextRequest) {
  try {
    const [session, seatSummary] = await Promise.all([
      getSessionFromRequest(req),
      FoundingAccessService.getRealSeatSummary(),
    ]);

    if (!session) {
      return NextResponse.json(
        {
          success: true,
          authenticated: false,
          offer: {
            offerName: seatSummary.config.offerName,
            status: seatSummary.config.status,
            freeMonthsDuration: seatSummary.config.freeMonthsDuration,
            candidateFairUseMonthlyCap: seatSummary.config.candidateFairUseMonthlyCap,
            employerPilotCap: seatSummary.config.employerPilotCap,
            maxFoundingAccounts: seatSummary.config.maxFoundingAccounts,
            activatedGenuineAccounts: seatSummary.activatedGenuineAccounts,
            remainingCapacity: seatSummary.remainingCapacity,
            offerCurrentlyOpen: seatSummary.offerCurrentlyOpen,
            paymentCardRequired: false,
            autoRenew: false,
          },
        },
        { headers: { "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0" } }
      );
    }

    const userStatus = await FoundingAccessService.getUserFoundingStatus(session.userId);

    return NextResponse.json(
      {
        success: true,
        authenticated: true,
        offer: {
          offerName: seatSummary.config.offerName,
          status: seatSummary.config.status,
          freeMonthsDuration: seatSummary.config.freeMonthsDuration,
          candidateFairUseMonthlyCap: seatSummary.config.candidateFairUseMonthlyCap,
          employerPilotCap: seatSummary.config.employerPilotCap,
          maxFoundingAccounts: seatSummary.config.maxFoundingAccounts,
          activatedGenuineAccounts: seatSummary.activatedGenuineAccounts,
          remainingCapacity: seatSummary.remainingCapacity,
          offerCurrentlyOpen: seatSummary.offerCurrentlyOpen,
          paymentCardRequired: false,
          autoRenew: false,
        },
        userStatus,
      },
      { headers: { "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load Founding Access status" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/founding-access
 * Activates VEYRAI FOUNDING ACCESS — 8 MONTHS FREE for the authenticated account.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Please sign in to activate VEYRAI FOUNDING ACCESS." }, { status: 401 });
  }

  try {
    const deviceCtx = DeviceService.extractDeviceContext(req);
    const result = await FoundingAccessService.activateFoundingAccess({
      userId: session.userId,
      installationId: deviceCtx.installationId,
    });

    if (!result.activated && !result.alreadyActive) {
      return NextResponse.json(
        { success: false, error: result.error, userStatus: result.status },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      alreadyActive: Boolean(result.alreadyActive),
      userStatus: result.status,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to activate Founding Access" },
      { status: 500 }
    );
  }
}
