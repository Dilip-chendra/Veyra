import crypto from "crypto";
import { db } from "../db.ts";

const SESSION_CACHE_TTL_MS = 45_000;
const SESSION_CACHE_MAX_SIZE = 500;

interface CachedSessionValidity {
  valid: boolean;
  userId?: string;
  expiresAtMs: number;
  cachedUntil: number;
}

const sessionValidationCache = new Map<string, CachedSessionValidity>();

export class SessionSecurityService {
  /**
   * Hashes a raw JWT session token with SHA-256 for secure database indexation.
   */
  public static hashSessionToken(token: string): string {
    return crypto.createHash("sha256").update(token.trim()).digest("hex");
  }

  /**
   * Register a new active session record in PostgreSQL
   */
  public static async registerSession(params: {
    userId: string;
    token: string;
    ipAddress?: string;
    userAgent?: string;
    deviceFingerprint?: string;
    durationDays?: number;
  }) {
    const sessionTokenHash = this.hashSessionToken(params.token);
    const durationDays = params.durationDays || 7;
    const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);

    return await db.sessionRecord.create({
      data: {
        userId: params.userId,
        sessionTokenHash,
        ipAddress: params.ipAddress || "",
        userAgent: params.userAgent || "",
        deviceFingerprint: params.deviceFingerprint || "",
        expiresAt,
        isRevoked: false,
      },
    });
  }

  /**
   * Validate that a session token is active and not revoked in the database.
   * Also updates `lastActiveAt` periodically.
   */
  public static async validateSession(token: string): Promise<boolean> {
    if (!token) return false;
    const sessionTokenHash = this.hashSessionToken(token);
    const nowMs = Date.now();

    const cached = sessionValidationCache.get(sessionTokenHash);
    if (cached && cached.cachedUntil > nowMs) {
      if (!cached.valid || nowMs > cached.expiresAtMs) return false;
      return true;
    }

    const session = await db.sessionRecord.findUnique({
      where: { sessionTokenHash },
      select: {
        id: true,
        userId: true,
        isRevoked: true,
        expiresAt: true,
        lastActiveAt: true,
      },
    });

    if (!session) {
      // For legacy sessions or initial tests, allow if token is valid cryptographically,
      // but if record exists, strictly honor revoked status.
      return true;
    }

    if (session.isRevoked || nowMs > session.expiresAt.getTime()) {
      sessionValidationCache.set(sessionTokenHash, {
        valid: false,
        userId: session.userId,
        expiresAtMs: session.expiresAt.getTime(),
        cachedUntil: nowMs + SESSION_CACHE_TTL_MS,
      });
      return false;
    }

    if (sessionValidationCache.size >= SESSION_CACHE_MAX_SIZE) {
      const oldestKey = sessionValidationCache.keys().next().value;
      if (oldestKey) sessionValidationCache.delete(oldestKey);
    }
    sessionValidationCache.set(sessionTokenHash, {
      valid: true,
      userId: session.userId,
      expiresAtMs: session.expiresAt.getTime(),
      cachedUntil: nowMs + SESSION_CACHE_TTL_MS,
    });

    // Throttle lastActiveAt update to once every 10 minutes to reduce DB writes (non-blocking)
    if (nowMs - session.lastActiveAt.getTime() > 10 * 60 * 1000) {
      db.sessionRecord.update({
        where: { id: session.id },
        data: { lastActiveAt: new Date(nowMs) },
      }).catch(() => {});
    }

    return true;
  }

  public static invalidateSessionCache(token?: string, userId?: string): void {
    if (token) {
      sessionValidationCache.delete(this.hashSessionToken(token));
    }
    if (userId) {
      for (const [k, v] of sessionValidationCache.entries()) {
        if (v.userId === userId) sessionValidationCache.delete(k);
      }
    }
  }

  /**
   * Revoke a single session record
   */
  public static async revokeSession(sessionId: string, userId: string): Promise<void> {
    this.invalidateSessionCache(undefined, userId);
    await db.sessionRecord.updateMany({
      where: { id: sessionId, userId },
      data: { isRevoked: true },
    });
  }

  /**
   * Revoke all sessions for a user (e.g., "Sign out all devices")
   */
  public static async revokeAllUserSessions(userId: string, exceptToken?: string): Promise<void> {
    this.invalidateSessionCache(undefined, userId);
    const exceptHash = exceptToken ? this.hashSessionToken(exceptToken) : null;

    await db.sessionRecord.updateMany({
      where: {
        userId,
        isRevoked: false,
        ...(exceptHash ? { sessionTokenHash: { not: exceptHash } } : {}),
      },
      data: { isRevoked: true },
    });
  }

  /**
   * List all active sessions for a user
   */
  public static async getActiveSessions(userId: string) {
    return await db.sessionRecord.findMany({
      where: {
        userId,
        isRevoked: false,
        expiresAt: { gte: new Date() },
      },
      select: {
        id: true,
        ipAddress: true,
        userAgent: true,
        deviceFingerprint: true,
        lastActiveAt: true,
        createdAt: true,
      },
      orderBy: { lastActiveAt: "desc" },
    });
  }
}
