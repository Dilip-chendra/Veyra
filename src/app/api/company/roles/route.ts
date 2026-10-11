import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { OrganizationService } from "../../../../lib/services/organizationService.ts";

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
  }

  try {
    // 1. Resolve user's active organization ID
    let orgId = session.orgId;
    let userRole = session.role;

    if (!orgId) {
      // Check database directly in case org was created during this session
      const dbUser = await db.user.findUnique({
        where: { id: session.userId },
        select: { orgId: true, role: true },
      });
      if (dbUser?.orgId) {
        orgId = dbUser.orgId;
        userRole = dbUser.role as any;
      }
    }

    // If user does not belong to any organization, return empty tenant state
    // NEVER fall back to global querying where: {}
    if (!orgId) {
      return Response.json({
        organization: null,
        userRole: userRole || "CANDIDATE",
        roles: [],
        candidates: [],
        requiresSetup: true,
      });
    }

    // 2. Load organization details
    const org = await db.organization.findUnique({
      where: { id: orgId },
      select: { id: true, name: true, slug: true, plan: true },
    });

    if (!org) {
      return Response.json({
        organization: null,
        userRole: userRole || "CANDIDATE",
        roles: [],
        candidates: [],
        requiresSetup: true,
      });
    }

    // 3. Query role requisitions strictly scoped to this organization
    const roles = await OrganizationService.getRoleRequisitions(orgId);

    // 4. Query candidate pipeline strictly scoped to this organization
    const candidates = await OrganizationService.getCandidatePipeline(orgId);

    return Response.json({
      organization: org,
      userRole: userRole === "ADMIN" ? "ADMIN" : userRole === "CANDIDATE" ? "RECRUITER" : userRole,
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
