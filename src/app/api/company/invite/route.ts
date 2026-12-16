import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { OrganizationService } from "../../../../lib/services/organizationService.ts";
import { AuthorizationError } from "../../../../lib/auth/authorization.ts";
import { resolveTenantContext } from "../../../../lib/services/organizationProvisioningService.ts";
import { hasOrgPermission } from "../../../../lib/services/tenantAccessService.ts";

export async function POST(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return Response.json({ error: "Unauthorized: Please sign in." }, { status: 401 });
  }

  try {
    const resolved = await resolveTenantContext(session, null);
    if (!resolved.organization || !resolved.membership) {
      return Response.json(
        { error: "Forbidden: You must belong to an organization to invite candidates." },
        { status: 403 }
      );
    }
    if (!hasOrgPermission(resolved.membership.orgRole, "org:invite_candidates")) {
      return Response.json(
        { error: "Forbidden: Candidate invitation requires Trainer, Admin, or Owner permission." },
        { status: 403 }
      );
    }
    const orgId = resolved.organization.id;

    const body = await req.json().catch(() => ({}));
    const candidateEmail = typeof body.candidateEmail === "string" ? body.candidateEmail.trim() : "";
    const candidateName = typeof body.candidateName === "string" ? body.candidateName.trim() : "";
    const roleTitle = typeof body.roleTitle === "string" ? body.roleTitle.trim() : "Full Stack Engineer";
    const jobDescriptionId = typeof body.jobDescriptionId === "string" ? body.jobDescriptionId : undefined;
    const durationMinutes = typeof body.durationMinutes === "number" ? body.durationMinutes : 30;

    if (!candidateEmail) {
      return Response.json({ error: "Candidate email is required." }, { status: 400 });
    }

    const result = await OrganizationService.inviteCandidate(orgId, session, {
      candidateEmail,
      candidateName,
      roleTitle,
      jobDescriptionId,
      durationMinutes,
    });

    return Response.json({
      success: true,
      message: `Invitation generated for ${candidateEmail}`,
      ...result,
    });
  } catch (err: any) {
    console.error("[Candidate Invite Error]:", err);
    if (err instanceof AuthorizationError) {
      return Response.json({ error: err.message }, { status: err.statusCode });
    }
    return Response.json(
      { error: err.message || "Failed to invite candidate." },
      { status: 500 }
    );
  }
}
