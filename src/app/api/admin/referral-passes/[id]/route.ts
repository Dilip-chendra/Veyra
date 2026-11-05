import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { ReferralPassService } from "@/lib/services/referralPassService";

export const runtime = "nodejs";

export async function PATCH(
  req: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const founder = await FounderAuthorizationService.assertJobsAdmin(req);
    const { id } = await props.params;
    const body = await req.json().catch(() => ({}));

    if (!body.status || !["PENDING", "APPROVED", "REJECTED", "MORE_INFO_REQUIRED"].includes(body.status)) {
      return NextResponse.json(
        { error: "Invalid status. Allowed values: PENDING, APPROVED, REJECTED, MORE_INFO_REQUIRED." },
        { status: 400 }
      );
    }

    const updated = await ReferralPassService.updateRequestStatus({
      requestId: id,
      status: body.status,
      adminNotes: body.adminNotes,
      founderEmail: founder.email,
      founderUserId: founder.userId,
    });

    return NextResponse.json({
      success: true,
      message: `Referral pass request status updated to ${body.status}.`,
      request: updated,
    });
  } catch (error: any) {
    const status = error.statusCode || 500;
    return NextResponse.json({ error: error.message || "Founder authorization failed." }, { status });
  }
}
