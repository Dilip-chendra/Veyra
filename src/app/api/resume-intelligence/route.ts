import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import {
  handleResumeIntelligenceListGet,
  handleResumeIntelligenceUploadPost,
} from "@/cloudflare/edgeResumeIntelligence";

export async function GET(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleResumeIntelligenceListGet(req, env, ctx);
}

export async function POST(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleResumeIntelligenceUploadPost(req, env, ctx);
}
