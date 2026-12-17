/**
 * Privacy-First Aggregate First-Party Analytics Service
 *
 * Stores strictly aggregate daily counts in `SiteAnalyticsDaily` (`dateKey`, `metricType`, `dimensionKey`, `count`).
 * Zero cookies, zero persistent visitor IDs, zero IP logging, zero PII, zero ad-tech.
 */

import { db } from "../db.ts";
import {
  ALLOWED_AGGREGATE_EVENTS,
  getUtcDateKey,
  normalizeTrafficSource,
  sanitizeAggregateDimension,
} from "./siteAnalyticsHelpers.ts";

export {
  ALLOWED_AGGREGATE_EVENTS,
  getUtcDateKey,
  normalizeTrafficSource,
  sanitizeAggregateDimension,
};

export async function recordAggregateMetric(input: {
  metricType: "PAGE_VIEW" | "EVENT" | "SOURCE";
  dimensionKey: string;
  dateKey?: string;
}): Promise<boolean> {
  const dim = sanitizeAggregateDimension(input.metricType, input.dimensionKey);
  if (!dim) return false;
  const dateKey = input.dateKey || getUtcDateKey();

  try {
    await db.siteAnalyticsDaily.upsert({
      where: {
        dateKey_metricType_dimensionKey: {
          dateKey,
          metricType: input.metricType,
          dimensionKey: dim,
        },
      },
      create: {
        dateKey,
        metricType: input.metricType,
        dimensionKey: dim,
        count: 1,
      },
      update: {
        count: { increment: 1 },
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function recordServerMilestoneSafe(eventName: string): Promise<void> {
  await recordAggregateMetric({
    metricType: "EVENT",
    dimensionKey: eventName,
  });
}

export interface WebsiteIntelligenceSummary {
  timeframe: string;
  totalPageViews: number;
  estimatedVisits: number;
  popularPages: Array<{ path: string; views: number }>;
  trafficSources: Array<{ source: string; visits: number }>;
  funnelEvents: Record<string, number>;
  dailyTrend: Array<{
    dateKey: string;
    pageViews: number;
    estimatedVisits: number;
    studioViews: number;
    demoRequests: number;
  }>;
  commercialOverview: {
    organizationsCreated: number;
    organizationsActivated: number;
    pendingOrgRequests: number;
    commercialLeadsCount: number;
    activeDemosCount: number;
  };
}

export async function getWebsiteIntelligenceSummary(
  timeframe: "7d" | "30d" | "90d" | "all"
): Promise<WebsiteIntelligenceSummary> {
  const now = new Date();
  const daysBack = timeframe === "7d" ? 7 : timeframe === "30d" ? 30 : timeframe === "90d" ? 90 : 3650;
  const sinceDateKey = getUtcDateKey(new Date(now.getTime() - daysBack * 86400_000));

  let rows: Array<{ dateKey: string; metricType: string; dimensionKey: string; count: number }> = [];
  let organizationsCreated = 0;
  let organizationsActivated = 0;
  let pendingOrgRequests = 0;
  let commercialLeadsCount = 0;
  let activeDemosCount = 0;

  try {
    const [dailyRows, orgsTotal, orgsActive, reqPending, leadsCount, demosCount] = await Promise.all([
      db.siteAnalyticsDaily.findMany({
        where: { dateKey: { gte: sinceDateKey } },
        orderBy: { dateKey: "asc" },
      }),
      db.organization.count(),
      db.organization.count({ where: { status: "ACTIVE" } }),
      db.organizationRequest.count({ where: { status: "PENDING" } }),
      db.commercialLead.count().catch(() => 0),
      db.customerDemoPreview
        .count({ where: { status: "ACTIVE", expiresAt: { gt: now } } })
        .catch(() => 0),
    ]);
    rows = dailyRows;
    organizationsCreated = orgsTotal;
    organizationsActivated = orgsActive;
    pendingOrgRequests = reqPending;
    commercialLeadsCount = leadsCount;
    activeDemosCount = demosCount;
  } catch {
    // Graceful empty stats if migration pending
  }

  let totalPageViews = 0;
  let estimatedVisits = 0;
  const pageMap = new Map<string, number>();
  const sourceMap = new Map<string, number>();
  const funnelEvents: Record<string, number> = {};
  const trendMap = new Map<
    string,
    { dateKey: string; pageViews: number; estimatedVisits: number; studioViews: number; demoRequests: number }
  >();

  for (const r of rows) {
    if (!trendMap.has(r.dateKey)) {
      trendMap.set(r.dateKey, {
        dateKey: r.dateKey,
        pageViews: 0,
        estimatedVisits: 0,
        studioViews: 0,
        demoRequests: 0,
      });
    }
    const day = trendMap.get(r.dateKey)!;

    if (r.metricType === "PAGE_VIEW") {
      totalPageViews += r.count;
      day.pageViews += r.count;
      pageMap.set(r.dimensionKey, (pageMap.get(r.dimensionKey) || 0) + r.count);
    } else if (r.metricType === "SOURCE") {
      sourceMap.set(r.dimensionKey, (sourceMap.get(r.dimensionKey) || 0) + r.count);
    } else if (r.metricType === "EVENT") {
      funnelEvents[r.dimensionKey] = (funnelEvents[r.dimensionKey] || 0) + r.count;
      if (r.dimensionKey === "website_visit") {
        estimatedVisits += r.count;
        day.estimatedVisits += r.count;
      } else if (r.dimensionKey === "studio_viewed") {
        day.studioViews += r.count;
      } else if (r.dimensionKey === "demo_requested") {
        day.demoRequests += r.count;
      }
    }
  }

  return {
    timeframe,
    totalPageViews,
    estimatedVisits,
    popularPages: Array.from(pageMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([path, views]) => ({ path, views })),
    trafficSources: Array.from(sourceMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([source, visits]) => ({ source, visits })),
    funnelEvents,
    dailyTrend: Array.from(trendMap.values()).slice(-30),
    commercialOverview: {
      organizationsCreated,
      organizationsActivated,
      pendingOrgRequests,
      commercialLeadsCount,
      activeDemosCount,
    },
  };
}
