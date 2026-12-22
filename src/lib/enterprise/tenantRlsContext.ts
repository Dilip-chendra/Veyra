/**
 * PgBouncer-Safe Tenant Row Level Security (RLS) Transaction Executor
 *
 * Uses transaction-local `set_config(..., ..., true)` inside a single
 * atomic SQL transaction so Neon PgBouncer connections never retain
 * stale `app.current_org_id` state between concurrent tenant requests.
 */

export interface TenantRlsContext {
  orgId: string | null;
  userId?: string | null;
  isPlatformAdmin?: boolean;
}

export async function executeWithTenantRls<T = any>(
  sql: any,
  ctx: TenantRlsContext,
  buildStatements: (txSql: any) => any[]
): Promise<T[]> {
  if (!sql) throw new Error("SQL client required for RLS execution.");
  const orgId = ctx.orgId || "";
  const userId = ctx.userId || "";
  const isAdmin = ctx.isPlatformAdmin ? "true" : "false";

  const setRoleStmt = sql(`SET LOCAL ROLE veyrai_tenant_runtime`);
  const setLocalStmt = sql(
    `SELECT
       set_config('app.rls_enforced', 'true', true),
       set_config('app.current_org_id', $1, true),
       set_config('app.current_user_id', $2, true),
       set_config('app.is_platform_admin', $3, true)`,
    [orgId, userId, isAdmin]
  );

  const inner = buildStatements(sql);
  if (typeof sql.transaction === "function") {
    const results = await sql.transaction([setRoleStmt, setLocalStmt, ...inner]);
    return results.slice(2) as T[];
  }

  // Fallback for mock SQL harnesses in unit tests
  await setRoleStmt;
  await setLocalStmt;
  const out: any[] = [];
  for (const stmt of inner) {
    out.push(await stmt);
  }
  return out as T[];
}

export async function recordOrganizationAuditLog(
  sql: any,
  params: {
    id: string;
    orgId: string;
    actorUserId?: string | null;
    actorEmail?: string | null;
    action: string;
    targetType?: string;
    targetId?: string | null;
    summary: string;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
  }
): Promise<void> {
  if (!sql) return;
  try {
    await sql(
      `INSERT INTO "OrganizationAuditLog"
       ("id", "orgId", "actorUserId", "actorEmail", "action", "targetType", "targetId", "summary", "detailsJson", "ipAddress")
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        params.id,
        params.orgId,
        params.actorUserId || null,
        params.actorEmail || null,
        params.action,
        params.targetType || "ORGANIZATION",
        params.targetId || null,
        params.summary.slice(0, 280),
        JSON.stringify(params.details || {}).slice(0, 4000),
        params.ipAddress || null,
      ]
    );
  } catch {
    // Non-blocking audit persistence
  }
}
