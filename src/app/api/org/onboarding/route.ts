import { z } from "zod";
import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import {
  buildPrismaTenantStore,
  resolveTenantContext,
} from "../../../../lib/services/organizationProvisioningService.ts";
import { hasOrgPermission } from "../../../../lib/services/tenantAccessService.ts";
import {
  handleTenantRouteError,
  tenantJsonResponse,
} from "../../../../lib/services/tenantHttpHelpers.ts";
import { recordServerMilestoneSafe } from "../../../../lib/services/siteAnalyticsService.ts";

export const runtime = "nodejs";

const ALLOWED_SKIPPABLE_STEPS = new Set([
  "upload_logo",
  "select_colors",
  "preview_portal",
  "invite_team",
  "complete_first_assessment",
]);

const onboardingSchema = z.object({
  orgId: z.string().trim().min(1),
  skipStep: z.string().trim().max(48).optional(),
  unskipStep: z.string().trim().max(48).optional(),
  markSetupCompleted: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromRequest(req as any);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json();
    const parsed = onboardingSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse(
        { error: parsed.error.issues[0]?.message || "Invalid onboarding payload" },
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
      return tenantJsonResponse({ error: "Organisation not found" }, 404);
    }
    if (!hasOrgPermission(membership.orgRole, "org:manage_branding")) {
      return tenantJsonResponse(
        { error: "Forbidden: Organisation onboarding configuration requires Admin or Owner role." },
        403
      );
    }

    const row = await db.organization.findUnique({
      where: { id: organization.id },
      select: { setupSkippedStepsJson: true },
    });

    let skipped: string[] = [];
    try {
      const arr = JSON.parse(row?.setupSkippedStepsJson || "[]");
      if (Array.isArray(arr)) skipped = arr.map(String);
    } catch {}
    const skippedSet = new Set(skipped);

    if (parsed.data.skipStep && ALLOWED_SKIPPABLE_STEPS.has(parsed.data.skipStep)) {
      skippedSet.add(parsed.data.skipStep);
    }
    if (parsed.data.unskipStep) {
      skippedSet.delete(parsed.data.unskipStep);
    }

    const nextSkipped = Array.from(skippedSet);
    await db.organization.update({
      where: { id: organization.id },
      data: { setupSkippedStepsJson: JSON.stringify(nextSkipped) },
    });

    if (parsed.data.markSetupCompleted) {
      recordServerMilestoneSafe("organisation_setup_completed").catch(() => null);
    }

    return tenantJsonResponse({ success: true, skippedSteps: nextSkipped }, 200);
  } catch (err) {
    return handleTenantRouteError(err, "PATCH /api/org/onboarding");
  }
}
