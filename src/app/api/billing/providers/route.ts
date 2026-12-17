import { NextRequest, NextResponse } from "next/server";
import { resolveFeatureControls } from "../../../../lib/config/featureControls.ts";
import { resolveCatalogueForEnvironment } from "../../../../lib/services/billingCatalogueService.ts";
import {
  GLOBAL_MONETISATION_PLANS,
  checkDodoSandboxPrerequisites,
  resolveDodoRuntimePolicy,
} from "../../../../lib/services/dodoPaymentsService.ts";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const hostname = req.headers.get("host") || req.nextUrl?.hostname || "";
  const controls = resolveFeatureControls({ hostname });
  const dodoPolicy = resolveDodoRuntimePolicy();
  const prerequisites = checkDodoSandboxPrerequisites();

  return NextResponse.json(
    {
      success: true,
      featureControls: controls,
      providers: {
        razorpay: {
          enabled: true,
          mode: process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? "LIVE" : "TEST",
          currencies: ["INR"],
          primaryForIndia: true,
          status: "ACTIVE",
        },
        dodoPayments: {
          enabled: controls.dodoSandboxPreview,
          mode: dodoPolicy.mode,
          testModeOnly: true,
          liveChargesBlocked: true,
          merchantApprovalRequiredForLive: true,
          realSandboxApiReady: prerequisites.readyForRealApi,
          missingPrerequisites: prerequisites.missingPrerequisites,
          currencies: ["USD", "EUR", "GBP"],
          status: !controls.dodoSandboxPreview
            ? "DISABLED_IN_PRODUCTION"
            : prerequisites.readyForRealApi
              ? "SANDBOX_API_READY"
              : "CREDENTIALS_REQUIRED",
        },
      },
      catalogue: resolveCatalogueForEnvironment(controls.unapprovedInternationalPricing),
      globalPlans: controls.unapprovedInternationalPricing ? GLOBAL_MONETISATION_PLANS : [],
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      },
    }
  );
}
