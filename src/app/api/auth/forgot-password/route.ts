import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeEmail, maskEmail } from "@/lib/auth";
import { EmailService } from "@/lib/services/emailService";
import crypto from "crypto";

// Serverless in-memory sliding window rate limiter for auth endpoints
const rateLimitMap = new Map<string, { count: number; expiresAt: number }>();

function checkRateLimit(key: string, maxAttempts = 5, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(key);

  if (!entry || entry.expiresAt < now) {
    rateLimitMap.set(key, { count: 1, expiresAt: now + windowMs });
    return true;
  }

  if (entry.count >= maxAttempts) {
    return false;
  }

  entry.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "ip_anonymous";
    if (!checkRateLimit(`forgot_pwd_ip_${ip}`, 10)) {
      return NextResponse.json(
        { error: "Too many password reset requests from this network. Please try again in 15 minutes." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email : "";

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const cleanEmail = normalizeEmail(email);
    const masked = maskEmail(cleanEmail);

    if (!checkRateLimit(`forgot_pwd_email_${cleanEmail}`, 5)) {
      return NextResponse.json(
        { error: "Too many reset attempts for this email. Please wait 15 minutes before trying again." },
        { status: 429 }
      );
    }

    const user = await db.user.findUnique({ where: { email: cleanEmail } });

    // Anti-enumeration generic response
    const genericSuccess = {
      success: true,
      message: "If an account exists with this email, a 6-digit verification code has been sent.",
      maskedEmail: masked,
    };

    if (!user) {
      return NextResponse.json(genericSuccess);
    }

    // Generate cryptographically secure 6-digit verification code
    const resetCode = crypto.randomInt(100000, 1000000).toString();
    const expiry = new Date(Date.now() + 10 * 60 * 1000); // Strict 10-minute validity

    // Store ONLY SHA-256 hash of the code in the database
    const hashedToken = crypto.createHash("sha256").update(resetCode).digest("hex");

    await db.user.update({
      where: { id: user.id },
      data: {
        resetToken: hashedToken,
        resetTokenExpiry: expiry,
      },
    });

    // Deliver email via EmailService
    const emailResult = await EmailService.sendPasswordResetEmail({
      to: cleanEmail,
      code: resetCode,
    });

    // Phase 19: If email delivery definitely fails, do NOT leave active reset state or pretend it succeeded
    if (!emailResult.success) {
      // Invalidate the unreached token immediately
      await db.user.update({
        where: { id: user.id },
        data: { resetToken: null, resetTokenExpiry: null },
      });

      return NextResponse.json(
        {
          error: "Unable to send verification code email at this time. Please check mail service configuration or try again shortly.",
          code: "EMAIL_DELIVERY_FAILED",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Verification code sent to ${masked}`,
      maskedEmail: masked,
    });
  } catch (err: any) {
    console.error("[Veyra Auth] Forgot password exception:", err);
    return NextResponse.json(
      { error: "Failed to process password reset request." },
      { status: 500 }
    );
  }
}
