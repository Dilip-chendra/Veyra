import { NextRequest } from "next/server";
import { handleWorkforceRunPost } from "@/cloudflare/edgeWorkforceStudio";
import { createPrismaSqlAdapter } from "@/lib/dbPrismaEdgeAdapter";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return handleWorkforceRunPost(req, process.env as Record<string, string | undefined>, { waitUntil: () => {} }, createPrismaSqlAdapter());
}
