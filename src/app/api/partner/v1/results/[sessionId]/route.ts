import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handlePartnerV1ResultsGet } from "@/cloudflare/edgePartnerStudio";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await context.params;
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1ResultsGet(req, env, sessionId);
}
