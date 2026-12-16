import { NextResponse } from "next/server";
import {
  GLOBAL_MONETISATION_PLANS,
  resolveDodoRuntimePolicy,
} from "../../../../lib/services/dodoPaymentsService.ts";

export const runtime = "nodejs";

export async function GET() {
  const dodoPolicy = resolveDodoRuntimePolicy();
  return NextResponse.json(
    {
      success: true,
      providers: {
        razorpay: {
          enabled: true,
          mode: process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? "LIVE" : "TEST",
          currencies: ["INR"],
          primaryForIndia: true,
          status: "ACTIVE",
        },
        dodoPayments: {
          enabled: true,
          mode: dodoPolicy.mode,
          testModeOnly: true,
          liveChargesBlocked: dodoPolicy.liveChargesBlocked,
          merchantApprovalRequiredForLive: true,
          currencies: ["USD", "EUR", "GBP"],
          status: "SANDBOX_TEST_MODE",
        },
      },
      globalPlans: GLOBAL_MONETISATION_PLANS,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      },
    }
  );
}
