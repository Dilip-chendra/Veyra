import { NextRequest } from "next/server";
import { handleForkExperimentsGetOrPost } from "@/cloudflare/edgeIntelligenceSuites";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return handleForkExperimentsGetOrPost(
    req,
    process.env as Record<string, string | undefined>,
    { waitUntil: () => {} },
    createPrismaSqlAdapter()
  );
}

export async function POST(req: NextRequest) {
  return handleForkExperimentsGetOrPost(
    req,
    process.env as Record<string, string | undefined>,
    { waitUntil: () => {} },
    createPrismaSqlAdapter()
  );
}
