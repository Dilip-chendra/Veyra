import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyPassword, createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { RiskService } from "@/lib/services/riskService";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";

export async function POST(req: NextRequest) {
  try {
    const clientIp = RateLimitService.getClientIp(req);
    const userAgent = req.headers.get("user-agent") || "";

    // 1. Rate Limiting: Max 10 login attempts per 15 minutes per IP
    await RateLimitService.assertRateLimit(
      `login:ip:${clientIp}`,
      15,
      900,
      "Too many login attempts. Please wait 15 minutes before trying again."
    );

    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const user = await db.user.findUnique({ where: { email } });
    if (!user) {
      await RiskService.logAbuseEvent({
        eventType: "FAILED_LOGIN_UNKNOWN_ACCOUNT",
        severity: "LOW",
        ipAddress: clientIp,
        userAgent,
        metadata: { emailAttempted: email },
      });
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await RiskService.logAbuseEvent({
        userId: user.id,
        eventType: "FAILED_LOGIN_BAD_PASSWORD",
        severity: "LOW",
        ipAddress: clientIp,
        userAgent,
      });
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as any,
      orgId: user.orgId,
    });

    // Register active session in PostgreSQL SessionRecord
    await SessionSecurityService.registerSession({
      userId: user.id,
      token,
      ipAddress: clientIp,
      userAgent,
    });

    // Audit event
    await db.auditEvent.create({
      data: {
        userId: user.id,
        action: "LOGIN_SUCCESS",
        ipAddress: clientIp,
        userAgent,
        details: JSON.stringify({ email: user.email }),
      },
    }).catch(() => {});

    const res = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        orgId: user.orgId,
        phone: user.phone,
        phoneVerified: user.phoneVerified,
        emailVerified: user.emailVerified,
        trustState: user.trustState,
      },
    });

    const cookie = setSessionCookie(token);
    res.cookies.set(cookie.name, cookie.value, cookie);
    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to log in" }, { status: err.statusCode || 500 });
  }
}
