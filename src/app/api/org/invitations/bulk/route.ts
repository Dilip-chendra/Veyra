import crypto from "crypto";
import { z } from "zod";
import { db } from "../../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../../lib/auth.ts";
import {
  buildPrismaTenantStore,
  generateRawInviteToken,
  hashInviteToken,
  resolveTenantContext,
} from "../../../../../lib/services/organizationProvisioningService.ts";
import { MAX_BULK_INVITE_BATCH } from "../../../../../lib/services/bulkInvitationService.ts";
import {
  hasOrgPermission,
  isFounderActor,
  normalizeOrgRole,
  type OrgRole,
} from "../../../../../lib/services/tenantAccessService.ts";
import {
  handleTenantRouteError,
  tenantJsonResponse,
} from "../../../../../lib/services/tenantHttpHelpers.ts";
import { recordServerMilestoneSafe } from "../../../../../lib/services/siteAnalyticsService.ts";

export const runtime = "nodejs";

const bulkInviteSchema = z.object({
  orgId: z.string().trim().min(1),
  expiresInHours: z.number().int().min(1).max(336).optional(),
  cohortGroup: z.string().trim().max(64).nullable().optional(),
  items: z
    .array(
      z.object({
        email: z.string().trim().email().max(160),
        orgRole: z
          .enum(["ORG_OWNER", "ORG_ADMIN", "TRAINER_RECRUITER", "STUDENT_CANDIDATE"])
          .default("STUDENT_CANDIDATE"),
        cohortGroup: z.string().trim().max(64).nullable().optional(),
      })
    )
    .min(1)
    .max(MAX_BULK_INVITE_BATCH),
});

export async function POST(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = bulkInviteSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.errors[0]?.message || "Invalid bulk invitation payload" },
        400
      );
    }

    const store = buildPrismaTenantStore();
    const { organization, membership } = await resolveTenantContext(
      session,
      parsed.data.orgId,
      store
    );
    if (!organization || !membership) {
      return tenantJsonResponse({ error: "Forbidden: Active organisation membership required." }, 403);
    }

    const canManageAll = hasOrgPermission(membership.orgRole, "org:manage_invitations");
    const canInviteCandidates = hasOrgPermission(membership.orgRole, "org:invite_candidates");
    if (!canManageAll && !canInviteCandidates) {
      return tenantJsonResponse(
        { error: "Forbidden: You do not have permission to send organisation invitations." },
        403
      );
    }

    // Bounded hourly rate limit per org (max 60 invitations per rolling hour)
    const oneHourAgo = new Date(Date.now() - 3600 * 1000);
    const recentCount = await db.organizationInvitation.count({
      where: {
        orgId: organization.id,
        createdAt: { gte: oneHourAgo },
      },
    });
    if (recentCount + parsed.data.items.length > 60) {
      return tenantJsonResponse(
        {
          error: `Hourly invitation quota limit reached (${recentCount}/60 sent in the past hour). Wait briefly or split batches.`,
        },
        429
      );
    }

    const [existingMembers, existingInvites] = await Promise.all([
      db.organizationMember.findMany({
        where: { orgId: organization.id, status: "ACTIVE" },
        include: { user: { select: { email: true } } },
      }),
      db.organizationInvitation.findMany({
        where: {
          orgId: organization.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        select: { email: true },
      }),
    ]);

    const existingMemberEmails = new Set(
      existingMembers.map((m) => m.user.email.toLowerCase().trim())
    );
    const pendingEmails = new Set(existingInvites.map((i) => i.email.toLowerCase().trim()));

    const seenInPayload = new Set<string>();
    const origin = new URL(req.url).origin;
    const hours = parsed.data.expiresInHours ?? 72;
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000);

    const created: Array<{
      id: string;
      email: string;
      orgRole: OrgRole;
      cohortGroup: string | null;
      inviteUrl: string;
    }> = [];
    const skipped: Array<{ email: string; reason: string }> = [];

    for (const row of parsed.data.items) {
      const email = row.email.toLowerCase().trim();
      const targetRole = normalizeOrgRole(row.orgRole);
      const cohortGroup =
        row.cohortGroup?.trim() || parsed.data.cohortGroup?.trim() || null;

      if (!canManageAll && targetRole !== "STUDENT_CANDIDATE") {
        skipped.push({ email, reason: "Your role can only invite candidates/students" });
        continue;
      }
      if (
        targetRole === "ORG_OWNER" &&
        membership.orgRole !== "ORG_OWNER" &&
        !isFounderActor(session)
      ) {
        skipped.push({ email, reason: "Only Organisation Owners can invite Owners" });
        continue;
      }
      if (seenInPayload.has(email)) {
        skipped.push({ email, reason: "Duplicate email in batch" });
        continue;
      }
      seenInPayload.add(email);

      if (existingMemberEmails.has(email)) {
        skipped.push({ email, reason: "Already an active organisation member" });
        continue;
      }
      if (pendingEmails.has(email)) {
        skipped.push({ email, reason: "Pending invitation already exists" });
        continue;
      }

      const rawToken = generateRawInviteToken();
      const tokenHash = hashInviteToken(rawToken);
      const inv = await db.organizationInvitation.create({
        data: {
          orgId: organization.id,
          email,
          orgRole: targetRole,
          tokenHash,
          invitedByUserId: session.userId,
          expiresAt,
          cohortGroup,
          lastSentAt: new Date(),
        },
      });
      created.push({
        id: inv.id,
        email: inv.email,
        orgRole: targetRole,
        cohortGroup: inv.cohortGroup ?? null,
        inviteUrl: `${origin}/p/${organization.slug}?inviteToken=${encodeURIComponent(rawToken)}`,
      });
    }

    if (created.length > 0) {
      await store.writeAuditEvent({
        userId: session.userId,
        orgId: organization.id,
        eventType: "ORG_BULK_INVITED",
        details: { count: created.length, skipped: skipped.length, cohortGroup: parsed.data.cohortGroup ?? null },
      });
      if (existingInvites.length === 0 && created.some((c) => c.orgRole === "STUDENT_CANDIDATE")) {
        recordServerMilestoneSafe("first_candidate_invited").catch(() => null);
      }
    }

    return tenantJsonResponse(
      {
        success: true,
        createdCount: created.length,
        skippedCount: skipped.length,
        created,
        skipped,
        emailDeliveryMode:
          process.env.SYNTHETIC_TEST_SKIP_EMAIL === "true"
            ? "TEST_SIMULATED_LINKS"
            : "LINK_AND_INVITE_READY",
      },
      created.length > 0 ? 201 : 200
    );
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/org/invitations/bulk");
  }
}
