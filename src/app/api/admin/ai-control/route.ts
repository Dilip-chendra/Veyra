import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import {
  handleAdminAiControlGet,
  handleAdminAiControlPatch,
} from "@/cloudflare/edgePartnerAndAdminAi";

export async function GET(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminAiControlGet(req, env, ctx);
}

export async function PATCH(req: NextRequest) {
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handleAdminAiControlPatch(req, env, ctx);
}
