import crypto from "crypto";
import { z } from "zod";
import { NextRequest } from "next/server";
import { db } from "../../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../../lib/auth.ts";
import {
  findGlobalPlan,
  isDodoLiveChargePermitted,
  resolveDodoRuntimePolicy,
} from "../../../../../lib/services/dodoPaymentsService.ts";
import {
  buildPrismaTenantStore,
  resolveTenantContext,
} from "../../../../../lib/services/organizationProvisioningService.ts";
import { hasOrgPermission } from "../../../../../lib/services/tenantAccessService.ts";
import { recordServerMilestoneSafe } from "../../../../../lib/services/siteAnalyticsService.ts";
import { tenantJsonResponse, handleTenantRouteError } from "../../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const checkoutSchema = z.object({
  planCode: z.string().trim().min(2).max(64),
  orgId: z.string().trim().min(1).nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    if (isDodoLiveChargePermitted()) {
      return tenantJsonResponse(
        { error: "Live Dodo Payments charges require explicit Founder cutover approval." },
        403
      );
    }

    const body = await req.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return tenantJsonResponse({ error: "Valid planCode is required." }, 400);
    }

    const plan = findGlobalPlan(parsed.data.planCode);
    if (!plan) {
      return tenantJsonResponse({ error: "Unknown international plan code." }, 404);
    }

    let validOrgId: string | null = null;
    if (parsed.data.orgId) {
      const store = buildPrismaTenantStore();
      const { organization, membership } = await resolveTenantContext(
        session,
        parsed.data.orgId,
        store
      );
      if (!organization || !membership || !hasOrgPermission(membership.orgRole, "org:manage_billing")) {
        return tenantJsonResponse(
          { error: "Forbidden: Organisation billing requires Owner or Admin access." },
          403
        );
      }
      validOrgId = organization.id;
    }

    const policy = resolveDodoRuntimePolicy();
    const extSessionId = `dodo_test_sess_${crypto.randomBytes(8).toString("hex")}`;
    const origin = new URL(req.url).origin;
    const sandboxUrl = `${origin}/pricing?dodoTestSession=${encodeURIComponent(extSessionId)}&plan=${encodeURIComponent(plan.code)}&mode=TEST`;

    const created = await db.globalCheckoutSession.create({
      data: {
        provider: "DODO_PAYMENTS",
        mode: "TEST",
        userId: session.userId,
        orgId: validOrgId,
        planCode: plan.code,
        currency: plan.currency,
        amountMinor: plan.amountMinor,
        status: "CREATED",
        externalSessionId: extSessionId,
        checkoutUrl: sandboxUrl,
        metadataJson: JSON.stringify({
          testModeOnly: true,
          audience: plan.audience,
          liveChargesBlocked: policy.liveChargesBlocked,
        }),
      },
    });

    recordServerMilestoneSafe("dodo_checkout_started").catch(() => null);

    return tenantJsonResponse(
      {
        success: true,
        mode: "TEST",
        testModeOnly: true,
        notice: "Dodo Payments Test-Mode session created cleanly (no live financial charge).",
        checkoutSession: {
          id: created.id,
          planCode: created.planCode,
          currency: created.currency,
          amountMinor: created.amountMinor,
          status: created.status,
          externalSessionId: created.externalSessionId,
          checkoutUrl: created.checkoutUrl,
        },
      },
      201
    );
  } catch (err) {
    return handleTenantRouteError(err, "POST /api/billing/dodo/checkout");
  }
}
