import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import {
  handleOrgPartnerKeysGet,
  handleOrgPartnerKeysPost,
} from "@/cloudflare/edgePartnerAndAdminAi";

export async function GET(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleOrgPartnerKeysGet(req, env, ctx);
}

export async function POST(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleOrgPartnerKeysPost(req, env, ctx);
}
