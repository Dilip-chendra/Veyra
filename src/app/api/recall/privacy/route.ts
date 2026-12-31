import { NextRequest } from "next/server";
import { handleRecallPrivacyPatch } from "@/cloudflare/edgeIntelligenceSuites";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function PATCH(req: NextRequest) {
  return handleRecallPrivacyPatch(
    req,
    process.env as Record<string, string | undefined>,
    { waitUntil: () => {} },
    createPrismaSqlAdapter()
  );
}
