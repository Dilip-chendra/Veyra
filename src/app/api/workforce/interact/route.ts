import { NextRequest } from "next/server";
import { handleWorkforceInteractPost } from "@/cloudflare/edgeWorkforceStudio";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return handleWorkforceInteractPost(req, process.env as Record<string, string | undefined>, { waitUntil: () => {} }, createPrismaSqlAdapter());
}
