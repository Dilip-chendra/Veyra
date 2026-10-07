import { RateLimitService } from "./rateLimitService.ts";

export type VelocityWindow = "1m" | "10m" | "1h" | "24h";

export class VelocityService {
  private static getWindowSeconds(window: VelocityWindow): number {
    switch (window) {
      case "1m":
        return 60;
      case "10m":
        return 600;
      case "1h":
        return 3600;
      case "24h":
        return 86400;
    }
  }

  /**
   * Tracks an event and validates if velocity exceeds threshold.
   */
  public static async checkVelocity(params: {
    action: string;
    targetType: "ip" | "device" | "phone" | "user" | "cluster";
    targetId: string;
    maxAllowed: number;
    window: VelocityWindow;
  }): Promise<{ allowed: boolean; remaining: number; resetInSec: number }> {
    const { action, targetType, targetId, maxAllowed, window } = params;
    const windowSec = this.getWindowSeconds(window);
    const key = `vel:${action}:${targetType}:${targetId}:${window}`;

    const res = await RateLimitService.checkRateLimit(key, maxAllowed, windowSec);
    return {
      allowed: res.allowed,
      remaining: res.remaining,
      resetInSec: res.resetSeconds,
    };
  }

  /**
   * Throws HTTP 429 error if velocity exceeded.
   */
  public static async assertVelocity(params: {
    action: string;
    targetType: "ip" | "device" | "phone" | "user" | "cluster";
    targetId: string;
    maxAllowed: number;
    window: VelocityWindow;
    errorMessage?: string;
  }): Promise<void> {
    const res = await this.checkVelocity(params);
    if (!res.allowed) {
      const msg =
        params.errorMessage ||
        `Action velocity exceeded for ${params.action}. Please wait ${res.resetInSec} seconds before retrying.`;
      const err: any = new Error(msg);
      err.statusCode = 429;
      err.retryAfter = res.resetInSec;
      throw err;
    }
  }
}
