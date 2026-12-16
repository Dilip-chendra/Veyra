import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { buildPrismaTenantStore } from "../../../../lib/services/organizationProvisioningService.ts";
import { isFounderActor } from "../../../../lib/services/tenantAccessService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);
    if (!isFounderActor(session)) {
      return tenantJsonResponse(
        { error: "Forbidden: Founder access required to view organisation approvals." },
        403
      );
    }

    const url = new URL(req.url);
    const status = url.searchParams.get("status") || undefined;
    const store = buildPrismaTenantStore();
    const requests = await store.listOrganizationRequests(status);
    return tenantJsonResponse({ requests }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "GET /api/admin/org-requests");
  }
}
