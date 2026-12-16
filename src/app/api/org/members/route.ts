import { z } from "zod";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import {
  buildPrismaTenantStore,
  resolveTenantContext,
  updateOrganizationMember,
} from "../../../../lib/services/organizationProvisioningService.ts";
import { hasOrgPermission } from "../../../../lib/services/tenantAccessService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const patchMemberSchema = z.object({
  orgId: z.string().trim().min(1),
  targetUserId: z.string().trim().min(1),
  orgRole: z.enum(["ORG_OWNER", "ORG_ADMIN", "TRAINER_RECRUITER", "STUDENT_CANDIDATE"]),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
});

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) {
      return tenantJsonResponse({ error: "Unauthorized" }, 401);
    }

    const url = new URL(req.url);
    const store = buildPrismaTenantStore();
    const { organization, membership } = await resolveTenantContext(
      session,
      url.searchParams.get("orgId"),
      store
    );
    if (!organization || !membership) {
      return tenantJsonResponse({ error: "Organisation membership not found" }, 404);
    }
    if (!hasOrgPermission(membership.orgRole, "org:view_members")) {
      return tenantJsonResponse({ error: "Forbidden: Insufficient organisation role" }, 403);
    }

    const members = await store.listOrganizationMembers(organization.id);
    return tenantJsonResponse({ orgId: organization.id, members }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "GET /api/org/members");
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) {
      return tenantJsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json();
    const parsed = patchMemberSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.errors[0]?.message || "Invalid member update payload" },
        400
      );
    }

    const member = await updateOrganizationMember({
      orgId: parsed.data.orgId,
      targetUserId: parsed.data.targetUserId,
      orgRole: parsed.data.orgRole,
      status: parsed.data.status,
      actor: session,
    });
    return tenantJsonResponse({ success: true, member }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/org/members");
  }
}
