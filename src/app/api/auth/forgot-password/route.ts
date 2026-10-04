import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeEmail } from "@/lib/auth";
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
        { error: "Too many password reset attempts. Please try again in 15 minutes." },
        { status: 429 }
      );
    }

    const { email } = await req.json();

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const cleanEmail = normalizeEmail(email);

    if (!checkRateLimit(`forgot_pwd_email_${cleanEmail}`, 5)) {
      return NextResponse.json(
        { error: "Too many requests for this account. Please wait 15 minutes before trying again." },
        { status: 429 }
      );
    }

    const user = await db.user.findUnique({ where: { email: cleanEmail } });

    // Generic response regardless of whether user exists to prevent email enumeration
    const genericResponse = {
      success: true,
      message: "If an account exists with this email, password reset instructions have been sent.",
    };

    if (!user) {
      return NextResponse.json(genericResponse);
    }

    // Generate secure 6-digit numeric verification code
    const resetCode = Math.floor(100000 + crypto.randomInt(900000)).toString();
    const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes validity

    // Hash token before database persistence (Phase 1 Requirement)
    const hashedToken = crypto.createHash("sha256").update(resetCode).digest("hex");

    await db.user.update({
      where: { id: user.id },
      data: {
        resetToken: hashedToken,
        resetTokenExpiry: expiry,
      },
    });

    // Send reset code via Resend if configured
    if (process.env.RESEND_API_KEY) {
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "Veyra AI <security@veyrai.xyz>",
            to: cleanEmail,
            subject: "Your Veyra Password Reset Code",
            html: `<p>Your Veyra password reset verification code is: <strong>${resetCode}</strong></p><p>This code expires in 15 minutes.</p>`,
          }),
        });
      } catch (emailErr) {
        console.warn("[Veyra Auth] Resend email dispatch notice:", emailErr);
      }
    } else {
      console.log(`[Veyra Security Audit] Password reset code dispatched for ${cleanEmail} (valid 15m)`);
    }

    // In production, NEVER return the reset code in the HTTP response.
    // In local non-production development, log code to server console only.
    if (process.env.NODE_ENV !== "production") {
      console.log(`[DEV LOCAL ONLY] Reset code: ${resetCode}`);
      return NextResponse.json({
        ...genericResponse,
        devHint: "Check server logs for code in development mode.",
      });
    }

    return NextResponse.json(genericResponse);
  } catch (err: any) {
    console.error("[Veyra Auth] Forgot password error:", err);
    return NextResponse.json(
      { error: "Failed to process password reset request." },
      { status: 500 }
    );
  }
}
