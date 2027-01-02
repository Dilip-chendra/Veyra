import { NextRequest } from "next/server";
import { handlePartnerV1WorkforceGet } from "@/cloudflare/edgeWorkforceStudio";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return handlePartnerV1WorkforceGet(req, process.env as Record<string, string | undefined>, createPrismaSqlAdapter());
}
