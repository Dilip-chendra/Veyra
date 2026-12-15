import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";
import { EntitlementService } from "@/lib/services/entitlementService";
import { PartnerReferralService, REFERRAL_ATTRIBUTION_COOKIE, DEFAULT_ATTRIBUTION_WINDOW_DAYS } from "@/lib/services/partnerReferralService";
import { OAuthStateService } from "@/lib/services/oauthStateService";
import { resolveOAuthOrigin, validateAllowedOAuthOrigin, isSecureOrigin } from "@/lib/config/origin";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const cookieOrigin = validateAllowedOAuthOrigin(req.cookies.get("veyra_oauth_microsoft_origin")?.value);
  const origin = cookieOrigin || resolveOAuthOrigin(req);
  const secureCookie = isSecureOrigin(origin);
  const searchParams = req.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    console.warn(`[Microsoft OAuth Callback] Provider returned error: ${error}`);
    return NextResponse.redirect(new URL(`/login?error=${encodeURIComponent(error)}`, origin));
  }

  const savedState = req.cookies.get("veyra_oauth_microsoft_state")?.value;
  const validation = OAuthStateService.validateState(state, savedState);

  if (!validation.isValid) {
    console.warn(`[Microsoft OAuth Callback] State verification failed: reason=${validation.reason}`);
    return NextResponse.redirect(new URL("/login?error=invalid_oauth_state", origin));
  }

  const effectiveRef =
    validation.ref ||
    req.cookies.get(REFERRAL_ATTRIBUTION_COOKIE)?.value ||
    req.cookies.get("veyra_referral_attribution")?.value ||
    null;

  const safeReturnUrl = OAuthStateService.sanitizeReturnUrl(validation.returnUrl);

  const clientId = (process.env.MICROSOFT_CLIENT_ID || "").trim();
  const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || "").trim();
  const redirectUri = `${origin}/api/auth/callback/microsoft`;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=oauth_credentials_missing", origin));
  }

  try {
    // 1. Exchange authorization code for token
    const tokenRes = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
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
      console.error("[Microsoft OAuth Callback] Token exchange failed:", tokenData);
      return NextResponse.redirect(new URL("/login?error=token_exchange_failed", origin));
    }

    // 2. Fetch user profile from Microsoft Graph
    const userRes = await fetch("https://graph.microsoft.com/v1.0/me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const profile = await userRes.json();
    const rawEmail = profile.mail || profile.userPrincipalName;
    if (!userRes.ok || !rawEmail) {
      console.error("[Microsoft OAuth Callback] Profile fetch failed:", profile);
      return NextResponse.redirect(new URL("/login?error=profile_fetch_failed", origin));
    }
    let msClaims: Record<string, any> = {};
    if (typeof tokenData.id_token === "string" && tokenData.id_token.includes(".")) {
      try {
        const seg = tokenData.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        msClaims = JSON.parse(Buffer.from(seg, "base64").toString("utf8"));
      } catch {}
    }
    const isExternalGuest = String(rawEmail).includes("#EXT#");
    const unverifiedClaim =
      msClaims.xms_edov === false || msClaims.xms_edov === 0 || msClaims.email_verified === false;
    const missingVerifiedMail = !profile.mail && msClaims.xms_edov !== true && msClaims.email_verified !== true;
    if (isExternalGuest || unverifiedClaim || missingVerifiedMail) {
      return NextResponse.redirect(new URL("/login?error=email_not_verified", origin));
    }

    const email = normalizeEmail(rawEmail);
    const microsoftId = String(profile.id);
    const name = profile.displayName || "Microsoft User";

    // 3. Find or link user
    let user: any = await db.user.findUnique({
      where: { email },
      include: { oauthAccounts: true },
    });

    const isNewUser = !user;

    if (user) {
      const hasMicrosoft = user.oauthAccounts.some((oa: any) => oa.provider === "microsoft");
      if (!hasMicrosoft) {
        await db.oAuthAccount.create({
          data: {
            userId: user.id,
            provider: "microsoft",
            providerAccountId: microsoftId,
            email,
          },
        }).catch(() => {});
      }
    } else {
      user = await db.$transaction(async (tx) => {
        const newUser = await tx.user.create({
          data: {
            name,
            email,
            passwordHash: "oauth_microsoft_managed",
            role: "CANDIDATE",
            emailVerified: new Date(),
            trustState: "EMAIL_VERIFIED",
          },
        });

        await tx.oAuthAccount.create({
          data: {
            userId: newUser.id,
            provider: "microsoft",
            providerAccountId: microsoftId,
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

    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
    const userAgent = req.headers.get("user-agent") || "";

    // Decoupled Referral Attribution: Must NEVER fail user authentication
    if (isNewUser && user) {
      if (effectiveRef) {
        try {
          const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
          await ReferralRewardService.processReferralWelcomeReward({
            referredUserId: user.id,
            referralCode: effectiveRef,
            ipAddress: clientIp,
            userAgent,
          }).catch((err) => {
            console.warn("[Microsoft OAuth Callback] Welcome reward processing warning:", err?.message);
          });

          await PartnerReferralService.attributeUserSignup({
            userId: user.id,
            userEmail: user.email,
            tokenOrCode: effectiveRef,
            ipAddress: clientIp,
          }).catch((err) => {
            console.warn("[Microsoft OAuth Callback] Partner referral attribution warning:", err?.message);
          });
        } catch (refError) {
          console.warn("[Microsoft OAuth Callback] Non-fatal referral processing error:", refError);
        }
      }

      try {
        const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
        await ReferralRewardService.ensureUserReferralCode(user).catch(() => {});
      } catch {}
    }

    // 4. Device Registration and Identity Clustering (Isolated)
    const { DeviceService } = await import("@/lib/services/deviceService");
    const { IdentityClusterService } = await import("@/lib/services/identityClusterService");
    const deviceContext = DeviceService.extractDeviceContext(req);

    await DeviceService.registerDevice(deviceContext.installationId, userAgent, clientIp).catch(() => {});
    await DeviceService.associateAccount(deviceContext.installationId, user.id).catch(() => {});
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
    }).catch(() => {});

    const response = NextResponse.redirect(new URL(safeReturnUrl, origin));
    const cookie = setSessionCookie(token, secureCookie);
    response.cookies.set(cookie.name, cookie.value, cookie);
    response.cookies.delete("veyra_oauth_microsoft_state");
    response.cookies.delete("veyra_oauth_microsoft_origin");

    // Persist attribution cookie on response
    if (effectiveRef) {
      const maxAgeSeconds = DEFAULT_ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60;
      response.cookies.set(REFERRAL_ATTRIBUTION_COOKIE, effectiveRef, {
        path: "/",
        maxAge: maxAgeSeconds,
        httpOnly: false,
        sameSite: "lax",
        secure: secureCookie,
      });
      response.cookies.set("veyra_referral_attribution", effectiveRef, {
        path: "/",
        maxAge: maxAgeSeconds,
        httpOnly: false,
        sameSite: "lax",
        secure: secureCookie,
      });
    }

    DeviceService.setDeviceCookies(response, deviceContext.signedToken, deviceContext.installationId);

    return response;
  } catch (err: any) {
    console.error("[Microsoft OAuth Callback Fatal]:", err);
    return NextResponse.redirect(new URL("/login?error=oauth_internal_error", origin));
  }
}
