import { NextRequest, NextResponse } from "next/server";
import { recordAggregateMetric } from "../../../../lib/services/siteAnalyticsService.ts";
import { sanitizeClientBeaconDimension } from "../../../../lib/services/siteAnalyticsHelpers.ts";

export const runtime = "nodejs";

const BOT_UA_RE = /bot|crawler|spider|headless|puppeteer|playwright|lighthouse|slurp|curl|wget/i;

export async function POST(req: NextRequest) {
  try {
    // Respect Do Not Track and Global Privacy Control strictly
    if (req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") {
      return NextResponse.json({ ok: true, respectedPrivacySignal: true }, { status: 202 });
    }

    const ua = req.headers.get("user-agent") || "";
    if (BOT_UA_RE.test(ua)) {
      return NextResponse.json({ ok: true, filteredBot: true }, { status: 202 });
    }

    const body = (await req.json().catch(() => null)) as
      | { items?: Array<{ metricType?: string; dimensionKey?: string }> }
      | { metricType?: string; dimensionKey?: string }
      | null;

    if (!body) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const items = Array.isArray((body as any).items)
      ? (body as any).items.slice(0, 5)
      : [body as { metricType?: string; dimensionKey?: string }];

    let recorded = 0;
    for (const item of items) {
      if (
        item.metricType === "PAGE_VIEW" ||
        item.metricType === "EVENT" ||
        item.metricType === "SOURCE"
      ) {
        const cleanDim = sanitizeClientBeaconDimension(item.metricType, String(item.dimensionKey || ""));
        if (!cleanDim) continue;
        const ok = await recordAggregateMetric({
          metricType: item.metricType,
          dimensionKey: cleanDim,
        });
        if (ok) recorded++;
      }
    }

    return NextResponse.json({ ok: true, recorded }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: true, recorded: 0 }, { status: 200 });
  }
}
