import crypto from "crypto";
import { db } from "../db.ts";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetSeconds: number;
}

export class RateLimitError extends Error {
  public statusCode = 429;
  public resetSeconds: number;

  constructor(message = "Too many requests. Please try again later.", resetSeconds = 60) {
    super(message);
    this.name = "RateLimitError";
    this.resetSeconds = resetSeconds;
  }
}

/**
 * Enterprise Server-Authoritative Durable Rate Limiter
 * 
 * Powered by PostgreSQL `RateLimitBucket` records.
 * Ensures rate limits survive server restarts, instance scaling, and serverless invocations.
 */
const hotRejectCache = new Map<string, number>();

export class RateLimitService {
  /**
   * Extract client IP safely from request headers
   */
  public static getClientIp(req: Request | any): string {
    try {
      const headers = req.headers;
      if (!headers) return "127.0.0.1";

      const getHeader = (name: string): string | null => {
        if (typeof headers.get === "function") {
          return headers.get(name);
        }
        return headers[name] || headers[name.toLowerCase()] || null;
      };

      const cfIp = getHeader("cf-connecting-ip");
      if (cfIp) return cfIp.trim();

      const xForwardedFor = getHeader("x-forwarded-for");
      if (xForwardedFor) {
        const parts = xForwardedFor.split(",");
        if (parts.length > 0 && parts[0].trim()) {
          return parts[0].trim();
        }
      }

      const xRealIp = getHeader("x-real-ip");
      if (xRealIp) return xRealIp.trim();

      return "127.0.0.1";
    } catch {
      return "127.0.0.1";
    }
  }

  /**
   * Check and consume one token from a durable bucket
   * @param key Unique bucket identifier (e.g., "signup:ip_1.2.3.4" or "otp:phone_+919876543210")
   * @param limit Maximum allowed requests within the window
   * @param windowSeconds Window length in seconds
   */
  public static async checkRateLimit(
    key: string,
    limit: number,
    windowSeconds: number
  ): Promise<RateLimitResult> {
    const now = new Date();
    const nowMs = now.getTime();

    // Fast L1 in-memory hot-reject guard: avoids hitting Neon on repeated burst abuse
    const rejectedUntil = hotRejectCache.get(key);
    if (rejectedUntil && rejectedUntil > nowMs) {
      return {
        allowed: false,
        remaining: 0,
        resetSeconds: Math.max(1, Math.ceil((rejectedUntil - nowMs) / 1000)),
      };
    } else if (rejectedUntil) {
      hotRejectCache.delete(key);
    }

    const windowMs = windowSeconds * 1000;
    const expiresAt = new Date(nowMs + windowMs);
    const isPostgres =
      (process.env.DATABASE_URL || "").startsWith("postgres://") ||
      (process.env.DATABASE_URL || "").startsWith("postgresql://");

    try {
      // Single-round-trip atomic upsert on PostgreSQL (replaces 4-query interactive $transaction)
      if (isPostgres) {
        const refillRate = limit / windowSeconds;
        const rows = (await db.$queryRawUnsafe(
          `INSERT INTO "RateLimitBucket" ("id", "key", "tokens", "maxTokens", "refillRatePerSec", "lastRefillAt", "expiresAt")
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT ("key") DO UPDATE SET
             "tokens" = CASE
               WHEN "RateLimitBucket"."expiresAt" < $6 THEN $3
               ELSE GREATEST(
                 -1,
                 LEAST(
                   "RateLimitBucket"."maxTokens",
                   "RateLimitBucket"."tokens" + FLOOR(EXTRACT(EPOCH FROM ($6::timestamp - "RateLimitBucket"."lastRefillAt")) * "RateLimitBucket"."refillRatePerSec")::int
                 ) - 1
               )
             END,
             "maxTokens" = CASE WHEN "RateLimitBucket"."expiresAt" < $6 THEN $4 ELSE "RateLimitBucket"."maxTokens" END,
             "refillRatePerSec" = CASE WHEN "RateLimitBucket"."expiresAt" < $6 THEN $5 ELSE "RateLimitBucket"."refillRatePerSec" END,
             "lastRefillAt" = CASE
               WHEN "RateLimitBucket"."expiresAt" < $6 THEN $6
               WHEN (
                 "RateLimitBucket"."tokens" + FLOOR(EXTRACT(EPOCH FROM ($6::timestamp - "RateLimitBucket"."lastRefillAt")) * "RateLimitBucket"."refillRatePerSec")::int
               ) > 0 THEN $6
               ELSE "RateLimitBucket"."lastRefillAt"
             END,
             "expiresAt" = CASE WHEN "RateLimitBucket"."expiresAt" < $6 THEN $7 ELSE "RateLimitBucket"."expiresAt" END
           RETURNING "tokens", "expiresAt"`,
          crypto.randomUUID(),
          key,
          limit - 1,
          limit,
          refillRate,
          now,
          expiresAt
        )) as Array<{ tokens: number; expiresAt: Date }>;

        const row = rows?.[0];
        if (row) {
          const resetSeconds = Math.max(1, Math.ceil((new Date(row.expiresAt).getTime() - nowMs) / 1000));
          if (row.tokens < 0) {
            if (hotRejectCache.size > 1000) {
              const firstKey = hotRejectCache.keys().next().value;
              if (firstKey) hotRejectCache.delete(firstKey);
            }
            hotRejectCache.set(key, new Date(row.expiresAt).getTime());
            return { allowed: false, remaining: 0, resetSeconds };
          }
          return { allowed: true, remaining: row.tokens, resetSeconds };
        }
      }

      return await db.$transaction(async (tx) => {
        const bucket = await tx.rateLimitBucket.findUnique({
          where: { key },
        });

        if (!bucket || bucket.expiresAt < now) {
          // Initialize fresh bucket
          await tx.rateLimitBucket.upsert({
            where: { key },
            update: {
              tokens: limit - 1,
              maxTokens: limit,
              refillRatePerSec: limit / windowSeconds,
              lastRefillAt: now,
              expiresAt,
            },
            create: {
              key,
              tokens: limit - 1,
              maxTokens: limit,
              refillRatePerSec: limit / windowSeconds,
              lastRefillAt: now,
              expiresAt,
            },
          });

          return {
            allowed: true,
            remaining: limit - 1,
            resetSeconds: windowSeconds,
          };
        }

        // Bucket exists and is active
        const elapsedSeconds = Math.max(0, (now.getTime() - bucket.lastRefillAt.getTime()) / 1000);
        const refilled = Math.min(bucket.maxTokens, bucket.tokens + Math.floor(elapsedSeconds * bucket.refillRatePerSec));

        if (refilled <= 0) {
          const resetSeconds = Math.max(1, Math.ceil((bucket.expiresAt.getTime() - now.getTime()) / 1000));
          return {
            allowed: false,
            remaining: 0,
            resetSeconds,
          };
        }

        // Consume 1 token
        const newTokens = refilled - 1;
        await tx.rateLimitBucket.update({
          where: { key },
          data: {
            tokens: newTokens,
            lastRefillAt: now,
          },
        });

        const resetSeconds = Math.max(1, Math.ceil((bucket.expiresAt.getTime() - now.getTime()) / 1000));
        return {
          allowed: true,
          remaining: newTokens,
          resetSeconds,
        };
      });
    } catch (err: any) {
      console.warn(`[RateLimitService] DB transaction failed for key ${key}: ${err.message}. Failing open safely.`);
      return {
        allowed: true,
        remaining: 1,
        resetSeconds: windowSeconds,
      };
    }
  }

  /**
   * Asserts that the rate limit is not exceeded, throwing a RateLimitError if it is.
   */
  public static async assertRateLimit(
    key: string,
    limit: number,
    windowSeconds: number,
    customMessage?: string
  ): Promise<void> {
    const result = await this.checkRateLimit(key, limit, windowSeconds);
    if (!result.allowed) {
      throw new RateLimitError(
        customMessage || `Too many requests. Please wait ${result.resetSeconds} seconds before trying again.`,
        result.resetSeconds
      );
    }
  }
}
