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
    return key.trim().replace(/^["']|["']$/g, "");
  }

  public static getCartesiaAdminApiKey(): string | null {
    const key = process.env.CARTESIA_ADMIN_API_KEY;
    if (!key || !key.trim()) {
      return null;
    }
    return key.trim().replace(/^["']|["']$/g, "");
  }

  public static getCartesiaWebhookSecret(): string | null {
    const secret = process.env.CARTESIA_WEBHOOK_SECRET;
    if (!secret || !secret.trim()) {
      return null;
    }
    return secret.trim().replace(/^["']|["']$/g, "");
  }

  public static isCartesiaManagedAgentsEnabled(): boolean {
    return process.env.CARTESIA_MANAGED_AGENTS_ENABLED === "true";
  }

  public static getCartesiaManagedAgentAllowedModes(): string[] {
    const raw = (process.env.CARTESIA_MANAGED_AGENTS_ALLOWED_MODES || "TECHNICAL,SYSTEM_DESIGN").trim();
    return raw
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
  }

  public static isCartesiaUsageMonitoringEnabled(): boolean {
    return process.env.CARTESIA_USAGE_MONITORING_ENABLED !== "false";
  }

  public static isCartesiaRecordingRedactOnComplete(): boolean {
    return process.env.CARTESIA_AGENT_RECORDING_REDACT_ON_COMPLETE !== "false";
  }

  public static getCartesiaConfig(): {
    apiKeyConfigured: boolean;
    adminApiKeyConfigured: boolean;
    webhookSecretConfigured: boolean;
    managedAgentsEnabled: boolean;
    usageMonitoringEnabled: boolean;
    redactRecordingsOnComplete: boolean;
    elenaVoiceId: string;
    marcusVoiceId: string;
    agentId: string | null;
    elenaAgentId: string | null;
    marcusAgentId: string | null;
    preferredModelId: string | null;
    allowedModes: string[];
    apiVersion: string;
  } {
    const clean = (v?: string) => (v ? v.trim().replace(/^["']|["']$/g, "") : null);
    return {
      apiKeyConfigured: Boolean(this.getCartesiaApiKey()),
      adminApiKeyConfigured: Boolean(this.getCartesiaAdminApiKey()),
      webhookSecretConfigured: Boolean(this.getCartesiaWebhookSecret()),
      managedAgentsEnabled: this.isCartesiaManagedAgentsEnabled(),
      usageMonitoringEnabled: this.isCartesiaUsageMonitoringEnabled(),
      redactRecordingsOnComplete: this.isCartesiaRecordingRedactOnComplete(),
      elenaVoiceId: clean(process.env.CARTESIA_ELENA_VOICE_ID || process.env.CARTESIA_VOICE_ID) || "0ee8beaa-db49-4024-940d-c7ea09b590b3",
      marcusVoiceId: clean(process.env.CARTESIA_MARCUS_VOICE_ID) || "c0f43c66-9f21-4034-b485-8f1d3340d759",
      agentId: clean(process.env.CARTESIA_AGENT_ID),
      elenaAgentId: clean(process.env.CARTESIA_ELENA_AGENT_ID) || clean(process.env.CARTESIA_AGENT_ID),
      marcusAgentId: clean(process.env.CARTESIA_MARCUS_AGENT_ID) || clean(process.env.CARTESIA_AGENT_ID),
      preferredModelId: clean(process.env.CARTESIA_AGENT_MODEL_ID),
      allowedModes: this.getCartesiaManagedAgentAllowedModes(),
      apiVersion: clean(process.env.CARTESIA_AGENT_API_VERSION) || "2026-08-14",
    };
  }

  /**
   * Non-destructive startup diagnostics for Cartesia infrastructure.
   * Never leaks API keys or secrets in messages.
   */
  public static validateCartesiaConfig(): {
    valid: boolean;
    warnings: string[];
    errors: string[];
  } {
    const cfg = this.getCartesiaConfig();
    const warnings: string[] = [];
    const errors: string[] = [];

    if (!cfg.apiKeyConfigured) {
      errors.push("CARTESIA_API_KEY is missing. Voice TTS, Ink STT, and Managed Agents will be unavailable.");
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(cfg.elenaVoiceId)) {
      errors.push("CARTESIA_ELENA_VOICE_ID does not appear to be a valid UUID.");
    }
    if (!uuidRegex.test(cfg.marcusVoiceId)) {
      errors.push("CARTESIA_MARCUS_VOICE_ID does not appear to be a valid UUID.");
    }

    if (cfg.managedAgentsEnabled && !cfg.adminApiKeyConfigured) {
      warnings.push(
        "CARTESIA_ADMIN_API_KEY (sk_car_admin_...) is not set. Prepaid agent balance, credit usage, and concurrency telemetry will report UNAVAILABLE."
      );
    }

    if (cfg.managedAgentsEnabled && !cfg.webhookSecretConfigured) {
      warnings.push(
        "CARTESIA_WEBHOOK_SECRET is not set. Incoming Cartesia lifecycle webhooks at /api/cartesia/agent-webhook will reject unauthenticated requests."
      );
    }

    return {
      valid: errors.length === 0,
      warnings,
      errors,
    };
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
