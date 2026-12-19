import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleAdminPartnerStudioTemplatesPost } from "@/cloudflare/edgePartnerStudio";

export async function POST(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminPartnerStudioTemplatesPost(req, env, ctx);
}
