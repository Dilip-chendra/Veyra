import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { EmailCampaignService } from "@/lib/services/emailCampaignService";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);

    const { campaign, audit } = await EmailCampaignService.getOrCreateCampaign();

    // Check if there are failed messages and fetch error reason
    const sampleFailedMessage = await db.emailCampaignMessage.findFirst({
      where: { campaignId: campaign.id, status: "FAILED" },
      select: { error: true, recipientEmail: true },
      orderBy: { updatedAt: "desc" },
    });

    const isDomainVerificationError =
      !!sampleFailedMessage?.error &&
      (sampleFailedMessage.error.includes("resend.com/domains") ||
        sampleFailedMessage.error.includes("testing emails to your own email address") ||
        sampleFailedMessage.error.includes("403"));

    const isQuotaExceededError =
      !!sampleFailedMessage?.error &&
      (sampleFailedMessage.error.includes("daily_quota_exceeded") ||
        sampleFailedMessage.error.includes("daily email sending quota") ||
        sampleFailedMessage.error.includes("429"));

    const sampleFirstName = "Alex";
    const sampleEmail = "alex.member@example.com";
    const htmlPreview = EmailCampaignService.renderHtml({
      firstName: sampleFirstName,
      email: sampleEmail,
      trackingEnabled: false,
    });
    const textPreview = EmailCampaignService.renderText({
      firstName: sampleFirstName,
      email: sampleEmail,
    });

    return NextResponse.json({
      success: true,
      founder: {
        email: founder.email,
        name: founder.name,
      },
      campaign,
      audit: {
        totalRegistered: audit.totalRegistered,
        eligibleCount: audit.eligibleCount,
        excludedCount: audit.excludedCount,
        breakdown: audit.breakdown,
        sampleRecipients: audit.eligibleRecipients.slice(0, 10).map((r) => ({
          email: r.email.replace(/(.{2})(.*)(@.*)/, "$1***$3"), // Mask for privacy
          firstName: r.firstName,
          role: r.role,
        })),
      },
      deliveryStatus: {
        lastError: sampleFailedMessage?.error || null,
        isDomainVerificationError,
        isQuotaExceededError,
      },
      previews: {
        subject: EmailCampaignService.CAMPAIGN_SUBJECT,
        previewText: EmailCampaignService.CAMPAIGN_PREVIEW_TEXT,
        html: htmlPreview,
        text: textPreview,
      },
    });
  } catch (err: any) {
    const status = err.statusCode || 500;
    return NextResponse.json({ error: err.message }, { status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);
    const body = await req.json();
    const action = body.action;

    if (action === "send_test") {
      const targetEmail = (body.targetEmail || founder.email || "").trim();
      if (!targetEmail) {
        return NextResponse.json({ error: "Missing test email address." }, { status: 400 });
      }

      console.log(`[AdminCampaignAPI] Sending test email to ${targetEmail} by founder ${founder.email}...`);
      const result = await EmailCampaignService.sendTestPreview(targetEmail);

      return NextResponse.json({
        success: result.success,
        messageId: result.messageId,
        error: result.error,
        targetEmail,
      });
    }

    if (action === "approve") {
      console.log(`[AdminCampaignAPI] Campaign approved by founder ${founder.email}`);
      const updatedCampaign = await EmailCampaignService.approveCampaign(founder.userId);

      return NextResponse.json({
        success: true,
        campaign: updatedCampaign,
      });
    }

    if (action === "reset_campaign" || action === "retry_failed") {
      console.log(`[AdminCampaignAPI] Campaign reset / retry requested by founder ${founder.email}`);
      const updatedCampaign = await EmailCampaignService.resetCampaignState({
        retryOnlyFailed: action === "retry_failed",
      });

      return NextResponse.json({
        success: true,
        campaign: updatedCampaign,
      });
    }

    if (action === "execute_bulk") {
      console.log(`[AdminCampaignAPI] LIVE bulk send initiated by founder ${founder.email}`);
      const result = await EmailCampaignService.executeBulkDispatch({
        adminUserId: founder.userId,
      });

      return NextResponse.json({
        success: true,
        result,
      });
    }

    return NextResponse.json({ error: "Unknown action specified." }, { status: 400 });
  } catch (err: any) {
    const status = err.statusCode || 500;
    return NextResponse.json({ error: err.message }, { status });
  }
}
