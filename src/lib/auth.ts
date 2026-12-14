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

export async function verifySessionToken(token: string): Promise<UserSession | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    
    // Check if session record exists and has been revoked
    const isDbValid = await SessionSecurityService.validateSession(token);
    if (!isDbValid) return null;

    return {
      userId: payload.userId as string,
      email: payload.email as string,
      name: payload.name as string,
      role: payload.role as UserRole,
      orgId: (payload.orgId as string) || null,
    };
  } catch {
    return null;
  }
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
      if (cookieHeader) {
        const match = cookieHeader.match(new RegExp(`${SESSION_COOKIE}=([^;]+)`));
        if (match) token = match[1];
      }
    }
    if (!token) return null;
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
