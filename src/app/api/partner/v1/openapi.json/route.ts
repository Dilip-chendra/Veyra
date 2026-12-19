import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handlePartnerV1OpenApiOrPackageGet } from "@/cloudflare/edgePartnerStudio";

export async function GET(req: NextRequest) {
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1OpenApiOrPackageGet(req, env, "openapi");
}
