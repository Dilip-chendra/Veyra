import { NextRequest } from "next/server";
import { db } from "../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { resolveFeatureControls } from "../../../../lib/config/featureControls.ts";
import {
  ORGANISATION_PLAN_ALLOWANCES,
  resolveCatalogueForEnvironment,
} from "../../../../lib/services/billingCatalogueService.ts";
import { tenantJsonResponse, handleTenantRouteError } from "../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const hostname = req.headers.get("host") || req.nextUrl?.hostname || "";
    const controls = resolveFeatureControls({ hostname });

    const [orders, subscription, entitlements, orgMemberships] = await Promise.all([
      db.paymentOrder.findMany({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 25,
        select: {
          id: true,
          razorpayOrderId: true,
          amount: true,
          currency: true,
          status: true,
          purpose: true,
          productId: true,
          credits: true,
          paidAt: true,
          createdAt: true,
        },
      }),
      db.subscription.findFirst({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
      }),
      db.interviewEntitlement.findMany({
        where: { userId: session.userId },
        select: { source: true, status: true },
      }),
      db.organizationMember.findMany({
        where: { userId: session.userId, status: "ACTIVE" },
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              slug: true,
              plan: true,
              monthlyInterviewLimit: true,
              billingAgreements: { orderBy: { createdAt: "desc" }, take: 10 },
            },
          },
        },
      }),
    ]);

    const sandboxSessions = controls.dodoSandboxPreview
      ? await db.globalCheckoutSession
          .findMany({
            where: { userId: session.userId, mode: "TEST" },
            orderBy: { createdAt: "desc" },
            take: 15,
          })
          .catch(() => [])
      : [];

    const billingOrgs = orgMemberships
      .filter((m) => m.orgRole === "ORG_OWNER" || m.orgRole === "ORG_ADMIN")
      .map((m) => ({
        orgId: m.organization.id,
        orgName: m.organization.name,
        slug: m.organization.slug,
        plan: m.organization.plan,
        monthlyInterviewLimit: m.organization.monthlyInterviewLimit,
        allowanceSpec:
          ORGANISATION_PLAN_ALLOWANCES[
            (m.organization.plan as keyof typeof ORGANISATION_PLAN_ALLOWANCES) || "FREE"
          ] || ORGANISATION_PLAN_ALLOWANCES.FREE,
        billingAgreements: m.organization.billingAgreements,
      }));

    return tenantJsonResponse({
      success: true,
      featureControls: controls,
      catalogue: resolveCatalogueForEnvironment(controls.unapprovedInternationalPricing),
      individualBilling: {
        activeSubscription: subscription,
        razorpayOrders: orders,
        entitlementCounts: {
          available: entitlements.filter((e) => e.status === "AVAILABLE").length,
          consumed: entitlements.filter((e) => e.status === "CONSUMED").length,
        },
      },
      organisationBilling: billingOrgs,
      sandboxPreviewSessions: sandboxSessions,
    });
  } catch (error) {
    return handleTenantRouteError(error, "billing-overview");
  }
}
