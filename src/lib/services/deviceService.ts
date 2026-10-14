import crypto from "crypto";
import { db } from "../db.ts";
import { EnvConfig } from "../config/env.ts";

export interface DeviceInfo {
  installationId: string;
  clientPlatform: string;
  browser: string;
  userAgentHash: string;
  ipAddress: string;
}

export interface DeviceContext {
  installationId: string;
  signedToken: string;
  isNewDevice: boolean;
  wasTampered: boolean;
  clientIp: string;
  ipHash: string;
  userAgent: string;
  userAgentHash: string;
  clientPlatform: string;
  browser: string;
  acceptLanguage: string;
  fallbackFingerprint: string;
}

export class DeviceService {
  private static readonly inMemoryConsumedDevices = new Set<string>();
  public static readonly DEVICE_COOKIE_NAME = "veyra_device_id";
  public static readonly LEGACY_COOKIE_NAME = "veyra_inst_id";
  public static readonly COOKIE_NAME = "veyra_device_id"; // default reference
  public static readonly HEADER_NAME = "x-veyra-device-id";
  public static readonly LEGACY_HEADER_NAME = "x-veyra-installation-id";

  /**
   * Generates a new privacy-conscious cryptographically random installationId.
   */
  public static generateInstallationId(): string {
    return `inst_${crypto.randomBytes(18).toString("hex")}`;
  }

  /**
   * Retrieves signing secret for HMAC verification.
   */
  public static getSigningSecret(): string {
    try {
      return EnvConfig.getAuthSecret();
    } catch {
      return process.env.AUTH_SECRET || "fallback_veyra_device_security_key_32_characters_minimum";
    }
  }

  /**
   * Cryptographically signs the raw installationId using HMAC-SHA256.
   * Format: <rawId>.<hmacSignature>
   */
  public static signInstallationId(rawId: string): string {
    const secret = this.getSigningSecret();
    const hmac = crypto.createHmac("sha256", secret).update(rawId).digest("hex").slice(0, 32);
    return `${rawId}.${hmac}`;
  }

  /**
   * Verifies the HMAC signature on a device token.
   * If tampered, returns wasTampered: true.
   */
  public static verifyInstallationId(token: string): { isValid: boolean; rawId: string; wasTampered: boolean } {
    if (!token || typeof token !== "string") {
      return { isValid: false, rawId: "", wasTampered: false };
    }

    const trimmed = token.trim();
    const dotIndex = trimmed.indexOf(".");
    if (dotIndex > 0) {
      const rawId = trimmed.slice(0, dotIndex);
      const signature = trimmed.slice(dotIndex + 1);
      if (rawId.startsWith("inst_") && rawId.length >= 16) {
        const expected = this.signInstallationId(rawId);
        const expectedSig = expected.slice(expected.indexOf(".") + 1);
        try {
          if (
            signature.length === expectedSig.length &&
            crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))
          ) {
            return { isValid: true, rawId, wasTampered: false };
          } else {
            return { isValid: false, rawId: "", wasTampered: true };
          }
        } catch {
          return { isValid: false, rawId: "", wasTampered: true };
        }
      }
    }

    // Support legacy unsigned tokens during transition if valid format
    if (trimmed.startsWith("inst_") && trimmed.length >= 16 && !trimmed.includes(".")) {
      return { isValid: true, rawId: trimmed, wasTampered: false };
    }

    return { isValid: false, rawId: "", wasTampered: false };
  }

  /**
   * Extracts complete device context, verifying cryptographic signatures and generating fallbacks.
   */
  public static extractDeviceContext(req: Request): DeviceContext {
    const userAgent = req.headers.get("user-agent") || "";
    const acceptLanguage = req.headers.get("accept-language") || "";
    const forwardedFor = req.headers.get("x-forwarded-for");
    const clientIp = (forwardedFor ? forwardedFor.split(",")[0].trim() : "") || "127.0.0.1";

    const { clientPlatform, browser, userAgentHash } = this.parseUserAgent(userAgent);
    const ipHash = crypto.createHash("sha256").update(clientIp + "_veyra_salt").digest("hex").slice(0, 16);
    const rawFp = `${userAgent.trim()}|${acceptLanguage.trim()}|${clientPlatform}`;
    const fallbackFingerprint = crypto.createHash("sha256").update(rawFp).digest("hex").slice(0, 32);

    // 1. Check custom signed header
    let rawCandidate = req.headers.get(this.HEADER_NAME) || req.headers.get(this.LEGACY_HEADER_NAME);
    let verifyRes = rawCandidate ? this.verifyInstallationId(rawCandidate) : null;

    // 2. Check primary signed cookie
    if (!verifyRes || !verifyRes.isValid) {
      const cookieHeader = req.headers.get("cookie") || "";
      const deviceMatch = cookieHeader.match(new RegExp(`(?:^|;\\s*)${this.DEVICE_COOKIE_NAME}=([^;]+)`));
      if (deviceMatch && deviceMatch[1]) {
        verifyRes = this.verifyInstallationId(decodeURIComponent(deviceMatch[1]));
      }
    }

    // 3. Check legacy cookie if still not found
    if (!verifyRes || (!verifyRes.isValid && !verifyRes.wasTampered)) {
      const cookieHeader = req.headers.get("cookie") || "";
      const legacyMatch = cookieHeader.match(new RegExp(`(?:^|;\\s*)${this.LEGACY_COOKIE_NAME}=([^;]+)`));
      if (legacyMatch && legacyMatch[1]) {
        verifyRes = this.verifyInstallationId(decodeURIComponent(legacyMatch[1]));
      }
    }

    let installationId: string;
    let isNewDevice = false;
    let wasTampered = false;

    if (verifyRes && verifyRes.isValid && verifyRes.rawId) {
      installationId = verifyRes.rawId;
    } else {
      if (verifyRes?.wasTampered) {
        wasTampered = true;
      }
      installationId = this.generateInstallationId();
      isNewDevice = true;
    }

    const signedToken = this.signInstallationId(installationId);

    return {
      installationId,
      signedToken,
      isNewDevice,
      wasTampered,
      clientIp,
      ipHash,
      userAgent,
      userAgentHash,
      clientPlatform,
      browser,
      acceptLanguage,
      fallbackFingerprint,
    };
  }

  /**
   * Convenience extractor returning verified or freshly generated raw installationId.
   */
  public static extractInstallationId(req: Request): string {
    return this.extractDeviceContext(req).installationId;
  }

  /**
   * Sets signed HttpOnly device cookie (veyra_device_id) and companion client-readable cookie.
   */
  public static setDeviceCookies(res: any, signedToken: string, rawId: string): void {
    const isProd = process.env.NODE_ENV === "production";
    const maxAge = 365 * 24 * 60 * 60; // 1 year

    if (res && res.cookies && typeof res.cookies.set === "function") {
      res.cookies.set({
        name: this.DEVICE_COOKIE_NAME,
        value: signedToken,
        maxAge,
        path: "/",
        sameSite: "lax",
        secure: isProd,
        httpOnly: true,
      });

      res.cookies.set({
        name: this.LEGACY_COOKIE_NAME,
        value: rawId,
        maxAge,
        path: "/",
        sameSite: "lax",
        secure: isProd,
        httpOnly: false,
      });
    } else if (res && res.headers && typeof res.headers.append === "function") {
      const secureFlag = isProd ? "; Secure" : "";
      const cookie1 = `${this.DEVICE_COOKIE_NAME}=${encodeURIComponent(signedToken)}; Path=/; Max-Age=${maxAge}; SameSite=Lax; HttpOnly${secureFlag}`;
      const cookie2 = `${this.LEGACY_COOKIE_NAME}=${encodeURIComponent(rawId)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secureFlag}`;
      res.headers.append("Set-Cookie", cookie1);
      res.headers.append("Set-Cookie", cookie2);
    }
  }

  /**
   * Analyzes User-Agent to extract client platform and browser family.
   */
  public static parseUserAgent(userAgent: string): { clientPlatform: string; browser: string; userAgentHash: string } {
    const ua = userAgent || "";
    const userAgentHash = crypto.createHash("sha256").update(ua).digest("hex").slice(0, 16);

    let clientPlatform = "WEB";
    if (/Mobile|Android|iPhone|iPad/i.test(ua)) {
      clientPlatform = "MOBILE_WEB";
    }

    let browser = "UNKNOWN";
    if (/Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = "CHROME";
    else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = "SAFARI";
    else if (/Firefox/i.test(ua)) browser = "FIREFOX";
    else if (/Edg/i.test(ua)) browser = "EDGE";

    return { clientPlatform, browser, userAgentHash };
  }

  /**
   * Registers or updates device instance in the database.
   */
  public static async registerDevice(installationId: string, userAgent: string, ip: string, metadata?: Record<string, any>) {
    const { clientPlatform, browser, userAgentHash } = this.parseUserAgent(userAgent);

    try {
      const device = await db.deviceInstance.upsert({
        where: { installationId },
        create: {
          installationId,
          clientPlatform,
          browser,
          userAgentHash,
          firstSeenAt: new Date(),
          lastSeenAt: new Date(),
          accountCount: 1,
          metadata: metadata ? JSON.stringify(metadata) : "{}",
        },
        update: {
          lastSeenAt: new Date(),
          userAgentHash,
          ...(metadata ? { metadata: JSON.stringify(metadata) } : {}),
        },
      });

      return device;
    } catch {
      // In case of transient DB error, return in-memory representation
      return {
        id: `temp_${installationId}`,
        installationId,
        clientPlatform,
        browser,
        userAgentHash,
        accountCount: 1,
        riskScore: 0,
        isBlocked: false,
        hasConsumedTrial: false,
      };
    }
  }

  /**
   * Tracks an account associated with this device instance.
   */
  public static async associateAccount(installationId: string, userId: string) {
    try {
      const device = await db.deviceInstance.findUnique({
        where: { installationId },
      });

      if (device) {
        const memberCount = await db.identityClusterMember.count({
          where: { deviceInstanceId: device.id },
        });

        const newCount = Math.max(device.accountCount, memberCount + 1);
        let newRisk = device.riskScore;

        if (newCount >= 5) newRisk = Math.max(newRisk, 65);
        else if (newCount >= 3) newRisk = Math.max(newRisk, 35);

        await db.deviceInstance.update({
          where: { id: device.id },
          data: {
            accountCount: newCount,
            riskScore: newRisk,
            lastSeenAt: new Date(),
          },
        });
      }
    } catch {
      // Non-fatal
    }
  }

  /**
   * Marks a device as having consumed its free trial.
   * Creates an immutable DeviceTrialRecord and updates DeviceInstance flags.
   */
  public static async markDeviceTrialConsumed(params: {
    installationId: string;
    userId: string;
    interviewSessionId?: string | null;
    userAgent?: string;
    ipAddress?: string;
  }) {
    const { installationId, userId, interviewSessionId, userAgent, ipAddress } = params;
    const ua = userAgent || "";
    const { clientPlatform, browser, userAgentHash } = this.parseUserAgent(ua);
    const ipHash = ipAddress ? crypto.createHash("sha256").update(ipAddress + "_veyra_salt").digest("hex").slice(0, 16) : "";
    this.inMemoryConsumedDevices.add(installationId);

    try {
      const device = await db.deviceInstance.upsert({
        where: { installationId },
        create: {
          installationId,
          clientPlatform,
          browser,
          userAgentHash,
          hasConsumedTrial: true,
          trialConsumedAt: new Date(),
          trialConsumedUserId: userId,
          trialConsumedCount: 1,
        },
        update: {
          hasConsumedTrial: true,
          trialConsumedAt: new Date(),
          trialConsumedUserId: userId,
          trialConsumedCount: { increment: 1 },
          lastSeenAt: new Date(),
        },
      });

      await db.deviceTrialRecord.create({
        data: {
          deviceInstanceId: device.id,
          userId,
          status: "CONSUMED",
          grantType: "FREE_TRIAL",
          ipHash,
          userAgentHash,
          browser,
          platform: clientPlatform,
          consumedAt: new Date(),
          interviewSessionId: interviewSessionId || null,
        },
      });

      return true;
    } catch (err: any) {
      console.warn("[DeviceService] markDeviceTrialConsumed DB error (retained in memory):", err?.message);
      return true;
    }
  }

  /**
   * Checks whether the device instance has already consumed a trial.
   */
  public static async isDeviceTrialConsumed(installationId: string): Promise<boolean> {
    if (this.inMemoryConsumedDevices.has(installationId)) {
      return true;
    }

    try {
      const device = await db.deviceInstance.findUnique({
        where: { installationId },
        include: {
          deviceTrials: {
            where: { status: "CONSUMED" },
          },
        },
      });

      if (!device) return false;
      const consumed = device.hasConsumedTrial || (device.deviceTrials && device.deviceTrials.length > 0);
      if (consumed) {
        this.inMemoryConsumedDevices.add(installationId);
      }
      return consumed;
    } catch {
      return this.inMemoryConsumedDevices.has(installationId);
    }
  }
}
