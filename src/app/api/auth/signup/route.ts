import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { IdentityService } from "@/lib/services/identityService";
import { RiskService } from "@/lib/services/riskService";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";
import { ReferralService } from "@/lib/services/referralService";
import { PartnerReferralService, REFERRAL_ATTRIBUTION_COOKIE } from "@/lib/services/partnerReferralService";
import { DeviceService } from "@/lib/services/deviceService";
import { EmailIntelligenceService } from "@/lib/services/emailIntelligenceService";
import { BotVerificationService } from "@/lib/services/botVerificationService";
import { IdentityClusterService } from "@/lib/services/identityClusterService";
import { RiskEngine } from "@/lib/services/riskEngine";
import { EntitlementService } from "@/lib/services/entitlementService";
import { recordLiveAnalyticsEventPrisma } from "@/lib/analytics/liveAnalyticsLedger";

export async function POST(req: NextRequest) {
  try {
    const clientIp = RateLimitService.getClientIp(req);
    const userAgent = req.headers.get("user-agent") || "";
    const deviceContext = DeviceService.extractDeviceContext(req);
    const installationId = deviceContext.installationId;

    // 1. Rate Limiting: Max 5 signups per 15 minutes per IP
    await RateLimitService.assertRateLimit(
      `signup:ip:${clientIp}`,
      5,
      900,
      "Too many account creation attempts from this network. Please try again later."
    );

    // Rate Limiting per Device Instance: Max 3 signups per hour per device
    await RateLimitService.assertRateLimit(
      `signup:device:${installationId}`,
      3,
      3600,
      "Too many account registrations on this device. Please use your existing account."
    );

    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const referralCode = typeof body.ref === "string" ? body.ref.trim() : "";
    const botToken = body.botToken;

    // Optional Bot Verification Challenge (if configured)
    const botCheck = await BotVerificationService.verifyToken({
      token: botToken,
      ipAddress: clientIp,
      action: "signup",
    });
    if (!botCheck.success) {
      return NextResponse.json({ error: botCheck.error || "Bot verification failed." }, { status: 400 });
    }

    if (!name || !email || !password) {
      return NextResponse.json({ error: "Name, email, and password are required" }, { status: 400 });
    }

    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters long" }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json({ error: "Invalid email format" }, { status: 400 });
    }

    // 2. Email Intelligence: Disposable Email Detection
    const emailIntel = EmailIntelligenceService.analyze(email);
    if (emailIntel.isDisposable) {
      await RiskService.logAbuseEvent({
        eventType: "DISPOSABLE_EMAIL_SIGNUP_BLOCKED",
        severity: "MEDIUM",
        ipAddress: clientIp,
        userAgent,
        metadata: { email, domain: emailIntel.domain },
        actionTaken: "BLOCKED",
      });
      return NextResponse.json(
        { error: "Disposable and temporary email addresses are not permitted. Please use a valid personal or university email." },
        { status: 400 }
      );
    }

    // Normalize phone if provided
    let normalizedPhone: string | null = null;
    if (rawPhone) {
      try {
        normalizedPhone = IdentityService.normalizePhoneNumber(rawPhone);
      } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
    }

    // Check duplicate email
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in or use account recovery." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    // Atomic creation
    const user = await db.$transaction(async (tx) => {
      const normalizedSignupEmail = email.toLowerCase().trim();
      const initialRole =
        normalizedSignupEmail === "dilip.madagari@gmail.com"
          ? "ADMIN"
          : normalizedSignupEmail === "sudhavalli.ommurali@gmail.com"
          ? "COFOUNDER"
          : "CANDIDATE";
      const isCoFounderOrFounder = normalizedSignupEmail === "dilip.madagari@gmail.com" || normalizedSignupEmail === "sudhavalli.ommurali@gmail.com";

      const newUser = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: initialRole,
          phone: normalizedPhone,
          trustState: isCoFounderOrFounder ? "EMAIL_VERIFIED" : "IDENTITY_UNVERIFIED",
          emailVerified: isCoFounderOrFounder ? new Date() : null,
        },
      });

      await tx.candidateProfile.create({
        data: {
          userId: newUser.id,
          targetRole: "Software Engineer",
          experienceLevel: "Mid-Level",
        },
      });

      // Initialize empty Risk Profile
      await tx.identityRiskProfile.create({
        data: {
          userId: newUser.id,
          riskScore: 0,
          riskLevel: "LOW",
          trustState: "IDENTITY_UNVERIFIED",
        },
      });

      return newUser;
    });

    // Ensure 1 free lifetime interview entitlement is seeded immediately at registration (only if device is clean)
    await EntitlementService.ensureInitialEntitlements(user.id, null, installationId).catch((err) => {
      console.warn("[Signup] Failed to seed initial entitlement:", err);
    });

    // Handle Referral Welcome Reward & Partner Affiliate Attribution (Decoupled & Non-blocking)
    const refCookie =
      req.cookies.get(REFERRAL_ATTRIBUTION_COOKIE)?.value ||
      req.cookies.get("veyra_referral_attribution")?.value;
    const effectiveRef = referralCode || refCookie;

    if (effectiveRef) {
      try {
        const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
        await ReferralRewardService.processReferralWelcomeReward({
          referredUserId: user.id,
          referralCode: effectiveRef,
          ipAddress: clientIp,
          userAgent,
        }).catch((err) => {
          console.warn("[Signup] Failed to process referral welcome reward:", err?.message);
        });

        // Also attribute to Partner tracking if code belongs to an affiliate partner
        await PartnerReferralService.attributeUserSignup({
          userId: user.id,
          userEmail: user.email,
          tokenOrCode: effectiveRef,
          ipAddress: clientIp,
        }).catch((err) => {
          console.warn("[Signup] Partner referral attribution warning:", err?.message);
        });
      } catch (refErr) {
        console.warn("[Signup] Non-fatal referral processing error:", refErr);
      }
    }

    // Ensure newly registered user has a clean, readable referral code
    try {
      const { ReferralRewardService } = await import("@/lib/services/referralRewardService");
      await ReferralRewardService.ensureUserReferralCode(user).catch(() => {});
    } catch {}

    // Register Device & Cluster Graph (Defensively isolated to protect signup success)
    await DeviceService.registerDevice(installationId, userAgent, clientIp).catch(() => {});
    await DeviceService.associateAccount(installationId, user.id).catch(() => {});
    await IdentityClusterService.resolveCluster({
      userId: user.id,
      installationId,
      phoneNumber: normalizedPhone || undefined,
    }).catch(() => {});

    // Run multi-signal risk evaluation
    await RiskEngine.evaluateIdentity({
      userId: user.id,
      email: user.email,
      phoneNumber: normalizedPhone || undefined,
      installationId,
      ipAddress: clientIp,
    }).catch(() => {});

    // Create session token and register server-side session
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
      deviceFingerprint: installationId,
    });

    // Audit Event
    await db.auditEvent.create({
      data: {
        userId: user.id,
        action: "ACCOUNT_CREATED",
        ipAddress: clientIp,
        userAgent,
        details: JSON.stringify({ email: user.email, phone: normalizedPhone, installationId }),
      },
    }).catch(() => {});

    if (!user.email.toLowerCase().endsWith("@example.test")) {
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "NEW_REGISTRATION",
        entityId: user.id,
        userId: user.id,
      }).catch(() => {});
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "USER_ACTIVITY",
        entityId: user.id,
        userId: user.id,
      }).catch(() => {});
      if (String(user.role || "").toUpperCase() === "EMPLOYER") {
        await recordLiveAnalyticsEventPrisma(db as any, {
          eventType: "EMPLOYER_REGISTRATION",
          entityId: user.id,
          userId: user.id,
        }).catch(() => {});
      }
    }

    const res = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        phoneVerified: null,
        emailVerified: null,
        trustState: user.trustState,
      },
      requiresPhoneVerification: !user.phoneVerified,
    });

    const cookie = setSessionCookie(token);
    res.cookies.set(cookie.name, cookie.value, cookie);

    // Persist cryptographically signed device cookie (HttpOnly) and client companion cookie
    DeviceService.setDeviceCookies(res, deviceContext.signedToken, installationId);

    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to create account" }, { status: err.statusCode || 500 });
  }
}
