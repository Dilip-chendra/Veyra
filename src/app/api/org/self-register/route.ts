import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handleOrgSelfRegisterConfigGet, handleOrgSelfRegisterPost } from "@/cloudflare/edgePartnerStudio";

export async function GET(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleOrgSelfRegisterConfigGet(req, env, ctx);
}

export async function POST(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleOrgSelfRegisterPost(req, env, ctx);
}
