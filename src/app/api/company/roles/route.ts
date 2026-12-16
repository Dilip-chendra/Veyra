import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { AuthorizationError } from "../../../../lib/auth/authorization.ts";
import { OrganizationService } from "../../../../lib/services/organizationService.ts";
import {
  isInterviewAssignedToTrainer,
  resolveTenantContext,
} from "../../../../lib/services/organizationProvisioningService.ts";
import { hasOrgPermission } from "../../../../lib/services/tenantAccessService.ts";

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
  }

  try {
    const resolved = await resolveTenantContext(session, null);
    if (!resolved.organization || !resolved.membership) {
      return Response.json({
        organization: null,
        userRole: session.role || "CANDIDATE",
        roles: [],
        candidates: [],
        requiresSetup: true,
      });
    }

    const orgRole = resolved.membership.orgRole;
    if (!hasOrgPermission(orgRole, "org:create_requisitions")) {
      return Response.json(
        { error: "Forbidden: Employer or Trainer access required." },
        { status: 403 }
      );
    }

    const org = {
      id: resolved.organization.id,
      name: resolved.organization.name,
      slug: resolved.organization.slug,
      plan: resolved.organization.plan,
    };

    const roles = await OrganizationService.getRoleRequisitions(org.id);
    const allCandidates = await OrganizationService.getCandidatePipeline(org.id);
    const canViewAll = hasOrgPermission(orgRole, "org:view_all_interviews");
    const candidates = canViewAll
      ? allCandidates
      : allCandidates.filter((c: any) =>
          isInterviewAssignedToTrainer({ userId: c.userId, blueprint: c.blueprint }, session.userId)
        );

    return Response.json({
      organization: org,
      userRole: orgRole,
      roles,
      candidates,
      requiresSetup: false,
    });
  } catch (err: any) {
    console.error("[Company Roles GET Error]:", err);
    return Response.json(
      { error: err.message || "Failed to fetch organization data" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
  }

  try {
    // Resolve organization
    let orgId = session.orgId;
    if (!orgId) {
      const dbUser = await db.user.findUnique({
        where: { id: session.userId },
        select: { orgId: true },
      });
      orgId = dbUser?.orgId || null;
    }

    if (!orgId) {
      return Response.json(
        { error: "Forbidden: You must create or join an organization before opening role requisitions." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const createdRole = await OrganizationService.createRoleRequisition(orgId, session.userId, body);

    return Response.json({ success: true, role: createdRole });
  } catch (err: any) {
    console.error("[Company Roles POST Error]:", err);
    return Response.json(
      { error: err.message || "Failed to create role requisition" },
      { status: err.statusCode || 500 }
    );
  }
}
