import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleOrgPartnerStudioGet } from "@/cloudflare/edgePartnerStudio";

export async function GET(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleOrgPartnerStudioGet(req, env, ctx);
}
