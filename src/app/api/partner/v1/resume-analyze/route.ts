import { NextRequest } from "next/server";
import { createNodeEdgeBridgeContext } from "@/lib/cloudflare/edgeBridge";
import { handlePartnerV1ResumeAnalyzePost } from "@/cloudflare/edgePartnerAndAdminAi";

export async function POST(req: NextRequest) {
  const { env } = createNodeEdgeBridgeContext();
  return handlePartnerV1ResumeAnalyzePost(req, env);
}
