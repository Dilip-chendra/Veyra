import { NextRequest, NextResponse } from "next/server";
import { EmailCampaignService } from "@/lib/services/emailCampaignService";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const target = searchParams.get("target") as "referral" | "jobs" | "partner" | null;
  const campaignKey = searchParams.get("c") || EmailCampaignService.CAMPAIGN_KEY;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world").replace(/\/$/, "");

  if (target && ["referral", "jobs", "partner"].includes(target)) {
    // Non-blocking asynchronous click counter increment
    EmailCampaignService.recordClick(target, campaignKey).catch((err) => {
      console.warn("[EmailTrack] Failed to increment click counter:", err.message);
    });
  }

  let destination = `${appUrl}`;
  if (target === "referral") {
    destination = `${appUrl}/refer-and-earn?utm_source=email&utm_medium=announcement&utm_campaign=${encodeURIComponent(campaignKey)}`;
  } else if (target === "jobs") {
    destination = `${appUrl}/jobs?utm_source=email&utm_medium=announcement&utm_campaign=${encodeURIComponent(campaignKey)}`;
  } else if (target === "partner") {
    destination = `mailto:founder@veyrai.world?subject=${encodeURIComponent("Veyrai Campus & Community Partnership Inquiry")}&body=${encodeURIComponent("Hi Dilip,\n\nI am interested in partnering with Veyrai for our student group / campus community.\n\nBest regards,")}`;
  }

  return NextResponse.redirect(destination, 302);
}
