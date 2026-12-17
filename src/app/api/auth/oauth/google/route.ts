import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { OAuthStateService } from "@/lib/services/oauthStateService";
import { REFERRAL_ATTRIBUTION_COOKIE, DEFAULT_ATTRIBUTION_WINDOW_DAYS } from "@/lib/services/partnerReferralService";
import { resolveOAuthOrigin, isSecureOrigin } from "@/lib/config/origin";
import { recordLiveAnalyticsEventPrisma } from "@/lib/analytics/liveAnalyticsLedger";

export const runtime = "nodejs";

/**
 * Initiates the Google OAuth 2.0 Authorization Flow
 */
export async function GET(req: NextRequest) {
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const origin = resolveOAuthOrigin(req);
  const redirectUri = `${origin}/api/auth/callback/google`;
  const secureCookie = isSecureOrigin(origin);

  if (!clientId) {
    return NextResponse.redirect(
      new URL("/login?error=oauth_config_missing&provider=Google", origin)
    );
  }

  const refParam =
    req.nextUrl.searchParams.get("ref") ||
    req.cookies.get(REFERRAL_ATTRIBUTION_COOKIE)?.value ||
    req.cookies.get("veyra_referral_attribution")?.value ||
    null;

  const returnUrlParam =
    req.nextUrl.searchParams.get("returnUrl") ||
    req.nextUrl.searchParams.get("redirect") ||
    null;

  const { state, nonce } = OAuthStateService.encodeState({
    ref: refParam,
    returnUrl: returnUrlParam,
  });

  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl.toString());

  // Store CSRF nonce and canonical OAuth origin in HttpOnly secure cookies
  response.cookies.set("veyra_oauth_google_state", nonce, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 15, // 15 minutes window
  });
  response.cookies.set("veyra_oauth_google_origin", origin, {
    httpOnly: true,
    secure: secureCookie,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 15,
  });

  // Preserve referral attribution across redirect
  if (refParam) {
    const maxAgeSeconds = DEFAULT_ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60;
    response.cookies.set(REFERRAL_ATTRIBUTION_COOKIE, refParam.trim(), {
      path: "/",
      maxAge: maxAgeSeconds,
      httpOnly: false,
      sameSite: "lax",
      secure: secureCookie,
    });
    response.cookies.set("veyra_referral_attribution", refParam.trim(), {
      path: "/",
      maxAge: maxAgeSeconds,
      httpOnly: false,
      sameSite: "lax",
      secure: secureCookie,
    });
  }

  return response;
}

/**
 * Enterprise Google OAuth & Identity Linking Handler (POST for client SDKs)
 */
export async function POST(req: NextRequest) {
  try {
    const clientIp = RateLimitService.getClientIp(req);
    const userAgent = req.headers.get("user-agent") || "";

    await RateLimitService.assertRateLimit(
      `oauth_google:${clientIp}`,
      10,
      600,
      "Too many social login attempts. Please wait a moment."
    );

    const body = await req.json().catch(() => ({}));
    const googleId = typeof body.googleId === "string" ? body.googleId.trim() : "";
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const name = typeof body.name === "string" ? body.name.trim() : "Google User";

    if (!googleId || !email) {
      return NextResponse.json({ error: "Google ID and email are required" }, { status: 400 });
    }

    // 1. Check if OAuth account already exists
    const existingOAuth = await db.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: "google",
          providerAccountId: googleId,
        },
      },
      include: { user: true },
    });

    let targetUser: any = null;
    let isNewAccount = false;

    if (existingOAuth) {
      targetUser = existingOAuth.user;
    } else {
      // 2. Check if a user with this normalized email already exists
      const existingUser = await db.user.findUnique({
        where: { email },
      });

      if (existingUser) {
        // Link OAuth identity to existing Veyrai user
        await db.oAuthAccount.create({
          data: {
            userId: existingUser.id,
            provider: "google",
            providerAccountId: googleId,
            email,
          },
        }).catch(() => {});
        targetUser = existingUser;
      } else {
        isNewAccount = true;
        const normalizedOAuthEmail = email.toLowerCase().trim();
        const initialOAuthRole =
          normalizedOAuthEmail === "dilip.madagari@gmail.com"
            ? "ADMIN"
            : normalizedOAuthEmail === "sudhavalli.ommurali@gmail.com"
            ? "COFOUNDER"
            : "CANDIDATE";

        targetUser = await db.$transaction(async (tx) => {
          const newUser = await tx.user.create({
            data: {
              name,
              email,
              passwordHash: "oauth_google_managed",
              role: initialOAuthRole,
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
    }

    if (isNewAccount && targetUser) {
      const refParam =
        req.nextUrl.searchParams.get("ref") ||
        (body as any).ref ||
        req.cookies.get(REFERRAL_ATTRIBUTION_COOKIE)?.value ||
        req.cookies.get("veyra_referral_attribution")?.value ||
        null;

      if (refParam) {
        try {
          const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
          await ReferralRewardService.processReferralWelcomeReward({
            referredUserId: targetUser.id,
            referralCode: refParam,
            ipAddress: clientIp,
            userAgent,
          }).catch(() => {});
        } catch (refErr) {
          console.warn("[Google OAuth POST] Non-fatal referral welcome reward warning:", refErr);
        }
      }

      try {
        const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
        await ReferralRewardService.ensureUserReferralCode(targetUser).catch(() => {});
      } catch {}
    }

    // Generate session token and record active session
    const effectiveRole =
      targetUser.email.toLowerCase().trim() === "dilip.madagari@gmail.com"
        ? "ADMIN"
        : targetUser.email.toLowerCase().trim() === "sudhavalli.ommurali@gmail.com" || targetUser.role === "COFOUNDER"
        ? "COFOUNDER"
        : targetUser.role;

    const token = await createSessionToken({
      userId: targetUser.id,
      email: targetUser.email,
      name: targetUser.name,
      role: effectiveRole as any,
    });

    await SessionSecurityService.registerSession({
      userId: targetUser.id,
      token,
      ipAddress: clientIp,
      userAgent,
    }).catch(() => {});

    if (!targetUser.email.toLowerCase().endsWith("@example.test")) {
      if (isNewAccount) {
        await recordLiveAnalyticsEventPrisma(db as any, {
          eventType: "NEW_REGISTRATION",
          entityId: targetUser.id,
          userId: targetUser.id,
        }).catch(() => {});
      }
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "ACCOUNT_VERIFICATION",
        entityId: targetUser.id,
        userId: targetUser.id,
        metadata: { channel: "google_oauth" },
      }).catch(() => {});
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "USER_ACTIVITY",
        entityId: targetUser.id,
        userId: targetUser.id,
      }).catch(() => {});
    }

    const res = NextResponse.json({
      success: true,
      user: {
        id: targetUser.id,
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
        phone: targetUser.phone,
        phoneVerified: targetUser.phoneVerified,
        trustState: targetUser.trustState,
      },
      requiresPhoneVerification: !targetUser.phoneVerified,
    });

    const cookie = setSessionCookie(token);
    res.cookies.set(cookie.name, cookie.value, cookie);
    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to authenticate with Google" }, { status: 500 });
  }
}
