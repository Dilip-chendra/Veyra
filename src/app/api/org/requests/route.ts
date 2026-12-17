import { z } from "zod";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { submitOrganizationRequest } from "../../../../lib/services/organizationProvisioningService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const requestedBrandSchema = z
  .object({
    displayName: z.string().trim().max(80).nullable().optional(),
    primaryColor: z.string().trim().max(24).nullable().optional(),
    secondaryColor: z.string().trim().max(24).nullable().optional(),
    aiInterviewerName: z.string().trim().max(60).nullable().optional(),
    welcomeMessage: z.string().trim().max(320).nullable().optional(),
  })
  .optional();

const orgRequestSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  organizationType: z.string().trim().max(80).optional(),
  teamSize: z.string().trim().max(60).optional(),
  message: z.string().trim().max(2000).optional(),
  requestedSlug: z.string().trim().max(60).optional(),
  requestedFeatures: z.array(z.string().trim().max(40)).max(10).optional(),
  requestedBrand: requestedBrandSchema,
});

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = orgRequestSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.issues[0]?.message || "Invalid organisation request" },
        400
      );
    }

    const created = await submitOrganizationRequest({
      applicantUserId: session.userId,
      requesterName: session.name,
      requesterEmail: session.email,
      organizationName: parsed.data.organizationName,
      organizationType: parsed.data.organizationType,
      teamSize: parsed.data.teamSize,
      message: parsed.data.message,
      requestedSlug: parsed.data.requestedSlug,
      requestedFeatures: parsed.data.requestedFeatures,
      requestedBrand: parsed.data.requestedBrand,
    });

    return tenantJsonResponse(
      {
        success: true,
        deduplicated: created.deduplicated,
        request: created.request,
      },
      created.deduplicated ? 200 : 201
    );
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/org/requests");
  }
}
