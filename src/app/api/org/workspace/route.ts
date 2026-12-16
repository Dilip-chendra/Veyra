import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { getOrganizationWorkspaceSnapshot } from "../../../../lib/services/organizationProvisioningService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) {
      return tenantJsonResponse({ error: "Unauthorized" }, 401);
    }

    const url = new URL(req.url);
    const requestedOrgId = url.searchParams.get("orgId");
    const snapshot = await getOrganizationWorkspaceSnapshot({
      actor: session,
      requestedOrgId,
    });
    return tenantJsonResponse(snapshot, 200);
  } catch (err) {
    return handleTenantRouteError(err, "GET /api/org/workspace");
  }
}
