import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleAdminPartnerStudioLifecyclePatch } from "@/cloudflare/edgePartnerStudio";

export async function PATCH(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminPartnerStudioLifecyclePatch(req, env, ctx);
}
