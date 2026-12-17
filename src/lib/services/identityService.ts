import crypto from "crypto";
import { db } from "../db.ts";
import { EnvConfig } from "../config/env.ts";
import { RateLimitService } from "./rateLimitService.ts";
import { RiskService } from "./riskService.ts";
import { EntitlementService } from "./entitlementService.ts";
import { recordLiveAnalyticsEventPrisma } from "../analytics/liveAnalyticsLedger.ts";

const DISPOSABLE_EMAIL_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "tempmail.com",
  "10minutemail.com",
  "sharklasers.com",
  "yopmail.com",
  "dispostable.com",
  "getairmail.com",
  "throwawaymail.com",
  "trashmail.com",
  "mytemp.email",
  "fakeinbox.com",
  "fakemailgenerator.com",
  "emailondeck.com",
  "temp-mail.org",
  "tempail.com",
  "mohmal.com",
  "burnermail.io",
]);

export class IdentityService {
  /**
   * Normalize phone number to canonical E.164 format.
   * e.g., "9876543210" with default +91 -> "+919876543210"
   * e.g., "+1 (555) 234-5678" -> "+15552345678"
   */
  public static normalizePhoneNumber(rawPhone: string, defaultCountryCode = "+91"): string {
    if (!rawPhone || typeof rawPhone !== "string") {
      throw new Error("Invalid phone number: Number cannot be empty");
    }

    const trimmed = rawPhone.trim();
    // Keep only '+' and digits
    let cleaned = trimmed.replace(/[^\d+]/g, "");

    if (cleaned.startsWith("+")) {
      // Already has country code
      const digitsOnly = cleaned.slice(1);
      if (digitsOnly.length < 9 || digitsOnly.length > 15) {
        throw new Error("Invalid phone number format: Length must be between 10 and 15 digits including country code.");
      }
      return cleaned;
    }

    // If starts with 0 (e.g. standard local format 09876543210), strip 0
    if (cleaned.startsWith("0") && cleaned.length === 11) {
      cleaned = cleaned.slice(1);
    }

    if (cleaned.length === 10) {
      // 10-digit number -> append default country code
      return `${defaultCountryCode}${cleaned}`;
    }

    if (cleaned.length > 10 && cleaned.length <= 15) {
      return `+${cleaned}`;
    }

    throw new Error("Invalid phone number format: Please provide a valid 10-digit or E.164 phone number.");
  }

  /**
   * Check if an email domain belongs to a known disposable or temporary email provider
   */
  public static isDisposableEmail(email: string): boolean {
    if (!email || !email.includes("@")) return false;
    const domain = email.trim().toLowerCase().split("@")[1];
    return DISPOSABLE_EMAIL_DOMAINS.has(domain);
  }

  /**
   * Cryptographically secure 6-digit OTP generator
   */
  public static generateSecureOtp(): string {
    return crypto.randomInt(100000, 1000000).toString();
  }

  /**
   * Generate SHA-256 HMAC hash of token/OTP with server secret
   */
  public static hashToken(token: string): string {
    const secret = EnvConfig.getAuthSecret();
    return crypto.createHmac("sha256", secret).update(token.trim()).digest("hex");
  }

  /**
   * Timing-safe verification of token hash
   */
  public static verifyTokenHash(token: string, expectedHash: string): boolean {
    try {
      const computedHash = this.hashToken(token);
      return crypto.timingSafeEqual(
        Buffer.from(computedHash, "hex"),
        Buffer.from(expectedHash, "hex")
      );
    } catch {
      return false;
    }
  }

  /**
   * Send/Request a Phone OTP
   */
  public static async requestPhoneOtp(params: {
    userId?: string;
    phoneNumber: string;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<{ success: boolean; message: string; cooldownSeconds: number }> {
    const normalizedPhone = this.normalizePhoneNumber(params.phoneNumber);
    const ip = params.ipAddress || "127.0.0.1";

    // 1. Rate Limiting: Max 3 OTP requests per 5 minutes per phone
    await RateLimitService.assertRateLimit(
      `otp_req:phone:${normalizedPhone}`,
      3,
      300,
      "Too many OTP requests for this phone number. Please wait a few minutes."
    );

    // Rate Limiting: Max 10 OTP requests per 15 minutes per IP
    await RateLimitService.assertRateLimit(
      `otp_req:ip:${ip}`,
      10,
      900,
      "Too many verification requests from this network. Please try again later."
    );

    // 2. Cooldown check: 60-second cooldown between requests for same phone
    const recentAttempt = await db.verificationAttempt.findFirst({
      where: {
        target: normalizedPhone,
        type: "PHONE_OTP",
        createdAt: { gte: new Date(Date.now() - 60000) },
      },
      orderBy: { createdAt: "desc" },
    });

    if (recentAttempt) {
      const waitSeconds = Math.max(1, 60 - Math.floor((Date.now() - recentAttempt.createdAt.getTime()) / 1000));
      throw new Error(`Please wait ${waitSeconds} seconds before requesting another OTP.`);
    }

    // 3. Generate secure OTP and store hash
    const plainOtp = this.generateSecureOtp();
    const codeHash = this.hashToken(plainOtp);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes expiry

    // Delete or expire older unverified attempts
    await db.verificationAttempt.deleteMany({
      where: {
        target: normalizedPhone,
        type: "PHONE_OTP",
        verifiedAt: null,
      },
    });

    await db.verificationAttempt.create({
      data: {
        userId: params.userId || null,
        target: normalizedPhone,
        type: "PHONE_OTP",
        codeHash,
        expiresAt,
        maxAttempts: 5,
        ipAddress: ip,
        userAgent: params.userAgent || "",
      },
    });

    // In local development/test, log to server console for testing convenience
    if (process.env.NODE_ENV !== "production") {
      console.log(`[IdentityService DEBUG] Phone OTP for ${normalizedPhone}: ${plainOtp}`);
    }

    // In production, integrate with SMS gateway (e.g. Twilio, AWS SNS, Msg91).

    return {
      success: true,
      message: "Verification code sent successfully.",
      cooldownSeconds: 60,
    };
  }

  /**
   * Verify Phone OTP and handle single-phone free entitlement eligibility
   */
  public static async verifyPhoneOtp(params: {
    userId: string;
    phoneNumber: string;
    otp: string;
    ipAddress?: string;
    userAgent?: string;
    installationId?: string;
  }): Promise<{
    success: boolean;
    duplicatePhone: boolean;
    freeGranted: boolean;
    message: string;
  }> {
    const normalizedPhone = this.normalizePhoneNumber(params.phoneNumber);
    const cleanOtp = (params.otp || "").trim();

    if (!cleanOtp || cleanOtp.length !== 6) {
      throw new Error("Invalid verification code. Please enter the 6-digit code.");
    }

    // Rate Limiting on verification attempts: Max 5 attempts per 5 minutes
    await RateLimitService.assertRateLimit(
      `otp_verify:${normalizedPhone}`,
      5,
      300,
      "Too many verification attempts. Please request a new code."
    );

    // Look up active attempt
    const attempt = await db.verificationAttempt.findFirst({
      where: {
        target: normalizedPhone,
        type: "PHONE_OTP",
        verifiedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!attempt) {
      throw new Error("No active verification code found or code has expired. Please request a new code.");
    }

    if (new Date() > attempt.expiresAt) {
      throw new Error("Verification code has expired. Please request a new code.");
    }

    if (attempt.attemptsCount >= attempt.maxAttempts) {
      throw new Error("Maximum attempts exceeded for this code. Please request a new code.");
    }

    // Verify hash
    const isValid = this.verifyTokenHash(cleanOtp, attempt.codeHash);
    if (!isValid) {
      await db.verificationAttempt.update({
        where: { id: attempt.id },
        data: { attemptsCount: attempt.attemptsCount + 1 },
      });

      await RiskService.logAbuseEvent({
        userId: params.userId,
        identityId: normalizedPhone,
        eventType: "FAILED_OTP_VERIFICATION",
        severity: "LOW",
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        metadata: { attemptsCount: attempt.attemptsCount + 1 },
      });

      throw new Error("Incorrect verification code. Please check and try again.");
    }

    // Code is valid! Mark as verified
    await db.verificationAttempt.update({
      where: { id: attempt.id },
      data: { verifiedAt: new Date() },
    });

    // Resolve Identity Cluster before atomic transaction
    const { IdentityClusterService } = await import("./identityClusterService.ts");
    await IdentityClusterService.resolveCluster({
      userId: params.userId,
      phoneNumber: normalizedPhone,
      installationId: params.installationId,
    });

    // ─────────────────────────────────────────────────────────────────────────────
    // CRITICAL ANTI-ABUSE ENGINE: SINGLE-PHONE & CLUSTER-AWARE ENTITLEMENT RULE
    // ─────────────────────────────────────────────────────────────────────────────
    const txResult = await db.$transaction(async (tx) => {
      // 1. Check if this phone number is already registered in VerifiedPhone
      const existingVerifiedPhone = await tx.verifiedPhone.findUnique({
        where: { phoneNumber: normalizedPhone },
      });

      if (!existingVerifiedPhone) {
        // CASE A: NEW PRIMARY PHONE IDENTITY
        await tx.verifiedPhone.create({
          data: {
            phoneNumber: normalizedPhone,
            primaryUserId: params.userId,
            hasClaimedFreeEntitlement: true,
          },
        });

        // Update user record
        await tx.user.update({
          where: { id: params.userId },
          data: {
            phone: normalizedPhone,
            phoneVerified: new Date(),
            trustState: "PHONE_VERIFIED",
          },
        });

        // Grant initial free interview credits if eligible according to phone and cluster policies
        try {
          const { IdentityClusterService } = await import("./identityClusterService.ts");
          await IdentityClusterService.resolveCluster({
            userId: params.userId,
            phoneNumber: normalizedPhone,
            installationId: params.installationId,
          });
        } catch {}
        await EntitlementService.ensureInitialEntitlements(params.userId, tx, params.installationId);

        // Check whether free entitlements were actually granted
        const freeCount = await tx.interviewEntitlement.count({
          where: { userId: params.userId, source: "FREE" },
        });
        const freeGranted = freeCount > 0;

        await tx.auditEvent.create({
          data: {
            userId: params.userId,
            action: "PHONE_VERIFIED_PRIMARY",
            details: JSON.stringify({ phone: normalizedPhone, freeGranted, installationId: params.installationId }),
            ipAddress: params.ipAddress || "",
            userAgent: params.userAgent || "",
          },
        });

        return {
          success: true,
          duplicatePhone: false,
          freeGranted,
          message: freeGranted
            ? "Phone verified successfully. Your free interview session is activated!"
            : "Phone verified successfully. Your account is ready for use.",
        };
      }

      // CASE B: Re-verification by the SAME primary user
      if (existingVerifiedPhone.primaryUserId === params.userId) {
        await tx.user.update({
          where: { id: params.userId },
          data: {
            phone: normalizedPhone,
            phoneVerified: new Date(),
          },
        });

        return {
          success: true,
          duplicatePhone: false,
          freeGranted: false,
          message: "Phone re-verified successfully for your account.",
        };
      }

      // CASE C: DUPLICATE IDENTITY DETECTED (Different account using same phone)
      // DO NOT GRANT A SECOND FREE ENTITLEMENT!
      await tx.user.update({
        where: { id: params.userId },
        data: {
          phone: normalizedPhone,
          phoneVerified: new Date(),
          trustState: "RESTRICTED",
        },
      });

      // Log high-severity abuse event
      await tx.abuseEvent.create({
        data: {
          userId: params.userId,
          identityId: normalizedPhone,
          eventType: "DUPLICATE_PHONE_REGISTRATION",
          severity: "HIGH",
          ipAddress: params.ipAddress || "",
          userAgent: params.userAgent || "",
          metadata: JSON.stringify({
            reusedPhone: normalizedPhone,
            originalPrimaryUserId: existingVerifiedPhone.primaryUserId,
          }),
          actionTaken: "NO_FREE_ENTITLEMENT_GRANTED",
        },
      });

      return {
        success: true,
        duplicatePhone: true,
        freeGranted: false,
        message:
          "This phone number has already been associated with a Veyrai account. Sign in to your existing account or contact support if you believe this is an error.",
      };
    }, { maxWait: 10000, timeout: 30000 });

    if (txResult?.success && !txResult.duplicatePhone) {
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "ACCOUNT_VERIFICATION",
        entityId: params.userId,
        userId: params.userId,
        metadata: { channel: "phone" },
      }).catch(() => {});
    }

    return txResult;
  }

  /**
   * Request Email Verification Token
   */
  public static async requestEmailVerification(params: {
    userId: string;
    email: string;
    ipAddress?: string;
  }): Promise<{ success: boolean; message: string }> {
    const cleanEmail = params.email.trim().toLowerCase();

    // Generate random 32-byte hex token
    const rawToken = crypto.randomBytes(32).toString("hex");
    const codeHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    await db.verificationAttempt.deleteMany({
      where: {
        userId: params.userId,
        type: "EMAIL_VERIFY",
        verifiedAt: null,
      },
    });

    await db.verificationAttempt.create({
      data: {
        userId: params.userId,
        target: cleanEmail,
        type: "EMAIL_VERIFY",
        codeHash,
        expiresAt,
        maxAttempts: 10,
        ipAddress: params.ipAddress || "",
      },
    });

    if (process.env.NODE_ENV !== "production") {
      console.log(`[IdentityService DEBUG] Email verify token for ${cleanEmail}: ${rawToken}`);
    }

    return {
      success: true,
      message: "Verification email sent. Please check your inbox.",
    };
  }

  /**
   * Verify Email Token
   */
  public static async verifyEmailToken(token: string): Promise<boolean> {
    const cleanToken = (token || "").trim();
    if (!cleanToken) return false;

    const attempts = await db.verificationAttempt.findMany({
      where: {
        type: "EMAIL_VERIFY",
        verifiedAt: null,
        expiresAt: { gte: new Date() },
      },
    });

    const matching = attempts.find((a) => this.verifyTokenHash(cleanToken, a.codeHash));
    if (!matching || !matching.userId) return false;

    await db.$transaction(async (tx) => {
      await tx.verificationAttempt.update({
        where: { id: matching.id },
        data: { verifiedAt: new Date() },
      });

      const user = await tx.user.findUnique({
        where: { id: matching.userId! },
      });

      if (user) {
        const trustState = user.phoneVerified ? "FULLY_VERIFIED" : "EMAIL_VERIFIED";
        await tx.user.update({
          where: { id: user.id },
          data: {
            emailVerified: new Date(),
            trustState: user.trustState === "RESTRICTED" ? "RESTRICTED" : trustState,
          },
        });
      }
    });

    await recordLiveAnalyticsEventPrisma(db as any, {
      eventType: "ACCOUNT_VERIFICATION",
      entityId: matching.userId,
      userId: matching.userId,
      metadata: { channel: "email" },
    }).catch(() => {});

    return true;
  }
}
