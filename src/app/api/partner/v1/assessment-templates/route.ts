import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handlePartnerV1AssessmentTemplates } from "@/cloudflare/edgePartnerStudio";

export async function GET(req: NextRequest) {
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1AssessmentTemplates(req, env);
}

export async function POST(req: NextRequest) {
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1AssessmentTemplates(req, env);
}
