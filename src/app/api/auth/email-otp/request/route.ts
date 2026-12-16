import { handleEmailOtpRequest } from "@/cloudflare/edgeAuth";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export async function POST(req: Request) {
  return handleEmailOtpRequest(req, {}, createPrismaSqlAdapter());
}
