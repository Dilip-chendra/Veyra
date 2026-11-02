import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { EmailCampaignService } from "@/lib/services/emailCampaignService";

export async function GET(req: NextRequest) {
  try {
    const founder = await FounderAuthorizationService.assertFounder(req);

    const { campaign, audit } = await EmailCampaignService.getOrCreateCampaign();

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
