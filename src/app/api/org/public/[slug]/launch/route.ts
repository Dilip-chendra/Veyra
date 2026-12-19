import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handlePublicPortalLaunch } from "@/cloudflare/edgePartnerStudio";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handlePublicPortalLaunch(slug, req, env, ctx);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const { env, ctx } = createNodeEdgeBridgeContext();
  return handlePublicPortalLaunch(slug, req, env, ctx);
}
