import { NextRequest } from "next/server";
import { handleWorkforceApprovalDecisionPost } from "@/cloudflare/edgeWorkforceStudio";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handleWorkforceApprovalDecisionPost(id, req, process.env as Record<string, string | undefined>, { waitUntil: () => {} }, createPrismaSqlAdapter());
}
