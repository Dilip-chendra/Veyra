import { NextRequest, NextResponse } from "next/server";
import { OAuthStateService } from "@/lib/services/oauthStateService";
import { REFERRAL_ATTRIBUTION_COOKIE, DEFAULT_ATTRIBUTION_WINDOW_DAYS } from "@/lib/services/partnerReferralService";

export const runtime = "nodejs";

/**
 * Initiates the Microsoft OAuth 2.0 Authorization Flow
 */
export async function GET(req: NextRequest) {
  const clientId = process.env.MICROSOFT_CLIENT_ID || "a16cd1af-4b6c-464c-8577-de4997025c43";
  const origin = req.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
  const redirectUri = `${origin}/api/auth/callback/microsoft`;

  if (!clientId || clientId.trim() === "") {
    return NextResponse.redirect(
      new URL("/login?error=oauth_config_missing&provider=Microsoft", origin)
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

  const authUrl = new URL("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile User.Read");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl.toString());

  // Store CSRF nonce in HttpOnly secure cookie
  response.cookies.set("veyra_oauth_microsoft_state", nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 15, // 15 minutes window
  });

  // Preserve referral attribution across redirect
  if (refParam) {
    const maxAgeSeconds = DEFAULT_ATTRIBUTION_WINDOW_DAYS * 24 * 60 * 60;
    response.cookies.set(REFERRAL_ATTRIBUTION_COOKIE, refParam.trim(), {
      path: "/",
      maxAge: maxAgeSeconds,
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    response.cookies.set("veyra_referral_attribution", refParam.trim(), {
      path: "/",
      maxAge: maxAgeSeconds,
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }

  return response;
}
