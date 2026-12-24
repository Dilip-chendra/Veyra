/**
 * Centralized Role-Based Access Control (RBAC) Architecture for Veyrai
 *
 * Roles:
 * - OWNER / ADMIN: dilip.madagari@gmail.com (Full platform ownership & operational control)
 * - EMPLOYER: Organization employer accounts
 * - CANDIDATE: Standard candidate users
 */

import type { UserRole, UserSession } from "@/types";

export function normalizeEmail(email: string): string {
  return (email || "").trim().toLowerCase();
}

export const FOUNDER_EMAIL = "dilip.madagari@gmail.com";
export const COFOUNDER_EMAIL = "";

export type PlatformPermission =
  | "jobs_admin"
  | "referral_passes_admin"
  | "unlimited_interviews"
  | "manage_users_operational"
  | "referrals_affiliates_admin"
  | "member_announcements_admin"
  | "platform_observability_admin"
  | "manage_roles";

/**
 * Checks if a given email is the platform founder/owner
 */
export function isFounderEmail(email?: string | null): boolean {
  if (!email || typeof email !== "string") return false;
  return normalizeEmail(email) === FOUNDER_EMAIL;
}

/**
 * Legacy co-founder helper retained for test/type compatibility; always returns false after privilege revocation.
 */
export function isCoFounderEmail(_email?: string | null): boolean {
  return false;
}

/**
 * Checks if an email belongs to the platform founder
 */
export function isFounderOrCoFounderEmail(email?: string | null): boolean {
  return isFounderEmail(email);
}

/**
 * Resolves the authoritative role for a given user or session
 */
export function resolveEffectiveRole(userOrSession?: { email?: string | null; role?: string | null } | null): UserRole {
  if (!userOrSession?.email) {
    const r = userOrSession?.role;
    return r === "ADMIN" || r === "EMPLOYER" ? r : "CANDIDATE";
  }
  const email = normalizeEmail(userOrSession.email);
  if (email === FOUNDER_EMAIL) return "ADMIN";
  const r = userOrSession.role;
  if (r === "ADMIN" || r === "EMPLOYER") return r;
  return "CANDIDATE";
}

/**
 * Core RBAC Permission Evaluator — Founder (dilip.madagari@gmail.com) has ALL permissions unconditionally.
 */
export function hasPermission(
  user: { email?: string | null; role?: string | null } | string | null | undefined,
  _permission: PlatformPermission
): boolean {
  if (!user) return false;

  const email = typeof user === "string" ? normalizeEmail(user) : normalizeEmail(user.email || "");
  const role = typeof user === "string" ? resolveEffectiveRole({ email }) : resolveEffectiveRole(user);

  if (email === FOUNDER_EMAIL || (role === "ADMIN" && email === FOUNDER_EMAIL)) {
    return true;
  }

  return false;
}
