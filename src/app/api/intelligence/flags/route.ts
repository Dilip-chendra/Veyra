import { NextRequest } from "next/server";
import { handleIntelligenceFlagsGet } from "@/cloudflare/edgeIntelligenceSuites";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return handleIntelligenceFlagsGet(
    req,
    process.env as Record<string, string | undefined>,
    { waitUntil: () => {} },
    createPrismaSqlAdapter()
  );
}
