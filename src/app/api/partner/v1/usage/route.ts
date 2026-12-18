import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handlePartnerV1UsageGet } from "@/cloudflare/edgePartnerAndAdminAi";

export async function GET(req: NextRequest) {
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1UsageGet(req, env);
}
