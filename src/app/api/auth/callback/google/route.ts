import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";
import { EntitlementService } from "@/lib/services/entitlementService";
import { PartnerReferralService, REFERRAL_ATTRIBUTION_COOKIE } from "@/lib/services/partnerReferralService";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
  const searchParams = req.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error)}`, origin));
  }

  const savedState = req.cookies.get("veyra_oauth_google_state")?.value;
  if (!state || !savedState || state !== savedState) {
    return NextResponse.redirect(new URL("/login?error=invalid_oauth_state", origin));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID || "442727387583-39bkdoagtkkhhqmo23fmsrb0et65d2v5.apps.googleusercontent.com";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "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";
  const redirectUri = `${origin}/api/auth/callback/google`;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=oauth_credentials_missing", origin));
  }

  try {
    // 1. Exchange code for access token
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: code || "",
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      console.error("[Google OAuth Callback] Token exchange failed:", tokenData);
      return NextResponse.redirect(new URL("/login?error=token_exchange_failed", origin));
    }

    // 2. Fetch user profile from Google
    const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const profile = await userRes.json();
    if (!userRes.ok || !profile.email) {
      console.error("[Google OAuth Callback] Profile fetch failed:", profile);
      return NextResponse.redirect(new URL("/login?error=profile_fetch_failed", origin));
    }

    const email = normalizeEmail(profile.email);
    const googleId = String(profile.sub);
    const name = profile.name || "Google User";

    // 3. Find or link user
    let user: any = await db.user.findUnique({
      where: { email },
      include: { oauthAccounts: true },
    });

    const isNewUser = !user;

    if (user) {
      // Check if google account is linked
      const hasGoogle = user.oauthAccounts.some((oa: any) => oa.provider === "google");
      if (!hasGoogle) {
        await db.oAuthAccount.create({
          data: {
            userId: user.id,
            provider: "google",
            providerAccountId: googleId,
            email,
          },
        }).catch(() => {});
      }
    } else {
      // Create new user with verified email
      user = await db.$transaction(async (tx) => {
        const newUser = await tx.user.create({
          data: {
            name,
            email,
            passwordHash: "oauth_google_managed",
            role: "CANDIDATE",
            emailVerified: new Date(),
            trustState: "EMAIL_VERIFIED",
          },
        });

        await tx.oAuthAccount.create({
          data: {
            userId: newUser.id,
            provider: "google",
            providerAccountId: googleId,
            email,
          },
        });

        await tx.candidateProfile.create({
          data: {
            userId: newUser.id,
            targetRole: "Software Engineer",
            experienceLevel: "Mid-Level",
          },
        });

        await tx.identityRiskProfile.create({
          data: {
            userId: newUser.id,
            riskScore: 0,
            riskLevel: "LOW",
            trustState: "EMAIL_VERIFIED",
          },
        });

        return newUser;
      });
    }

    if (isNewUser && user) {
      const stateParam = req.nextUrl.searchParams.get("state") || "";
      let stateRef: string | null = null;
      if (stateParam.includes("__ref_")) {
        try {
          stateRef = decodeURIComponent(stateParam.split("__ref_")[1]);
        } catch (e) {}
      }

      const refCookie = req.cookies.get(REFERRAL_ATTRIBUTION_COOKIE)?.value;
      const effectiveRef = stateRef || refCookie;
      const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
      const userAgent = req.headers.get("user-agent") || "";

      if (effectiveRef) {
        const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
        await ReferralRewardService.processReferralWelcomeReward({
          referredUserId: user.id,
          referralCode: effectiveRef,
          ipAddress: clientIp,
          userAgent,
        }).catch(() => {});

        await PartnerReferralService.attributeUserSignup({
          userId: user.id,
          userEmail: user.email,
          tokenOrCode: effectiveRef,
          ipAddress: clientIp,
        }).catch(() => {});
      }

      const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
      await ReferralRewardService.ensureUserReferralCode(user).catch(() => {});
    }

    // 4. Device Registration and Identity Clustering
    const { DeviceService } = await import("@/lib/services/deviceService");
    const { IdentityClusterService } = await import("@/lib/services/identityClusterService");
    const deviceContext = DeviceService.extractDeviceContext(req);
    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "";
    const userAgent = req.headers.get("user-agent") || "";

    await DeviceService.registerDevice(deviceContext.installationId, userAgent, clientIp);
    await DeviceService.associateAccount(deviceContext.installationId, user.id);
    await IdentityClusterService.resolveCluster({
      userId: user.id,
      installationId: deviceContext.installationId,
    }).catch(() => {});

    // Ensure 1 free lifetime interview entitlement is seeded (only if device has not consumed a trial)
    await EntitlementService.ensureInitialEntitlements(user.id, null, deviceContext.installationId).catch(() => {});

    try {
      const { ReviewerAccessService } = await import("@/lib/services/reviewerAccessService");
      await ReviewerAccessService.ensureReviewerAccess(user.id);
    } catch {}

    // 5. Issue session token and cookie
    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as any,
    });

    await SessionSecurityService.registerSession({
      userId: user.id,
      token,
      ipAddress: clientIp,
      userAgent,
      deviceFingerprint: deviceContext.installationId,
    });

    const response = NextResponse.redirect(new URL("/dashboard", origin));
    const cookie = setSessionCookie(token);
    response.cookies.set(cookie.name, cookie.value, cookie);
    response.cookies.delete("veyra_oauth_google_state");

    DeviceService.setDeviceCookies(response, deviceContext.signedToken, deviceContext.installationId);

    return response;
  } catch (err: any) {
    console.error("[Google OAuth Callback Fatal]:", err);
    return NextResponse.redirect(new URL("/login?error=oauth_internal_error", origin));
  }
}
