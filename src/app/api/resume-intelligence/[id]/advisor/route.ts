import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import {
  handleResumeAdvisorPost,
  handleResumeAdvisorPatch,
} from "@/cloudflare/edgeResumeIntelligence";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleResumeAdvisorPost(id, req, env, ctx);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleResumeAdvisorPatch(id, req, env, ctx);
}
