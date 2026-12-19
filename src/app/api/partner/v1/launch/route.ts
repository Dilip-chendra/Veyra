import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handlePartnerV1AssessmentsOrLaunch } from "@/cloudflare/edgePartnerStudio";

export async function POST(req: NextRequest) {
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1AssessmentsOrLaunch(req, env, "launch");
}
