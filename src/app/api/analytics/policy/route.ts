import { NextRequest, NextResponse } from "next/server";
import { resolveAnalyticsGeoPolicy } from "../../../../lib/services/siteAnalyticsHelpers.ts";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const country = req.headers.get("cf-ipcountry") || req.headers.get("x-vercel-ip-country") || null;
  const region = req.headers.get("cf-region-code") || req.headers.get("x-vercel-ip-country-region") || null;
  const policy = resolveAnalyticsGeoPolicy(country, region);
  return NextResponse.json(policy, {
    status: 200,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
