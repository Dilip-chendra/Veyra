import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, createSessionToken, setSessionCookie, normalizeEmail } from "@/lib/auth";
import crypto from "crypto";

// Track failed verification attempts per email to prevent brute-force (max 5 failed attempts)
const failedAttemptsMap = new Map<string, { count: number; lockedUntil: number }>();

export async function POST(req: NextRequest) {
  try {
    const { email, code, newPassword } = await req.json();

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

    // Check brute-force lockout
    const failedInfo = failedAttemptsMap.get(cleanEmail);
    if (failedInfo && failedInfo.lockedUntil > Date.now()) {
      return NextResponse.json(
        { error: "Too many incorrect verification attempts. Account locked for 15 minutes." },
        { status: 429 }
      );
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
      const currentFailures = (failedInfo?.count || 0) + 1;
      if (currentFailures >= 5) {
        failedAttemptsMap.set(cleanEmail, { count: currentFailures, lockedUntil: Date.now() + 15 * 60 * 1000 });
        // Invalidate token immediately upon brute-force lockout
        await db.user.update({
          where: { id: user.id },
          data: { resetToken: null, resetTokenExpiry: null },
        });
        return NextResponse.json(
          { error: "Maximum attempts exceeded. This reset code has been revoked. Please request a new code in 15 minutes." },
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

    // Hash the new password with bcrypt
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

    // Create session token for instant login after successful reset
    const sessionToken = await createSessionToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role as any,
    });

    const res = NextResponse.json({
      success: true,
      message: "Password reset successful. You are now logged in.",
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    });

    const cookie = setSessionCookie(sessionToken);
    res.cookies.set(cookie.name, cookie.value, cookie);
    return res;
  } catch (err: any) {
    console.error("[Veyra Auth] Reset password error:", err);
    return NextResponse.json(
      { error: "Failed to reset password." },
      { status: 500 }
    );
  }
}
