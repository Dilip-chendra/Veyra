import { NextRequest } from "next/server";
import { handleWorkforceWorkflowSavePost } from "@/cloudflare/edgeWorkforceStudio";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return handleWorkforceWorkflowSavePost(req, process.env as Record<string, string | undefined>, { waitUntil: () => {} }, createPrismaSqlAdapter());
}
