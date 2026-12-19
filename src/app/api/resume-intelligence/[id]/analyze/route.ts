import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleResumeIntelligenceAnalyzePost } from "@/cloudflare/edgeResumeIntelligence";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleResumeIntelligenceAnalyzePost(id, req, env, ctx);
}
