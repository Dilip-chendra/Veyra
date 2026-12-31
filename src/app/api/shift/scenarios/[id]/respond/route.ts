import { NextRequest } from "next/server";
import { handleShiftScenarioRespondPost } from "@/cloudflare/edgeIntelligenceSuites";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  return handleShiftScenarioRespondPost(
    id,
    req,
    process.env as Record<string, string | undefined>,
    { waitUntil: () => {} },
    createPrismaSqlAdapter()
  );
}
