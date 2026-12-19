import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleOrgResumeAnalyticsGet } from "@/cloudflare/edgePartnerAndAdminAi";

export async function GET(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleOrgResumeAnalyticsGet(req, env, ctx);
}
