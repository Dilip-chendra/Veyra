import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";
import { db } from "@/lib/db";
import { IdentityService } from "@/lib/services/identityService";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { DeviceService } from "@/lib/services/deviceService";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 });
  }

  const clientIp = RateLimitService.getClientIp(req);
  const userAgent = req.headers.get("user-agent") || "";
  const installationId = DeviceService.extractInstallationId(req);

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action || "VERIFY_OTP"; // "REQUEST_OTP" | "VERIFY_OTP"
    const phoneNumber = typeof body.phoneNumber === "string" ? body.phoneNumber.trim() : "";

    if (!phoneNumber) {
      return NextResponse.json({ error: "Phone number is required." }, { status: 400 });
    }

    if (action === "REQUEST_OTP") {
      const res = await IdentityService.requestPhoneOtp({
        userId: session.userId,
        phoneNumber,
        ipAddress: clientIp,
        userAgent,
      });

      return NextResponse.json(res);
    }

    if (action === "VERIFY_OTP") {
      const otp = typeof body.otp === "string" ? body.otp.trim() : "";
      if (!otp) {
        return NextResponse.json({ error: "Verification code is required." }, { status: 400 });
      }

      const res = await IdentityService.verifyPhoneOtp({
        userId: session.userId,
        phoneNumber,
        otp,
        ipAddress: clientIp,
        userAgent,
        installationId,
      });

      return NextResponse.json(res);
    }

    return NextResponse.json({ error: "Invalid action. Supported: REQUEST_OTP, VERIFY_OTP." }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Phone verification failed." }, { status: err.statusCode || 400 });
  }
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: {
      phone: true,
      phoneVerified: true,
      trustState: true,
    },
  });

  return NextResponse.json({
    phone: user?.phone || null,
    isVerified: Boolean(user?.phoneVerified),
    trustState: user?.trustState || "IDENTITY_UNVERIFIED",
  });
}
