/**
 * InfraMonitor — Zero-Cost In-Memory Infrastructure & Route Telemetry
 *
 * Tracks per-route request counts, status distribution, response durations,
 * database query timings, and AI provider latencies in a fixed-size in-memory
 * structure. Strictly excludes PII, tokens, cookies, and interview transcripts.
 */

export interface RouteMetricSnapshot {
  route: string;
  count: number;
  status2xx: number;
  status4xx: number;
  status5xx: number;
  avgMs: number;
  maxMs: number;
  avgDbMs: number;
  avgAiMs: number;
  lastHitAt: string;
}

interface RouteMetricInternal {
  count: number;
  status2xx: number;
  status4xx: number;
  status5xx: number;
  totalMs: number;
  maxMs: number;
  totalDbMs: number;
  dbSamples: number;
  totalAiMs: number;
  aiSamples: number;
  lastHitAt: number;
}

const MAX_TRACKED_ROUTES = 120;

const globalForMonitor = globalThis as unknown as {
  __veyraInfraStats?: Map<string, RouteMetricInternal>;
  __veyraInfraStartedAt?: number;
};

function getStore(): Map<string, RouteMetricInternal> {
  if (!globalForMonitor.__veyraInfraStats) {
    globalForMonitor.__veyraInfraStats = new Map<string, RouteMetricInternal>();
    globalForMonitor.__veyraInfraStartedAt = Date.now();
  }
  return globalForMonitor.__veyraInfraStats;
}

export class InfraMonitor {
  public static recordRouteHit(params: {
    route: string;
    status: number;
    durationMs: number;
    dbMs?: number;
    aiMs?: number;
  }): void {
    try {
      const store = getStore();
      if (store.size >= MAX_TRACKED_ROUTES && !store.has(params.route)) {
        // Evict oldest route entry to keep memory strictly bounded
        const firstKey = store.keys().next().value;
        if (firstKey) store.delete(firstKey);
      }

      let entry = store.get(params.route);
      if (!entry) {
        entry = {
          count: 0,
          status2xx: 0,
          status4xx: 0,
          status5xx: 0,
          totalMs: 0,
          maxMs: 0,
          totalDbMs: 0,
          dbSamples: 0,
          totalAiMs: 0,
          aiSamples: 0,
          lastHitAt: Date.now(),
        };
        store.set(params.route, entry);
      }

      const dur = Math.max(0, Math.round(params.durationMs));
      entry.count += 1;
      if (params.status >= 500) entry.status5xx += 1;
      else if (params.status >= 400) entry.status4xx += 1;
      else entry.status2xx += 1;

      entry.totalMs += dur;
      if (dur > entry.maxMs) entry.maxMs = dur;

      if (typeof params.dbMs === "number" && params.dbMs >= 0) {
        entry.totalDbMs += Math.round(params.dbMs);
        entry.dbSamples += 1;
      }
      if (typeof params.aiMs === "number" && params.aiMs >= 0) {
        entry.totalAiMs += Math.round(params.aiMs);
        entry.aiSamples += 1;
      }
      entry.lastHitAt = Date.now();
    } catch {
      // Never impact production request flow
    }
  }

  public static getSnapshot(): {
    processUptimeSeconds: number;
    trackedRoutesCount: number;
    topRoutesByHits: RouteMetricSnapshot[];
    topRoutesByDuration: RouteMetricSnapshot[];
  } {
    const store = getStore();
    const list: RouteMetricSnapshot[] = [];

    for (const [route, e] of store.entries()) {
      list.push({
        route,
        count: e.count,
        status2xx: e.status2xx,
        status4xx: e.status4xx,
        status5xx: e.status5xx,
        avgMs: e.count > 0 ? Math.round(e.totalMs / e.count) : 0,
        maxMs: e.maxMs,
        avgDbMs: e.dbSamples > 0 ? Math.round(e.totalDbMs / e.dbSamples) : 0,
        avgAiMs: e.aiSamples > 0 ? Math.round(e.totalAiMs / e.aiSamples) : 0,
        lastHitAt: new Date(e.lastHitAt).toISOString(),
      });
    }

    const startedAt = globalForMonitor.__veyraInfraStartedAt || Date.now();
    return {
      processUptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      trackedRoutesCount: list.length,
      topRoutesByHits: [...list].sort((a, b) => b.count - a.count).slice(0, 20),
      topRoutesByDuration: [...list].sort((a, b) => b.avgMs * b.count - a.avgMs * a.count).slice(0, 20),
    };
  }
}
