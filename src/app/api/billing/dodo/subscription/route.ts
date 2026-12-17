import { handleDodoSubscriptionEdgePost } from "../../../../../cloudflare/edgeDodo.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return handleDodoSubscriptionEdgePost(req, process.env as any, { waitUntil: () => {} });
}
