import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, clearSessionCookie, normalizeEmail } from "@/lib/auth";
import crypto from "crypto";

// Track failed verification attempts per email to prevent brute-force (max 5 failed attempts)
const failedAttemptsMap = new Map<string, { count: number; lockedUntil: number }>();

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const { email, code, newPassword } = body;

    if (!email || !code || !newPassword) {
      return NextResponse.json(
        { error: "Email, verification code, and new password are required." },
        { status: 400 }
      );
    }

    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters long." },
        { status: 400 }
      );
    }

    const cleanEmail = normalizeEmail(email);
    const cleanCode = code.toString().trim();

    if (!/^\d{6}$/.test(cleanCode)) {
      return NextResponse.json(
        { error: "Verification code must be exactly 6 numeric digits." },
        { status: 400 }
      );
    }

    // Check brute-force lockout with durable RateLimitService
    const { RateLimitService } = await import("@/lib/services/rateLimitService");
    try {
      await RateLimitService.assertRateLimit(
        `reset_pwd_fail:${cleanEmail}`,
        5,
        900,
        "Too many incorrect verification attempts. Account locked for 15 minutes."
      );
    } catch (rateErr: any) {
      return NextResponse.json({ error: rateErr.message }, { status: 429 });
    }

    const user = await db.user.findUnique({ where: { email: cleanEmail } });

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or verification code." },
        { status: 400 }
      );
    }

    if (!user.resetToken || !user.resetTokenExpiry) {
      return NextResponse.json(
        { error: "No active password reset request found. Please request a new code." },
        { status: 400 }
      );
    }

    if (user.resetTokenExpiry < new Date()) {
      // Clear expired token
      await db.user.update({
        where: { id: user.id },
        data: { resetToken: null, resetTokenExpiry: null },
      });
      return NextResponse.json(
        { error: "Verification code has expired. Please request a new code." },
        { status: 400 }
      );
    }

    // Hash submitted code with SHA-256 to compare with stored hashed token
    const submittedHash = crypto.createHash("sha256").update(cleanCode).digest("hex");

    // Timing-safe comparison to prevent timing attacks
    const storedBuffer = Buffer.from(user.resetToken, "hex");
    const submittedBuffer = Buffer.from(submittedHash, "hex");

    const isMatch =
      storedBuffer.length === submittedBuffer.length &&
      crypto.timingSafeEqual(storedBuffer, submittedBuffer);

    if (!isMatch) {
      const failedInfo = failedAttemptsMap.get(cleanEmail);
      const currentFailures = (failedInfo?.count || 0) + 1;
      if (currentFailures >= 5) {
        failedAttemptsMap.set(cleanEmail, { count: currentFailures, lockedUntil: Date.now() + 15 * 60 * 1000 });
        // Invalidate token immediately upon brute-force lockout
        await db.user.update({
          where: { id: user.id },
          data: { resetToken: null, resetTokenExpiry: null },
        });
        return NextResponse.json(
          { error: "Maximum verification attempts exceeded. This code has been revoked. Please request a new code in 15 minutes." },
          { status: 429 }
        );
      } else {
        failedAttemptsMap.set(cleanEmail, { count: currentFailures, lockedUntil: 0 });
      }

      return NextResponse.json(
        { error: `Invalid verification code. (${5 - currentFailures} attempts remaining)` },
        { status: 400 }
      );
    }

    // Clear failed attempts on success
    failedAttemptsMap.delete(cleanEmail);

    // Hash the new password with bcrypt (12 rounds)
    const passwordHash = await hashPassword(newPassword);

    // Update user record and clear reset token (one-time use guarantee)
    await db.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        resetToken: null,
        resetTokenExpiry: null,
      },
    });

    const res = NextResponse.json({
      success: true,
      message: "Password updated successfully. You can now sign in with your new password.",
    });

    // Invalidate any stale active session cookie
    const cookie = clearSessionCookie();
    res.cookies.set(cookie.name, cookie.value, cookie);
    return res;
  } catch (err: any) {
    console.error("[Veyrai Auth] Reset password error:", err);
    return NextResponse.json(
      { error: "Failed to reset password." },
      { status: 500 }
    );
  }
}
