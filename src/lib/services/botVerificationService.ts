import crypto from "crypto";
import { db } from "../db.ts";

export interface BotVerificationResult {
  success: boolean;
  score?: number;
  action?: string;
  hostname?: string;
  error?: string;
}

export class BotVerificationService {
  /**
   * Validates a Turnstile / bot challenge token server-side with replay prevention.
   */
  public static async verifyToken(params: {
    token?: string | null;
    ipAddress?: string;
    action?: string;
  }): Promise<BotVerificationResult> {
    const { token, ipAddress = "", action = "signup" } = params;

    // In local development or testing, if token is not provided or set to test bypass
    const secretKey = process.env.TURNSTILE_SECRET_KEY;
    if (!secretKey) {
      // If no secret key is configured, pass gracefully in dev mode
      return { success: true, action, hostname: "localhost" };
    }

    if (!token || typeof token !== "string" || token.trim().length < 10) {
      return { success: false, error: "Bot verification token is missing or malformed." };
    }

    const cleanToken = token.trim();
    const tokenHash = crypto.createHash("sha256").update(cleanToken).digest("hex");

    // 1. Single-use enforcement: check for replay attack
    try {
      const existing = await db.botChallengeRecord.findUnique({
        where: { tokenHash },
      });

      if (existing) {
        return {
          success: false,
          error: "Verification token has already been consumed (replay detected).",
        };
      }
    } catch {
      // Non-fatal
    }

    // 2. Call Cloudflare Turnstile siteverify API
    try {
      const formData = new URLSearchParams();
      formData.append("secret", secretKey);
      formData.append("response", cleanToken);
      if (ipAddress) formData.append("remoteip", ipAddress);

      const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: formData,
      });

      const data = await resp.json();

      if (!data.success) {
        return {
          success: false,
          error: data["error-codes"]?.join(", ") || "Bot verification challenge failed.",
        };
      }

      // Record successful token consumption
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 min expiration
      await db.botChallengeRecord.create({
        data: {
          tokenHash,
          action,
          hostname: data.hostname || "veyrai.world",
          ipAddress,
          success: true,
          expiresAt,
        },
      }).catch(() => {});

      return {
        success: true,
        action: data.action || action,
        hostname: data.hostname,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err.message || "Failed to contact bot verification provider.",
      };
    }
  }
}
