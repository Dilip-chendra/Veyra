import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { FoundingAccessService } from "@/lib/services/foundingAccessService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const summary = await FoundingAccessService.getRealSeatSummary();
    return NextResponse.json({ success: true, ...summary });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to fetch Founding Access settings" },
      { status: err?.statusCode || 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);
    const body = await req.json().catch(() => ({}));

    const updated = await FoundingAccessService.updateConfig({
      offerName: typeof body.offerName === "string" ? body.offerName : undefined,
      status:
        body.status === "ACTIVE" || body.status === "PAUSED" || body.status === "CLOSED"
          ? body.status
          : undefined,
      freeMonthsDuration:
        typeof body.freeMonthsDuration === "number" ? Math.max(1, Math.min(24, body.freeMonthsDuration)) : undefined,
      maxFoundingAccounts:
        typeof body.maxFoundingAccounts === "number" ? Math.max(1, body.maxFoundingAccounts) : undefined,
      candidateFairUseMonthlyCap:
        typeof body.candidateFairUseMonthlyCap === "number"
          ? Math.max(1, body.candidateFairUseMonthlyCap)
          : undefined,
      employerPilotCap:
        typeof body.employerPilotCap === "number" ? Math.max(1, body.employerPilotCap) : undefined,
      eligibleAccountTypes: Array.isArray(body.eligibleAccountTypes)
        ? body.eligibleAccountTypes
        : undefined,
      requireEmailVerification:
        typeof body.requireEmailVerification === "boolean" ? body.requireEmailVerification : undefined,
      oneGrantPerDevice: typeof body.oneGrantPerDevice === "boolean" ? body.oneGrantPerDevice : undefined,
      offerStartsAt:
        body.offerStartsAt === null
          ? null
          : typeof body.offerStartsAt === "string" && body.offerStartsAt
          ? new Date(body.offerStartsAt)
          : undefined,
      offerClosesAt:
        body.offerClosesAt === null
          ? null
          : typeof body.offerClosesAt === "string" && body.offerClosesAt
          ? new Date(body.offerClosesAt)
          : undefined,
    });

    return NextResponse.json({ success: true, config: updated });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update Founding Access settings" },
      { status: err?.statusCode || 500 }
    );
  }
}
