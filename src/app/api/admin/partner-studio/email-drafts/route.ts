import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleAdminPartnerStudioEmailDraftsPost } from "@/cloudflare/edgePartnerStudio";

export async function POST(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminPartnerStudioEmailDraftsPost(req, env, ctx);
}
