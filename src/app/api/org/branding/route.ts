import { z } from "zod";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { updateOrganizationBranding } from "../../../../lib/services/organizationProvisioningService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const brandingSchema = z.object({
  orgId: z.string().trim().min(1),
  displayName: z.string().trim().max(80).nullable().optional(),
  logoUrl: z.string().trim().max(2_900_000).nullable().optional(),
  primaryColor: z.string().trim().max(24).nullable().optional(),
  secondaryColor: z.string().trim().max(24).nullable().optional(),
  aiInterviewerName: z.string().trim().max(60).nullable().optional(),
  welcomeMessage: z.string().trim().max(320).nullable().optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = brandingSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.errors[0]?.message || "Invalid branding payload" },
        400
      );
    }

    const updated = await updateOrganizationBranding({
      orgId: parsed.data.orgId,
      brand: {
        displayName: parsed.data.displayName,
        logoUrl: parsed.data.logoUrl,
        primaryColor: parsed.data.primaryColor,
        secondaryColor: parsed.data.secondaryColor,
        aiInterviewerName: parsed.data.aiInterviewerName,
        welcomeMessage: parsed.data.welcomeMessage,
      },
      actor: session,
    });

    return tenantJsonResponse({ success: true, organization: updated }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/org/branding");
  }
}
