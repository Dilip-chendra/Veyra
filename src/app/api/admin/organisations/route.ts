import { z } from "zod";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import {
  listAllOrganizationsForFounder,
  updateOrganizationByFounder,
} from "../../../../lib/services/organizationProvisioningService.ts";
import { parseEnabledFeatures } from "../../../../lib/services/tenantAccessService.ts";
import {
  handleTenantRouteError,
  tenantJsonResponse,
} from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const data = await listAllOrganizationsForFounder(session);
    return tenantJsonResponse(data, 200);
  } catch (err) {
    return handleTenantRouteError(err, "GET /api/admin/organisations");
  }
}

const founderOrgPatchSchema = z.object({
  orgId: z.string().trim().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  plan: z.enum(["FREE", "PRO", "ENTERPRISE"]).optional(),
  monthlyInterviewLimit: z.number().int().min(0).max(100000).optional(),
  enabledFeatures: z.array(z.string().trim().max(40)).max(12).optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = founderOrgPatchSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.issues[0]?.message || "Invalid organisation update payload" },
        400
      );
    }

    const updated = await updateOrganizationByFounder({
      actor: session,
      orgId: parsed.data.orgId,
      status: parsed.data.status,
      plan: parsed.data.plan,
      monthlyInterviewLimit: parsed.data.monthlyInterviewLimit,
      enabledFeatures: parsed.data.enabledFeatures
        ? parseEnabledFeatures(parsed.data.enabledFeatures)
        : undefined,
    });

    return tenantJsonResponse({ success: true, organization: updated }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/admin/organisations");
  }
}
