import { z } from "zod";
import { getSessionFromRequest } from "../../../../../../lib/auth.ts";
import { decideOrganizationRequest } from "../../../../../../lib/services/organizationProvisioningService.ts";
import type { OrgFeatureKey } from "../../../../../../lib/services/tenantAccessService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  note: z.string().trim().max(500).optional(),
  plan: z.string().trim().max(32).optional(),
  monthlyInterviewLimit: z.number().int().min(10).max(100000).optional(),
  enabledFeatures: z.array(z.string().trim().max(40)).max(16).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const { id } = await context.params;
    const body = await req.json();
    const parsed = decisionSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.issues[0]?.message || "Invalid approval decision payload" },
        400
      );
    }

    const result = await decideOrganizationRequest({
      requestId: id,
      decision: parsed.data.decision,
      actor: session,
      note: parsed.data.note,
      plan: parsed.data.plan,
      monthlyInterviewLimit: parsed.data.monthlyInterviewLimit,
      enabledFeatures: parsed.data.enabledFeatures as OrgFeatureKey[] | undefined,
    });

    return tenantJsonResponse({ success: true, ...result }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/admin/org-requests/[id]/decision");
  }
}
