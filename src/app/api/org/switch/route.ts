import { z } from "zod";
import {
  createSessionToken,
  getSessionFromRequest,
  setSessionCookie,
} from "../../../../lib/auth.ts";
import { switchActiveOrganization } from "../../../../lib/services/organizationProvisioningService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const switchSchema = z.object({
  orgId: z.string().trim().min(1, "orgId is required"),
});

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) {
      return tenantJsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json();
    const parsed = switchSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.errors[0]?.message || "Invalid organisation switch payload" },
        400
      );
    }

    const result = await switchActiveOrganization({
      orgId: parsed.data.orgId,
      actor: session,
    });

    const refreshedToken = await createSessionToken({
      ...session,
      orgId: result.activeOrgId,
    });
    await setSessionCookie(refreshedToken);

    return tenantJsonResponse({ success: true, ...result }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/org/switch");
  }
}
