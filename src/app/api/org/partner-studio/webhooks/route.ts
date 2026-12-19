import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleOrgWebhooksPost } from "@/cloudflare/edgePartnerStudio";

export async function POST(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleOrgWebhooksPost(req, env, ctx);
}
