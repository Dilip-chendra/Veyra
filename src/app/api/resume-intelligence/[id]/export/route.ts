import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleResumeIntelligenceExportPost } from "@/cloudflare/edgeResumeIntelligence";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleResumeIntelligenceExportPost(id, req, env, ctx);
}
