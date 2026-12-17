import { handleDodoRefundEdgePost } from "../../../../../cloudflare/edgeDodo.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handleDodoRefundEdgePost(req, process.env as any, { waitUntil: () => {} });
}
