import { z } from "zod";
import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import {
  buildPrismaTenantStore,
  inviteOrganizationMember,
  resolveTenantContext,
  revokeOrganizationInvitation,
} from "../../../../lib/services/organizationProvisioningService.ts";
import { hasOrgPermission } from "../../../../lib/services/tenantAccessService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const createInviteSchema = z.object({
  orgId: z.string().trim().min(1),
  email: z.string().trim().email(),
  orgRole: z
    .enum(["ORG_OWNER", "ORG_ADMIN", "TRAINER_RECRUITER", "STUDENT_CANDIDATE"])
    .default("STUDENT_CANDIDATE"),
  expiresInHours: z.number().int().min(1).max(336).optional(),
});

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const url = new URL(req.url);
    const store = buildPrismaTenantStore();
    const { organization, membership } = await resolveTenantContext(
      session,
      url.searchParams.get("orgId"),
      store
    );
    if (!organization || !membership) {
      return tenantJsonResponse({ error: "Organisation not found" }, 404);
    }
    if (!hasOrgPermission(membership.orgRole, "org:view_invitations")) {
      return tenantJsonResponse({ error: "Forbidden" }, 403);
    }
    const invitations = await store.listOrganizationInvitations(organization.id);
    return tenantJsonResponse({ orgId: organization.id, invitations }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "GET /api/org/invitations");
  }
}

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = createInviteSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.issues[0]?.message || "Invalid invitation payload" },
        400
      );
    }

    const result = await inviteOrganizationMember({
      orgId: parsed.data.orgId,
      email: parsed.data.email,
      orgRole: parsed.data.orgRole,
      expiresInHours: parsed.data.expiresInHours,
      actor: session,
    });

    const origin = new URL(req.url).origin;
    return tenantJsonResponse(
      {
        success: true,
        invitation: {
          id: result.invitation.id,
          email: result.invitation.email,
          orgRole: result.invitation.orgRole,
          expiresAt: result.invitation.expiresAt,
        },
        inviteUrl: `${origin}/org?inviteToken=${encodeURIComponent(result.inviteToken)}`,
      },
      201
    );
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/org/invitations");
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const url = new URL(req.url);
    const orgId = url.searchParams.get("orgId") || "";
    const invitationId = url.searchParams.get("invitationId") || "";
    if (!orgId || !invitationId) {
      return tenantJsonResponse({ error: "orgId and invitationId are required" }, 400);
    }

    const revoked = await revokeOrganizationInvitation({
      orgId,
      invitationId,
      actor: session,
    });
    return tenantJsonResponse({ success: true, invitationId: revoked.id }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "DELETE /api/org/invitations");
  }
}

const resendSchema = z.object({
  orgId: z.string().trim().min(1),
  invitationId: z.string().trim().min(1),
});

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = resendSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse({ error: "orgId and invitationId required" }, 400);
    }

    const store = buildPrismaTenantStore();
    const { organization, membership } = await resolveTenantContext(
      session,
      parsed.data.orgId,
      store
    );
    if (!organization || !membership) {
      return tenantJsonResponse({ error: "Forbidden" }, 403);
    }
    if (
      !hasOrgPermission(membership.orgRole, "org:manage_invitations") &&
      !hasOrgPermission(membership.orgRole, "org:invite_candidates")
    ) {
      return tenantJsonResponse({ error: "Forbidden" }, 403);
    }

    const existing = await db.organizationInvitation.findUnique({
      where: { id: parsed.data.invitationId },
    });
    if (!existing || existing.orgId !== organization.id) {
      return tenantJsonResponse({ error: "Invitation not found" }, 404);
    }
    if (existing.acceptedAt || existing.revokedAt) {
      return tenantJsonResponse({ error: "Cannot resend accepted or revoked invitation." }, 409);
    }

    const updated = await db.organizationInvitation.update({
      where: { id: existing.id },
      data: {
        expiresAt: new Date(Date.now() + 72 * 3600 * 1000),
        resentCount: { increment: 1 },
        lastSentAt: new Date(),
      },
    });

    await store.writeAuditEvent({
      userId: session.userId,
      orgId: organization.id,
      eventType: "ORG_INVITATION_RESENT",
      details: { invitationId: updated.id, resentCount: updated.resentCount },
    });

    return tenantJsonResponse(
      {
        success: true,
        invitation: {
          id: updated.id,
          email: updated.email,
          expiresAt: updated.expiresAt,
          resentCount: updated.resentCount,
        },
      },
      200
    );
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/org/invitations");
  }
}
