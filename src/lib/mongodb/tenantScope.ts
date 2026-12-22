/**
 * Veyrai Phase 7 — Application-Level MongoDB Tenant Isolation & Secret Redaction
 *
 * MongoDB does not provide PostgreSQL FORCE ROW LEVEL SECURITY natively.
 * Every tenant-scoped MongoDB query and document write MUST pass through
 * this module using verified server-derived session orgId / userId context.
 */

export interface MongoTenantActorContext {
  userId: string;
  orgId: string | null;
  isPlatformAdmin?: boolean;
}

export class MongoTenantIsolationError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = "MongoTenantIsolationError";
    this.statusCode = statusCode;
  }
}

const SENSITIVE_KEY_RE =
  /password|secret|token|cookie|authorization|apikey|api_key|connectionstring|uri|mongodb_uri|database_url|privatekey|private_key|transcript|answers/i;

const SECRET_STRING_PATTERNS = [
  /mongodb(?:\+srv)?:\/\/[^@\s]+@[^\s"']+/gi,
  /postgres(?:ql)?:\/\/[^@\s]+@[^\s"']+/gi,
  /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi,
  /eyJ[A-Za-z0-9\-_]+\.eyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g,
  /re_[A-Za-z0-9_]{12,}/g,
  /vyk_(?:live|test)_[A-Za-z0-9_]+/g,
];

export function redactMongoSecretStrings(input: string): string {
  let out = String(input || "");
  for (const pat of SECRET_STRING_PATTERNS) {
    out = out.replace(pat, "[REDACTED_SECRET]");
  }
  return out.slice(0, 2000);
}

export function sanitizeOperationalPayload(
  raw: Record<string, unknown>,
  depth = 0
): Record<string, unknown> {
  if (depth > 4 || !raw || typeof raw !== "object") return {};
  const clean: Record<string, unknown> = {};
  const entries = Object.entries(raw).slice(0, 40);
  for (const [k, v] of entries) {
    if (SENSITIVE_KEY_RE.test(k)) {
      clean[k] = "[REDACTED]";
      continue;
    }
    if (typeof v === "string") {
      clean[k] = redactMongoSecretStrings(v);
    } else if (typeof v === "number" || typeof v === "boolean" || v === null) {
      clean[k] = v;
    } else if (Array.isArray(v)) {
      clean[k] = v.slice(0, 20).map((item) =>
        typeof item === "string"
          ? redactMongoSecretStrings(item)
          : item && typeof item === "object"
          ? sanitizeOperationalPayload(item as Record<string, unknown>, depth + 1)
          : item
      );
    } else if (typeof v === "object") {
      clean[k] = sanitizeOperationalPayload(v as Record<string, unknown>, depth + 1);
    }
  }
  return clean;
}

/**
 * Enforces strict multi-tenant scoping for all MongoDB reads/writes:
 * - B2C personal users (`actor.orgId === null`): scoped strictly to `{ orgId: null, userId: actor.userId }`.
 * - Organization members (`actor.orgId === "org_..."`): scoped strictly to `{ orgId: actor.orgId }`
 *   and explicitly BLOCKS requests asking for another `requestedOrgId` or `orgId = null` personal records.
 * - Platform Founder (`actor.isPlatformAdmin === true`): may query a specified `requestedOrgId` if provided.
 */
export function buildStrictMongoTenantFilter(
  actor: MongoTenantActorContext,
  requestedOrgId?: string | null
): { orgId: string | null; userId?: string } {
  const targetOrg = typeof requestedOrgId === "string" && requestedOrgId.trim() ? requestedOrgId.trim() : null;

  if (!actor.userId || !actor.userId.trim()) {
    throw new MongoTenantIsolationError("Missing authenticated user identity for MongoDB query.", 401);
  }

  if (actor.isPlatformAdmin) {
    return targetOrg ? { orgId: targetOrg } : { orgId: actor.orgId || null, userId: actor.orgId ? undefined : actor.userId };
  }

  if (actor.orgId) {
    if (targetOrg && targetOrg !== actor.orgId) {
      throw new MongoTenantIsolationError("Cross-tenant MongoDB query rejected: orgId mismatch.", 403);
    }
    return { orgId: actor.orgId };
  }

  // Personal B2C user cannot pass arbitrary orgId
  if (targetOrg) {
    throw new MongoTenantIsolationError("Personal candidate cannot query organization MongoDB documents.", 403);
  }

  return { orgId: null, userId: actor.userId };
}

export function clampMongoPagination(pageInput?: number, limitInput?: number): { skip: number; limit: number } {
  const page = Number.isFinite(Number(pageInput)) ? Math.max(1, Math.floor(Number(pageInput))) : 1;
  const limit = Number.isFinite(Number(limitInput)) ? Math.min(100, Math.max(1, Math.floor(Number(limitInput)))) : 25;
  return { skip: (page - 1) * limit, limit };
}

export function assertBoundedMongoDocumentSize(doc: unknown, maxBytes = 256 * 1024): number {
  const bytes = new TextEncoder().encode(JSON.stringify(doc)).byteLength;
  if (bytes > maxBytes) {
    throw new MongoTenantIsolationError(`Document size ${bytes} exceeds bounded cap (${maxBytes} B).`, 413);
  }
  return bytes;
}
