import { NextRequest } from "next/server";
import { handlePartnerV1IntelligenceGet } from "@/cloudflare/edgeIntelligenceSuites";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return handlePartnerV1IntelligenceGet(req, process.env as Record<string, string | undefined>, "fork", createPrismaSqlAdapter());
}
