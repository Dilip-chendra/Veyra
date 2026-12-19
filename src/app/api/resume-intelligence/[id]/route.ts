import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import {
  handleResumeIntelligenceDetailGet,
  handleResumeIntelligenceDelete,
} from "@/cloudflare/edgeResumeIntelligence";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleResumeIntelligenceDetailGet(id, req, env, ctx);
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleResumeIntelligenceDelete(id, req, env, ctx);
}
