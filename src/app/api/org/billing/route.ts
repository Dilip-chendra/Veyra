import { NextRequest } from "next/server";
import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { resolveFeatureControls } from "../../../../lib/config/featureControls.ts";
import { ORGANISATION_PLAN_ALLOWANCES } from "../../../../lib/services/billingCatalogueService.ts";
import {
  buildPrismaTenantStore,
  resolveTenantContext,
} from "../../../../lib/services/organizationProvisioningService.ts";
import { getCurrentMonthKey, hasOrgPermission } from "../../../../lib/services/tenantAccessService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const requestedOrgId = req.nextUrl.searchParams.get("orgId");
    const store = buildPrismaTenantStore();
    const { organization, membership } = await resolveTenantContext(session, requestedOrgId, store);

    if (!organization || !membership) {
      return tenantJsonResponse({ error: "Forbidden: Organisation access denied." }, 403);
    }
    if (!hasOrgPermission(membership.orgRole, "org:manage_billing")) {
      return tenantJsonResponse(
        { error: "Forbidden: Billing details require Owner or Admin access." },
        403
      );
    }

    const hostname = req.headers.get("host") || req.nextUrl?.hostname || "";
    const controls = resolveFeatureControls({ hostname });
    const monthKey = getCurrentMonthKey();

    const [agreements, monthlyUsage] = await Promise.all([
      db.billingAgreement.findMany({
        where: { orgId: organization.id },
        orderBy: { createdAt: "desc" },
      }),
      db.organizationUsageMonthly.findMany({
        where: { orgId: organization.id },
        orderBy: { monthKey: "desc" },
        take: 6,
      }),
    ]);

    const currentUsage = monthlyUsage.find((m) => m.monthKey === monthKey) || {
      monthKey,
      interviewsCreated: 0,
      interviewsCompleted: 0,
      activeMembersCount: 0,
      voiceSeconds: 0,
    };
    const monthlyLimit = Number(organization.monthlyInterviewLimit || 50);

    const sandboxSessions = controls.dodoSandboxPreview
      ? await db.globalCheckoutSession
          .findMany({
            where: { orgId: organization.id, mode: "TEST" },
            orderBy: { createdAt: "desc" },
            take: 15,
          })
          .catch(() => [])
      : [];

    return tenantJsonResponse({
      success: true,
      orgId: organization.id,
      plan: organization.plan,
      allowanceSpec:
        ORGANISATION_PLAN_ALLOWANCES[
          (organization.plan as keyof typeof ORGANISATION_PLAN_ALLOWANCES) || "FREE"
        ] || ORGANISATION_PLAN_ALLOWANCES.FREE,
      quota: {
        monthKey,
        monthlyLimit,
        used: currentUsage.interviewsCreated,
        remaining: Math.max(0, monthlyLimit - Number(currentUsage.interviewsCreated || 0)),
      },
      billingAgreements: agreements,
      usageHistory: monthlyUsage,
      sandboxPreviewSessions: sandboxSessions,
    });
  } catch (error) {
    return handleTenantRouteError(error, "org-billing");
  }
}
