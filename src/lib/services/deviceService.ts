import crypto from "crypto";
import { db } from "../db.ts";

export interface DeviceInfo {
  installationId: string;
  clientPlatform: string;
  browser: string;
  userAgentHash: string;
  ipAddress: string;
}

export class DeviceService {
  public static readonly COOKIE_NAME = "veyra_inst_id";
  public static readonly HEADER_NAME = "x-veyra-installation-id";

  /**
   * Generates a new privacy-conscious cryptographically random installationId.
   */
  public static generateInstallationId(): string {
    return `inst_${crypto.randomBytes(18).toString("hex")}`;
  }

  /**
   * Extracts or generates installationId from request headers or cookies.
   */
  public static extractInstallationId(req: Request): string {
    // 1. Check custom header
    const headerVal = req.headers.get(this.HEADER_NAME);
    if (headerVal && headerVal.trim().length >= 16) {
      return headerVal.trim();
    }

    // 2. Check Cookie
    const cookieHeader = req.headers.get("cookie") || "";
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${this.COOKIE_NAME}=([^;]+)`));
    if (match && match[1]) {
      const decoded = decodeURIComponent(match[1]).trim();
      if (decoded.length >= 16) return decoded;
    }

    // 3. Fallback to generating new identifier
    return this.generateInstallationId();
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
  public static async registerDevice(installationId: string, userAgent: string, ip: string) {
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
        },
        update: {
          lastSeenAt: new Date(),
          userAgentHash,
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
        // Query distinct users associated with this device in the cluster
        const memberCount = await db.identityClusterMember.count({
          where: { deviceInstanceId: device.id },
        });

        const newCount = Math.max(device.accountCount, memberCount + 1);
        let newRisk = device.riskScore;

        // Progressive friction: 3+ accounts on one device increases device risk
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
}
