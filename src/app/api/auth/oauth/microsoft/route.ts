import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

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

  const refParam = req.nextUrl.searchParams.get("ref") || req.cookies.get("veyra_referral_attribution")?.value;
  const rawState = crypto.randomUUID();
  const state = refParam ? `${rawState}__ref_${encodeURIComponent(refParam.trim())}` : rawState;

  const authUrl = new URL("https://login.microsoftonline.com/common/oauth2/v2.0/authorize");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile User.Read");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set("veyra_oauth_microsoft_state", rawState, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 10,
  });

  if (refParam) {
    response.cookies.set("veyra_referral_attribution", refParam.trim(), {
      path: "/",
      maxAge: 90 * 24 * 60 * 60,
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }

  return response;
}
