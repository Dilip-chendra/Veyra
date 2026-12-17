import { z } from "zod";
import {
  createSessionToken,
  getSessionFromRequest,
  setSessionCookie,
} from "../../../../../lib/auth.ts";
import { acceptOrganizationInvitation } from "../../../../../lib/services/organizationProvisioningService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const acceptSchema = z.object({
  token: z.string().trim().min(8, "Invitation token is required"),
});

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = acceptSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.issues[0]?.message || "Invalid invitation acceptance request" },
        400
      );
    }

    const accepted = await acceptOrganizationInvitation({
      token: parsed.data.token,
      actor: session,
    });

    const refreshed = await createSessionToken({
      ...session,
      orgId: accepted.organization.id,
    });
    await setSessionCookie(refreshed);

    return tenantJsonResponse(
      {
        success: true,
        orgId: accepted.organization.id,
        organizationName: accepted.organization.displayName || accepted.organization.name,
        orgRole: accepted.membership.orgRole,
      },
      200
    );
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/org/invitations/accept");
  }
}
