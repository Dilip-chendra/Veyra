import crypto from "crypto";
import { z } from "zod";
import { NextRequest } from "next/server";
import { db } from "../../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../../lib/auth.ts";
import { isDodoSandboxRouteAllowed } from "../../../../../lib/config/featureControls.ts";
import {
  checkDodoSandboxPrerequisites,
  createRealDodoTestCheckoutSession,
  findGlobalPlan,
  isDodoLiveChargePermitted,
  resolveConfiguredDodoProductId,
  resolveDodoRuntimePolicy,
} from "../../../../../lib/services/dodoPaymentsService.ts";
import {
  buildPrismaTenantStore,
  resolveTenantContext,
} from "../../../../../lib/services/organizationProvisioningService.ts";
import { hasOrgPermission, isFounderActor } from "../../../../../lib/services/tenantAccessService.ts";
import { recordServerMilestoneSafe } from "../../../../../lib/services/siteAnalyticsService.ts";
import { tenantJsonResponse, handleTenantRouteError } from "../../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const checkoutSchema = z.object({
  planCode: z.string().trim().min(2).max(64),
  orgId: z.string().trim().min(1).nullable().optional(),
  simulateLocalPreview: z.boolean().optional(),
  returnUrl: z.string().trim().url().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const hostname = req.headers.get("host") || req.nextUrl?.hostname || "";
    const isFounder = isFounderActor(session);
    if (!isDodoSandboxRouteAllowed({ hostname, isFounder })) {
      return tenantJsonResponse(
        { error: "International Dodo checkout is disabled on production until Founder commercial approval." },
        403
      );
    }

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
    const productId = resolveConfiguredDodoProductId(plan.code);
    const prerequisites = checkDodoSandboxPrerequisites();

    // Real Dodo Payments Test-Mode API path when test API key + configured test product ID both exist
    if (policy.hasTestApiKey && productId) {
      const veyraRef = `veyra_dodo_${crypto.randomBytes(6).toString("hex")}`;
      const origin = new URL(req.url).origin;
      const returnUrl =
        parsed.data.returnUrl || `${origin}/pricing?dodoReturn=1&ref=${encodeURIComponent(veyraRef)}`;

      const realSession = await createRealDodoTestCheckoutSession({
        plan,
        productId,
        userId: session.userId,
        orgId: validOrgId,
        customerEmail: session.email,
        customerName: session.name,
        returnUrl,
        veyraSessionRef: veyraRef,
      });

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
          externalSessionId: realSession.sessionId,
          checkoutUrl: realSession.checkoutUrl,
          metadataJson: JSON.stringify({
            providerMode: "REAL_DODO_TEST_API",
            isRealDodoTransaction: true,
            dodoProductId: productId,
            audience: plan.audience,
            liveChargesBlocked: true,
            sandboxEntitlementOnly: true,
          }),
        },
      });

      await recordServerMilestoneSafe("dodo_checkout_started");
      return tenantJsonResponse(
        {
          success: true,
          mode: "TEST",
          providerMode: "REAL_DODO_TEST_API",
          isRealDodoTransaction: true,
          testModeOnly: true,
          checkoutSession: created,
        },
        201
      );
    }

    // Do NOT masquerade simulated DB rows as real Dodo API transactions unless explicitly requested for UI preview
    if (parsed.data.simulateLocalPreview !== true) {
      return tenantJsonResponse(
        {
          error:
            "Official Dodo Payments test-mode credentials or approved test product IDs are not configured.",
          code: "DODO_CREDENTIALS_OR_PRODUCTS_REQUIRED",
          isRealDodoTransaction: false,
          missingPrerequisites: prerequisites.missingPrerequisites,
          requiredProductEnvKey: plan.dodoProductIdEnvKey,
        },
        422
      );
    }

    const extSessionId = `dodo_sim_preview_${crypto.randomBytes(8).toString("hex")}`;
    const origin = new URL(req.url).origin;
    const sandboxUrl = `${origin}/pricing?dodoSimPreview=${encodeURIComponent(extSessionId)}&plan=${encodeURIComponent(plan.code)}&mode=TEST`;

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
          providerMode: "SIMULATED_INTERNAL_PREVIEW",
          isRealDodoTransaction: false,
          testModeOnly: true,
          audience: plan.audience,
          liveChargesBlocked: policy.liveChargesBlocked,
          sandboxEntitlementOnly: true,
        }),
      },
    });

    await recordServerMilestoneSafe("dodo_checkout_started");
    return tenantJsonResponse(
      {
        success: true,
        mode: "TEST",
        providerMode: "SIMULATED_INTERNAL_PREVIEW",
        isRealDodoTransaction: false,
        testModeOnly: true,
        notice:
          "Internal DB preview record only (NOT an actual Dodo Payments API checkout session; merchant credentials absent).",
        checkoutSession: created,
      },
      201
    );
  } catch (error) {
    return handleTenantRouteError(error, "dodo-checkout");
  }
}
