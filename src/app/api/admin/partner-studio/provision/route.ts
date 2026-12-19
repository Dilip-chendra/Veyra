import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleAdminPartnerStudioProvisionPost } from "@/cloudflare/edgePartnerStudio";

export async function POST(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminPartnerStudioProvisionPost(req, env, ctx);
}
