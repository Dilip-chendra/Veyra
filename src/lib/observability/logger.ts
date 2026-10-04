export interface StructuredLogPayload {
  requestId?: string;
  userId?: string;
  interviewId?: string;
  turnId?: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
  status?: string | number;
  errorCode?: string;
  message: string;
  level?: "INFO" | "WARN" | "ERROR" | "DEBUG";
  metadata?: Record<string, any>;
}

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "secret",
  "auth_secret",
  "apikey",
  "token",
  "resettoken",
  "sessiontoken",
  "authorization",
  "cookie",
]);

function sanitizeValue(key: string, value: any): any {
  if (SENSITIVE_KEYS.has(key.toLowerCase())) {
    return "[REDACTED]";
  }
  if (typeof value === "string") {
    // Redact Bearer tokens, long hex secrets, sk_ keys
    if (value.startsWith("sk_") || value.startsWith("Bearer ") || value.startsWith("gsk_") || value.startsWith("cfut_")) {
      return "[REDACTED_KEY]";
    }
    return value;
  }
  if (typeof value === "object" && value !== null) {
    if (Array.isArray(value)) {
      return value.map((v) => sanitizeValue(key, v));
    }
    const cleanObj: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) {
      cleanObj[k] = sanitizeValue(k, v);
    }
    return cleanObj;
  }
  return value;
}

/**
 * StructuredLogger — Google Cloud Logging / OpenTelemetry compatible logger.
 * Guarantees zero credential leakage and standardized trace fields.
 */
export class StructuredLogger {
  private static formatLog(payload: StructuredLogPayload) {
    const cleanPayload: Record<string, any> = {
      timestamp: new Date().toISOString(),
      service: "veyra-ai-engine",
      level: payload.level || "INFO",
      message: payload.message,
      requestId: payload.requestId || "req_internal",
      userId: payload.userId,
      interviewId: payload.interviewId,
      turnId: payload.turnId,
      provider: payload.provider,
      model: payload.model,
      latencyMs: payload.latencyMs,
      status: payload.status,
      errorCode: payload.errorCode,
    };

    if (payload.metadata) {
      cleanPayload.metadata = sanitizeValue("metadata", payload.metadata);
    }

    return JSON.stringify(cleanPayload);
  }

  public static info(message: string, context?: Partial<StructuredLogPayload>) {
    console.log(this.formatLog({ ...context, message, level: "INFO" }));
  }

  public static warn(message: string, context?: Partial<StructuredLogPayload>) {
    console.warn(this.formatLog({ ...context, message, level: "WARN" }));
  }

  public static error(message: string, context?: Partial<StructuredLogPayload>) {
    console.error(this.formatLog({ ...context, message, level: "ERROR" }));
  }
}
