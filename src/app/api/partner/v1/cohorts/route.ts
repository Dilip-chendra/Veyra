import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handlePartnerV1Cohorts } from "@/cloudflare/edgePartnerStudio";

export async function GET(req: NextRequest) {
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1Cohorts(req, env);
}

export async function POST(req: NextRequest) {
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1Cohorts(req, env);
}
