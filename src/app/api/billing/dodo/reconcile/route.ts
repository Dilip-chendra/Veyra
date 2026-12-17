import { z } from "zod";
import { NextRequest } from "next/server";
import { db } from "../../../../../lib/db.ts";
import { getSessionFromRequest } from "../../../../../lib/auth.ts";
import { isDodoSandboxRouteAllowed } from "../../../../../lib/config/featureControls.ts";
import {
  checkDodoSandboxPrerequisites,
  fetchDodoTestPayment,
  reconcileDodoPaymentAgainstSession,
  resolveConfiguredDodoProductId,
} from "../../../../../lib/services/dodoPaymentsService.ts";
import { isFounderActor } from "../../../../../lib/services/tenantAccessService.ts";
import { handleTenantRouteError, tenantJsonResponse } from "../../../../../lib/services/tenantHttpHelpers.ts";

export const runtime = "nodejs";

const reconcileSchema = z.object({
  sessionId: z.string().trim().min(2),
  paymentId: z.string().trim().min(2),
});

export async function POST(req: NextRequest) {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) return tenantJsonResponse({ error: "Unauthorized" }, 401);

    const hostname = req.headers.get("host") || req.nextUrl?.hostname || "";
    const isFounder = isFounderActor(session);
    if (!isDodoSandboxRouteAllowed({ hostname, isFounder })) {
      return tenantJsonResponse({ error: "Dodo reconciliation is disabled on production." }, 403);
    }

    const parsed = reconcileSchema.safeParse(await req.json());
    if (!parsed.success) {
      return tenantJsonResponse({ error: "sessionId and paymentId are required." }, 400);
    }

    const record = await db.globalCheckoutSession.findFirst({
      where: {
        OR: [{ id: parsed.data.sessionId }, { externalSessionId: parsed.data.sessionId }],
      },
    });
    if (!record) return tenantJsonResponse({ error: "Checkout session not found." }, 404);
    if (record.userId !== session.userId && !isFounder) {
      return tenantJsonResponse({ error: "Forbidden" }, 403);
    }

    const prereq = checkDodoSandboxPrerequisites();
    if (!prereq.hasTestApiKey) {
      return tenantJsonResponse(
        {
          error: "DODO_PAYMENTS_API_KEY test credential is required for live Dodo payment reconciliation.",
          code: "DODO_CREDENTIALS_OR_PRODUCTS_REQUIRED",
          missingPrerequisites: prereq.missingPrerequisites,
        },
        422
      );
    }

    const providerPayment = await fetchDodoTestPayment({ paymentId: parsed.data.paymentId });
    const verification = reconcileDodoPaymentAgainstSession({
      session: record,
      payment: providerPayment,
      expectedProductId: resolveConfiguredDodoProductId(record.planCode),
    });

    if (!verification.verified) {
      return tenantJsonResponse(
        { ok: false, verified: false, discrepancies: verification.discrepancies },
        422
      );
    }

    const updated = await db.globalCheckoutSession.update({
      where: { id: record.id },
      data: {
        status: "COMPLETED_TEST",
        externalPaymentId: parsed.data.paymentId,
        webhookVerifiedAt: new Date(),
      },
    });

    return tenantJsonResponse({
      ok: true,
      verified: true,
      productionEntitlementGranted: false,
      checkoutSession: updated,
    });
  } catch (error) {
    return handleTenantRouteError(error, "dodo-reconcile");
  }
}
