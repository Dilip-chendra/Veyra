/**
 * Live Production Event-Driven Analytics Ledger
 *
 * Guarantees idempotent, persistent metric updates across restarts and
 * Cloudflare Workers isolates using unique deterministic `eventKey`s in
 * `"AnalyticsMetricEvent"` paired with atomic increments in `"AnalyticsLiveRollup"`.
 *
 * Zero impact on FounderPresentationScenario, public APIs, payments, or
 * Database Integrity quarantine records.
 */

export type LiveAnalyticsEventType =
  | "NEW_REGISTRATION"
  | "NEW_INTERVIEW"
  | "ACCOUNT_VERIFICATION"
  | "FIRST_QUALIFYING_INTERVIEW"
  | "INTERVIEW_COMPLETION"
  | "USER_ACTIVITY"
  | "EMPLOYER_REGISTRATION"
  | "ORGANIZATION_ACTIVATION"
  | "FOUNDING_ACCESS_ACTIVATION";

export interface LiveAnalyticsEventInput {
  eventType: LiveAnalyticsEventType;
  entityId: string;
  userId?: string | null;
  occurredAt?: Date | string;
  metadata?: Record<string, unknown>;
}

export type SqlRunner = (query: string, params?: any[]) => Promise<any[]>;

const METRIC_KEY_FOR_EVENT: Record<LiveAnalyticsEventType, string> = {
  NEW_REGISTRATION: "registered_users",
  NEW_INTERVIEW: "total_interviews",
  ACCOUNT_VERIFICATION: "verified_contacts",
  FIRST_QUALIFYING_INTERVIEW: "unique_candidates_interviewed",
  INTERVIEW_COMPLETION: "completed_interviews",
  USER_ACTIVITY: "active_user_days",
  EMPLOYER_REGISTRATION: "genuine_employers",
  ORGANIZATION_ACTIVATION: "active_organizations",
  FOUNDING_ACCESS_ACTIVATION: "founding_8m_active",
};

export function buildDeterministicEventKey(input: LiveAnalyticsEventInput): string {
  const cleanEntity = String(input.entityId || "").trim();
  const ts = input.occurredAt
    ? new Date(input.occurredAt).toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);

  switch (input.eventType) {
    case "NEW_REGISTRATION":
      return `reg:${cleanEntity}`;
    case "NEW_INTERVIEW":
      return `iv_create:${cleanEntity}`;
    case "ACCOUNT_VERIFICATION":
      return `verify_contact:${cleanEntity}`;
    case "FIRST_QUALIFYING_INTERVIEW":
      return `iv_first:${cleanEntity}`;
    case "INTERVIEW_COMPLETION":
      return `iv_complete:${cleanEntity}`;
    case "USER_ACTIVITY":
      return `activity:${cleanEntity}:${ts}`;
    case "EMPLOYER_REGISTRATION":
      return `emp_reg:${cleanEntity}`;
    case "ORGANIZATION_ACTIVATION":
      return `org_active:${cleanEntity}`;
    case "FOUNDING_ACCESS_ACTIVATION":
      return `founding_active:${cleanEntity}`;
  }
}

function randomEventRowId(prefix = "evt"): string {
  try {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}`;
  } catch {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

/**
 * Pure helper for unit testing & offline verification without network dependencies:
 * simulates ON CONFLICT ("eventKey") DO NOTHING idempotency + atomic rollup updates.
 */
export function createInMemoryLedgerStore() {
  const eventKeys = new Set<string>();
  const events: Array<LiveAnalyticsEventInput & { eventKey: string }> = [];
  const rollups: Record<string, number> = {
    registered_users: 0,
    total_interviews: 0,
    verified_contacts: 0,
    unique_candidates_interviewed: 0,
    completed_interviews: 0,
    active_user_days: 0,
    genuine_employers: 0,
    active_organizations: 0,
    founding_8m_active: 0,
  };
  const activeTimestampsByUser = new Map<string, number>();

  return {
    record(input: LiveAnalyticsEventInput): { recorded: boolean; eventKey: string; rollups: Record<string, number> } {
      const eventKey = buildDeterministicEventKey(input);
      if (eventKeys.has(eventKey)) {
        return { recorded: false, eventKey, rollups: { ...rollups } };
      }
      eventKeys.add(eventKey);
      events.push({ ...input, eventKey });
      const metricKey = METRIC_KEY_FOR_EVENT[input.eventType];
      rollups[metricKey] = (rollups[metricKey] || 0) + 1;
      if (input.userId) {
        const ms = input.occurredAt ? new Date(input.occurredAt).getTime() : Date.now();
        const prev = activeTimestampsByUser.get(input.userId) || 0;
        if (ms > prev) activeTimestampsByUser.set(input.userId, ms);
      }
      return { recorded: true, eventKey, rollups: { ...rollups } };
    },
    getRollingActiveCount(windowDays: number, nowMs = Date.now()): number {
      const cutoff = nowMs - windowDays * 86400_000;
      let count = 0;
      for (const ts of activeTimestampsByUser.values()) {
        if (ts >= cutoff) count += 1;
      }
      return count;
    },
    getRollups() {
      return { ...rollups };
    },
  };
}

/**
 * Records a production analytics event idempotently via Neon HTTP SQL (or any SqlRunner).
 * Non-throwing on transient schema/connection warnings unless callers explicitly inspect `recorded`.
 */
export async function recordLiveAnalyticsEventSql(
  sql: SqlRunner,
  input: LiveAnalyticsEventInput
): Promise<{ recorded: boolean; eventKey: string }> {
  const eventKey = buildDeterministicEventKey(input);
  const metricKey = METRIC_KEY_FOR_EVENT[input.eventType];
  const occurredIso = input.occurredAt
    ? new Date(input.occurredAt).toISOString()
    : new Date().toISOString();
  const metaJson = JSON.stringify(input.metadata || {});
  const rowId = randomEventRowId("ame");

  try {
    const recorded = await sql(
      `WITH inserted_event AS (
         INSERT INTO "AnalyticsMetricEvent"
           ("id", "eventKey", "eventType", "entityId", "userId", "metricDelta", "metadataJson", "occurredAt")
         VALUES ($1, $2, $3, $4, $5, 1, $6, $7::timestamptz)
         ON CONFLICT ("eventKey") DO NOTHING
         RETURNING "id"
       )
       INSERT INTO "AnalyticsLiveRollup" ("metricKey", "value", "updatedAt")
       SELECT $8, 1, NOW() FROM inserted_event
       ON CONFLICT ("metricKey")
       DO UPDATE SET "value" = "AnalyticsLiveRollup"."value" + 1, "updatedAt" = NOW()
       RETURNING "metricKey"`,
      [rowId, eventKey, input.eventType, String(input.entityId || ""), input.userId || null, metaJson, occurredIso, metricKey]
    );

    return { recorded: Array.isArray(recorded) && recorded.length > 0, eventKey };
  } catch {
    return { recorded: false, eventKey };
  }
}

export async function recordLiveAnalyticsEventPrisma(
  prisma: { $queryRawUnsafe: <T = any>(q: string, ...p: any[]) => Promise<T>; $executeRawUnsafe: (q: string, ...p: any[]) => Promise<any> },
  input: LiveAnalyticsEventInput
): Promise<{ recorded: boolean; eventKey: string }> {
  const runner: SqlRunner = async (query, params = []) => {
    const rows = await prisma.$queryRawUnsafe<any[]>(query, ...params);
    return Array.isArray(rows) ? rows : [];
  };
  return recordLiveAnalyticsEventSql(runner, input);
}
