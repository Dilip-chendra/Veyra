import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleAdminPartnerStudioOverviewGet } from "@/cloudflare/edgePartnerStudio";

export async function GET(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminPartnerStudioOverviewGet(req, env, ctx);
}
