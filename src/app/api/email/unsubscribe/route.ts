import { NextRequest, NextResponse } from "next/server";
import { EmailCampaignService } from "@/lib/services/emailCampaignService";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, token, reason } = body;

    if (!email || !token) {
      return NextResponse.json(
        { error: "Missing required fields: email and token." },
        { status: 400 }
      );
    }

    const isValid = EmailCampaignService.verifyUnsubscribeToken(email, token);
    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid or expired unsubscription token." },
        { status: 403 }
      );
    }

    await EmailCampaignService.unsubscribe(email, token, reason);

    return NextResponse.json({
      success: true,
      message: "You have been successfully unsubscribed from platform announcement emails.",
    });
  } catch (err: any) {
    console.error("[UnsubscribeAPI] Error:", err.message);
    return NextResponse.json(
      { error: err.message || "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
