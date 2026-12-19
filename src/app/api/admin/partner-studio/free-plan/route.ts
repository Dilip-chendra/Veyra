import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleAdminPartnerStudioFreePlanGetOrPatch } from "@/cloudflare/edgePartnerStudio";

export async function GET(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminPartnerStudioFreePlanGetOrPatch(req, env, ctx);
}

export async function PATCH(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminPartnerStudioFreePlanGetOrPatch(req, env, ctx);
}
