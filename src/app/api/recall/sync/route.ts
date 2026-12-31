import { NextRequest } from "next/server";
import { handleRecallSyncPost } from "@/cloudflare/edgeIntelligenceSuites";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return handleRecallSyncPost(
    req,
    process.env as Record<string, string | undefined>,
    { waitUntil: () => {} },
    createPrismaSqlAdapter()
  );
}
