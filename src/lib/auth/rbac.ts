/**
 * Centralized Role-Based Access Control (RBAC) Architecture for Veyrai
 *
 * Roles:
 * - OWNER / ADMIN: dilip.madagari@gmail.com (Full platform ownership & operational control)
 * - COFOUNDER: sudhavalli.ommurali@gmail.com (Full operational access, with 3 restricted admin modules)
 * - EMPLOYER: Organization employer accounts
 * - CANDIDATE: Standard candidate users
 */

import type { UserRole, UserSession } from "@/types";

export function normalizeEmail(email: string): string {
  return (email || "").trim().toLowerCase();
}

export const FOUNDER_EMAIL = "dilip.madagari@gmail.com";
export const COFOUNDER_EMAIL = "sudhavalli.ommurali@gmail.com";

export type PlatformPermission =
  // Operational and Jobs Admin Permissions (Granted to Founder & Co-Founder)
  | "jobs_admin"
  | "referral_passes_admin"
  | "unlimited_interviews"
  | "manage_users_operational"
  // Restricted Admin Modules (Granted EXCLUSIVELY to Founder / Owner)
  | "referrals_affiliates_admin" // Restricted Module 1: Creator links, partner commissions, payouts
  | "member_announcements_admin" // Restricted Module 2: Bulk email campaigns console
  | "platform_observability_admin" // Restricted Module 3: System health, latencies, audit trail
  | "manage_roles"; // Founder-only role assignment

/**
 * Checks if a given email is the platform founder/owner
 */
export function isFounderEmail(email?: string | null): boolean {
  if (!email || typeof email !== "string") return false;
  return normalizeEmail(email) === FOUNDER_EMAIL;
}

/**
 * Checks if a given email is the designated co-founder
 */
export function isCoFounderEmail(email?: string | null): boolean {
  if (!email || typeof email !== "string") return false;
  return normalizeEmail(email) === COFOUNDER_EMAIL;
}

/**
 * Checks if an email belongs to either founder or co-founder
 */
export function isFounderOrCoFounderEmail(email?: string | null): boolean {
  return isFounderEmail(email) || isCoFounderEmail(email);
}

/**
 * Resolves the authoritative role for a given user or session
 */
export function resolveEffectiveRole(userOrSession?: { email?: string | null; role?: string | null } | null): UserRole {
  if (!userOrSession?.email) return (userOrSession?.role as UserRole) || "CANDIDATE";
  const email = normalizeEmail(userOrSession.email);
  if (email === FOUNDER_EMAIL) return "ADMIN";
  if (email === COFOUNDER_EMAIL || userOrSession.role === "COFOUNDER") return "COFOUNDER";
  return (userOrSession.role as UserRole) || "CANDIDATE";
}

/**
 * Core RBAC Permission Evaluator
 * 
 * Rules:
 * 1. Founder (dilip.madagari@gmail.com) has ALL permissions unconditionally.
 * 2. Co-Founder (sudhavalli.ommurali@gmail.com) has full operational privileges,
 *    EXCEPT the 3 restricted admin modules:
 *      - referrals_affiliates_admin
 *      - member_announcements_admin
 *      - platform_observability_admin
 *      - manage_roles
 * 3. Standard Admin (if any non-founder) does NOT have access to founder restricted modules.
 * 4. Candidates and Employers receive standard user permissions only.
 */
export function hasPermission(
  user: { email?: string | null; role?: string | null } | string | null | undefined,
  permission: PlatformPermission
): boolean {
  if (!user) return false;

  const email = typeof user === "string" ? normalizeEmail(user) : normalizeEmail(user.email || "");
  const role = typeof user === "string" ? resolveEffectiveRole({ email }) : resolveEffectiveRole(user);

  // 1. Founder / Owner has all permissions
  if (email === FOUNDER_EMAIL || (role === "ADMIN" && email === FOUNDER_EMAIL)) {
    return true;
  }

  // 2. Co-Founder permissions
  if (email === COFOUNDER_EMAIL || role === "COFOUNDER") {
    switch (permission) {
      // Strictly restricted modules for Co-founder:
      case "referrals_affiliates_admin":
      case "member_announcements_admin":
      case "platform_observability_admin":
      case "manage_roles":
        return false;

      // Fully granted operational modules:
      case "jobs_admin":
      case "referral_passes_admin":
      case "unlimited_interviews":
      case "manage_users_operational":
        return true;

      default:
        return false;
    }
  }

  // 3. Normal candidate / employer
  return false;
}
