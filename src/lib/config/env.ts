/**
 * Strict Server-Only Environment Validation Module (Phase 0 Security Lockdown)
 * 
 * Guarantees:
 * 1. Startup fails fast when mandatory secrets are missing in production.
 * 2. NEVER permits known compromised default AUTH_SECRET strings in production.
 * 3. Never silently substitutes insecure fallback credentials.
 */

const KNOWN_INSECURE_SECRETS = new Set([
  "veyra_jwt_auth_secret_key_production_grade_32_chars",
  "secret",
  "changeme",
  "password",
  "12345678901234567890123456789012",
]);

export class EnvConfig {
  public static isProduction(): boolean {
    return process.env.NODE_ENV === "production";
  }

  public static isStrictFreeMode(): boolean {
    return (
      process.env.STRICT_FREE_MODE === "true" ||
      process.env.FREE_ONLY === "true" ||
      this.isProduction()
    );
  }

  /**
   * Retrieves and validates AUTH_SECRET.
   * Throws immediately in production if missing, too short, or using known insecure defaults.
   */
  public static getAuthSecret(): string {
    const secret = process.env.AUTH_SECRET;

    if (!secret || secret.trim().length === 0) {
      if (this.isProduction()) {
        throw new Error(
          "[SECURITY FATAL] Mandatory secret AUTH_SECRET is not configured. Production deployment halted."
        );
      }
      console.warn("[SECURITY WARNING] AUTH_SECRET not set in non-production. Using ephemeral dev key.");
      return "dev_ephemeral_auth_secret_must_not_be_used_in_production_32char";
    }

    if (
      KNOWN_INSECURE_SECRETS.has(secret.trim()) ||
      secret.toLowerCase().includes("change-this") ||
      secret.toLowerCase().includes("default")
    ) {
      if (this.isProduction()) {
        throw new Error(
          "[SECURITY FATAL] Insecure default/compromised AUTH_SECRET detected. You must set a new random secret of at least 32 characters."
        );
      }
    }

    if (secret.length < 32) {
      if (this.isProduction()) {
        throw new Error(
          `[SECURITY FATAL] AUTH_SECRET length is only ${secret.length} chars. Must be at least 32 characters in production.`
        );
      }
    }

    return secret;
  }

  public static getDatabaseUrl(): string {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("[CONFIG ERROR] DATABASE_URL is required for database access.");
    }
    return url;
  }

  public static getCartesiaApiKey(): string | null {
    const key = process.env.CARTESIA_API_KEY;
    if (!key || !key.trim()) {
      return null;
    }
    return key.trim();
  }

  /**
   * Retrieves normalized Founder Admin email.
   * Access to partner management, referral analytics, commissions, and payouts
   * is strictly restricted to this account.
   */
  public static getFounderAdminEmail(): string {
    return (process.env.FOUNDER_ADMIN_EMAIL || "dilip.madagari@gmail.com").trim().toLowerCase();
  }
}
