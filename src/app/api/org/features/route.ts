import { z } from "zod";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { updateOrganizationFeatures } from "../../../../lib/services/organizationProvisioningService.ts";
import type { OrgFeatureKey, OrganizationStatus } from "../../../../lib/services/tenantAccessService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const featuresSchema = z.object({
  orgId: z.string().trim().min(1).max(64),
  enabledFeatures: z.array(z.string().trim().max(40)).min(1).max(16),
  monthlyInterviewLimit: z.number().int().min(1).max(100000).optional(),
  plan: z.string().trim().max(32).optional(),
  status: z.enum(["PENDING_APPROVAL", "ACTIVE", "SUSPENDED", "REJECTED"]).optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = featuresSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.errors[0]?.message || "Invalid feature configuration payload" },
        400
      );
    }

    const updated = await updateOrganizationFeatures({
      orgId: parsed.data.orgId,
      enabledFeatures: parsed.data.enabledFeatures as OrgFeatureKey[],
      monthlyInterviewLimit: parsed.data.monthlyInterviewLimit,
      plan: parsed.data.plan,
      status: parsed.data.status as OrganizationStatus | undefined,
      actor: session,
    });

    return tenantJsonResponse({ success: true, organization: updated }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/org/features");
  }
}
