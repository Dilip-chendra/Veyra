import { handleBillingInvoicesEdgeGet } from "../../../../cloudflare/edgeDodo.ts";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return handleBillingInvoicesEdgeGet(req, process.env as any, { waitUntil: () => {} });
}
