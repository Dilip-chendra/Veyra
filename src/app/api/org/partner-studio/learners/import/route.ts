import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleOrgCohortsAndCsvPost } from "@/cloudflare/edgePartnerStudio";

export async function POST(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleOrgCohortsAndCsvPost(req, env, ctx, "learners-import");
}
