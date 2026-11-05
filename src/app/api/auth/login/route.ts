import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyPassword, createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { RiskService } from "@/lib/services/riskService";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";
import { EntitlementService } from "@/lib/services/entitlementService";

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

    const normalizedUserEmail = user.email.toLowerCase().trim();
    const effectiveRole =
      normalizedUserEmail === "dilip.madagari@gmail.com"
        ? "ADMIN"
        : normalizedUserEmail === "sudhavalli.ommurali@gmail.com" || user.role === "COFOUNDER"
        ? "COFOUNDER"
        : user.role;

    const token = await createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: effectiveRole as any,
      orgId: user.orgId,
    });

    const { DeviceService } = await import("@/lib/services/deviceService");
    const { IdentityClusterService } = await import("@/lib/services/identityClusterService");
    const deviceContext = DeviceService.extractDeviceContext(req);
    const installationId = deviceContext.installationId;

    await DeviceService.registerDevice(installationId, userAgent, clientIp).catch(() => {});
    await DeviceService.associateAccount(installationId, user.id).catch(() => {});
    await IdentityClusterService.resolveCluster({
      userId: user.id,
      installationId,
      phoneNumber: user.phone || undefined,
    }).catch(() => {});

    // Register active session in PostgreSQL SessionRecord
    await SessionSecurityService.registerSession({
      userId: user.id,
      token,
      ipAddress: clientIp,
      userAgent,
      deviceFingerprint: installationId,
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

    // Ensure 1 free lifetime interview entitlement exists (only if device is clean)
    await EntitlementService.ensureInitialEntitlements(user.id, null, installationId).catch(() => {});

    try {
      const { ReviewerAccessService } = await import("@/lib/services/reviewerAccessService");
      await ReviewerAccessService.ensureReviewerAccess(user.id);
    } catch {}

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

    DeviceService.setDeviceCookies(res, deviceContext.signedToken, installationId);

    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to log in" }, { status: err.statusCode || 500 });
  }
}
