import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";
import { RateLimitService } from "@/lib/services/rateLimitService";
import { IdentityService } from "@/lib/services/identityService";
import { RiskService } from "@/lib/services/riskService";
import { SessionSecurityService } from "@/lib/services/sessionSecurityService";
import { ReferralService } from "@/lib/services/referralService";

export async function POST(req: NextRequest) {
  try {
    const clientIp = RateLimitService.getClientIp(req);
    const userAgent = req.headers.get("user-agent") || "";

    // 1. Rate Limiting: Max 5 signups per 15 minutes per IP
    await RateLimitService.assertRateLimit(
      `signup:ip:${clientIp}`,
      5,
      900,
      "Too many account creation attempts from this network. Please try again later."
    );

    const body = await req.json().catch(() => ({}));
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const password = typeof body.password === "string" ? body.password : "";
    const rawPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const referralCode = typeof body.ref === "string" ? body.ref.trim() : "";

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

    // 2. Disposable Email Detection
    if (IdentityService.isDisposableEmail(email)) {
      await RiskService.logAbuseEvent({
        eventType: "DISPOSABLE_EMAIL_SIGNUP_BLOCKED",
        severity: "MEDIUM",
        ipAddress: clientIp,
        userAgent,
        metadata: { email },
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
      const newUser = await tx.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: "CANDIDATE",
          phone: normalizedPhone,
          trustState: "IDENTITY_UNVERIFIED",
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

    // Handle Referral attribution if referral code provided
    if (referralCode) {
      await ReferralService.attributeReferral({
        referrerUserId: referralCode,
        referredUserId: user.id,
        ipAddress: clientIp,
      }).catch(() => {});
    }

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
    });

    // Audit Event
    await db.auditEvent.create({
      data: {
        userId: user.id,
        action: "ACCOUNT_CREATED",
        ipAddress: clientIp,
        userAgent,
        details: JSON.stringify({ email: user.email, phone: normalizedPhone }),
      },
    }).catch(() => {});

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
    return res;
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to create account" }, { status: err.statusCode || 500 });
  }
}
