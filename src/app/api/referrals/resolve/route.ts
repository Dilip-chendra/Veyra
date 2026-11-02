import { NextRequest, NextResponse } from "next/server";
import {
  PartnerReferralService,
  REFERRAL_ATTRIBUTION_COOKIE,
  DEFAULT_ATTRIBUTION_WINDOW_DAYS,
} from "@/lib/services/partnerReferralService";
import { EnvConfig } from "@/lib/config/env";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const code = url.searchParams.get("ref") || url.searchParams.get("code");

    if (!code) {
      return NextResponse.json({ error: "Missing referral code parameter." }, { status: 400 });
    }

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "";
    const userAgent = req.headers.get("user-agent") || "";
    const referrerUrl = req.headers.get("referer") || "";
    const landingPage = url.searchParams.get("landingPage") || "/";
    const campaign = url.searchParams.get("utm_campaign") || undefined;
    const visitorId = url.searchParams.get("vid") || undefined;

    const result = await PartnerReferralService.recordClick({
      code,
      anonymousVisitorId: visitorId,
      landingPage,
      referrerUrl,
      ipAddress,
      userAgent,
      campaign,
    });

    let token = result.token;
    let partnerInfo = result.partner;

    if (!result.success || !token) {
      // Fallback: Check if code is a genuine student peer referral
      const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
      const studentCode = await ReferralRewardService.resolveReferralCode(code);
      if (studentCode.isValid) {
        token = studentCode.code;
      } else {
        return NextResponse.json(
          { success: false, error: result.message || "Invalid or inactive referral code." },
          { status: 404 }
        );
      }
    }

    const response = NextResponse.json({
      success: true,
      partner: partnerInfo,
      token,
    });

    // Set first-party secure attribution cookie (90 days default)
    response.cookies.set({
      name: REFERRAL_ATTRIBUTION_COOKIE,
      value: token,
      maxAge: DEFAULT_ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60,
      path: "/",
      httpOnly: false,
      sameSite: "lax",
      secure: EnvConfig.isProduction(),
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to resolve referral code." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const code = body.code || body.ref;

    if (!code) {
      return NextResponse.json({ error: "Missing referral code." }, { status: 400 });
    }

    const ipAddress =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "";
    const userAgent = req.headers.get("user-agent") || "";

    const result = await PartnerReferralService.recordClick({
      code,
      anonymousVisitorId: body.visitorId,
      landingPage: body.landingPage || "/",
      referrerUrl: body.referrerUrl || req.headers.get("referer") || "",
      ipAddress,
      userAgent,
      campaign: body.campaign,
    });

    if (!result.success || !result.token) {
      return NextResponse.json(
        { success: false, error: result.message || "Invalid or inactive referral code." },
        { status: 404 }
      );
    }

    const response = NextResponse.json({
      success: true,
      partner: result.partner,
      token: result.token,
    });

    response.cookies.set({
      name: REFERRAL_ATTRIBUTION_COOKIE,
      value: result.token,
      maxAge: DEFAULT_ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60,
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: EnvConfig.isProduction(),
    });

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to resolve referral code." },
      { status: 500 }
    );
  }
}
