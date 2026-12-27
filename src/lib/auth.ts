import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { cache } from "react";
import type { UserSession, UserRole } from "../types/index.ts";

import { EnvConfig } from "./config/env.ts";

function getJwtSecret(): Uint8Array {
  return new TextEncoder().encode(EnvConfig.getAuthSecret());
}

const SESSION_COOKIE = "veyra_session";

export function normalizeEmail(email: string): string {
  return (email || "").trim().toLowerCase();
}

export function maskEmail(email: string): string {
  if (!email || typeof email !== "string" || !email.includes("@")) return "••••@••••";
  const [local, domain] = email.trim().toLowerCase().split("@");
  if (!local || !domain) return "••••@••••";
  const firstChar = local.charAt(0);
  return `${firstChar}••••@${domain}`;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(payload: UserSession): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

import { SessionSecurityService } from "./services/sessionSecurityService.ts";

import { isFounderEmail, normalizeEmail as normalizeRbacEmail } from "./auth/rbac.ts";

export async function verifySessionToken(token: string): Promise<UserSession | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());

    const baseSession: UserSession = {
      userId: payload.userId as string,
      email: payload.email as string,
      name: (payload.name as string) || "",
      role: (isFounderEmail(String(payload.email || "")) ? "ADMIN" : payload.role) as UserRole,
      orgId: (payload.orgId as string) || null,
    };

    try {
      // Check if session record exists and has been revoked
      const isDbValid = await SessionSecurityService.validateSession(token);
      if (!isDbValid) return null;
      return baseSession;
    } catch (dbErr: any) {
      // Allow verified JWT continuation during transient Neon/Prisma WASM outages unless explicitly disabled
      const allowDegraded = process.env.ALLOW_DEGRADED_JWT_FALLBACK !== "false";
      if (allowDegraded && baseSession.userId && baseSession.email) {
        console.warn("[auth] Transient session DB check error; using verified JWT fallback:", dbErr?.message || dbErr);
        return baseSession;
      }
      return null;
    }
  } catch {
    return null;
  }
}

function extractCookieValue(cookieHeader: string, targetName: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === targetName) {
      const raw = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return null;
}

export const getSession = cache(async (): Promise<UserSession | null> => {
  try {
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    return await verifySessionToken(token);
  } catch {
    return null;
  }
});

export async function getSessionFromRequest(req: any): Promise<UserSession | null> {
  try {
    let token = req.cookies?.get?.(SESSION_COOKIE)?.value;
    if (!token && req.headers) {
      const cookieHeader = typeof req.headers.get === "function" ? req.headers.get("cookie") : req.headers["cookie"];
      if (typeof cookieHeader === "string" && cookieHeader.length > 0) {
        token = extractCookieValue(cookieHeader, SESSION_COOKIE) || undefined;
      }
    }
    if (!token) {
      return await getSession();
    }
    return await verifySessionToken(token);
  } catch {
    return null;
  }
}

export function setSessionCookie(token: string, secureOverride?: boolean) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: secureOverride ?? process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
    expires: new Date(Date.now() + 60 * 60 * 24 * 7 * 1000),
  };
}

export function clearSessionCookie() {
  return {
    name: SESSION_COOKIE,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  };
}

export function assertAuthorizedUser(session: UserSession | null, targetUserId: string) {
  if (!session) throw new Error("Unauthorized: Please sign in");
  if (session.role === "ADMIN") return;
  if (session.userId !== targetUserId) {
    throw new Error("Forbidden: Access denied to requested resource");
  }
}

export function assertOrgAccess(session: UserSession | null, targetOrgId: string) {
  if (!session) throw new Error("Unauthorized: Please sign in");
  if (session.role === "ADMIN") return;
  if (session.orgId !== targetOrgId) {
    throw new Error("Forbidden: Access denied to organization data");
  }
}
