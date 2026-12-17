"use client";

import React, { useState } from "react";
import { Globe, ShieldCheck, CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
import { GLOBAL_MONETISATION_PLANS } from "@/lib/services/dodoPaymentsService";

interface Props {
  orgId?: string | null;
  compact?: boolean;
}

export function GlobalMonetisationPreviewSection({ orgId = null, compact = false }: Props) {
  const [creatingCode, setCreatingCode] = useState<string | null>(null);
  const [sandboxNotice, setSandboxNotice] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const visiblePlans = compact
    ? GLOBAL_MONETISATION_PLANS.filter((p) => p.audience === "ORGANISATION")
    : GLOBAL_MONETISATION_PLANS;

  const handleTestCheckout = async (planCode: string) => {
    setCreatingCode(planCode);
    setSandboxNotice(null);
    setCheckoutUrl(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/billing/dodo/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planCode, orgId: orgId || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === "DODO_CREDENTIALS_OR_PRODUCTS_REQUIRED") {
          setErrorMsg(
            `Real Dodo Test-Mode API requires merchant configuration: ${(data.missingPrerequisites || []).join("; ")}. Zero simulated sessions auto-created.`
          );
        } else {
          setErrorMsg(data.error || "Sign in first to test Dodo Payments sandbox checkout.");
        }
        return;
      }
      if (data.providerMode === "REAL_DODO_TEST_API" && data.checkoutSession?.checkoutUrl) {
        setCheckoutUrl(String(data.checkoutSession.checkoutUrl));
        setSandboxNotice(
          `Official Dodo Payments Test-Mode session created (${data.checkoutSession.currency} ${((data.checkoutSession.amountMinor || 0) / 100).toFixed(2)}). Zero live funds charged.`
        );
      } else {
        setSandboxNotice(
          `Internal preview session prepared (${data.checkoutSession?.currency} ${((data.checkoutSession?.amountMinor || 0) / 100).toFixed(2)}) — NOT an actual Dodo API transaction.`
        );
      }
    } catch {
      setErrorMsg("Unable to initialize Dodo test-mode session right now.");
    } finally {
      setCreatingCode(null);
    }
  };

  return (
    <section
      aria-labelledby="global-monetisation-heading"
      className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 sm:p-8 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#FFE57F]">
            <Globe className="w-3.5 h-3.5" />
            <span>Internal Preview Only · Unapproved Proposed International SKUs</span>
          </div>
          <h2 id="global-monetisation-heading" className="text-xl sm:text-2xl font-bold text-white">
            Global Multi-Currency Billing Readiness (Staging Preview)
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Razorpay remains active for India INR payments. Below figures are internal sandbox proposals only (not published on production veyrai.world and not final commercial pricing).
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 text-[11px] font-mono text-amber-200">
          <ShieldCheck className="w-3.5 h-3.5" />
          SANDBOX TEST MODE ONLY
        </span>
      </div>

      <div className={`grid grid-cols-1 ${compact ? "md:grid-cols-1" : "md:grid-cols-2 lg:grid-cols-4"} gap-4`}>
        {visiblePlans.map((plan) => (
          <div
            key={plan.code}
            className="rounded-xl border border-white/10 bg-[#06070d] p-5 flex flex-col justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                {plan.currency} · {plan.audience} · PROPOSAL
              </div>
              <div className="text-base font-bold text-white">{plan.name}</div>
              <div className="text-2xl font-black text-[#FFE57F]">{plan.displayPrice}</div>
              <div className="text-xs font-medium text-emerald-300">{plan.creditsOrSeatsLabel}</div>
              <p className="text-xs text-slate-400 leading-relaxed">{plan.description}</p>
            </div>
            <button
              type="button"
              disabled={creatingCode === plan.code}
              onClick={() => handleTestCheckout(plan.code)}
              className="w-full min-h-[40px] px-4 rounded-xl border border-white/20 text-xs font-semibold text-white hover:border-[#FFE57F] hover:text-[#FFE57F] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {creatingCode === plan.code ? "Checking Dodo Test API…" : "Test Sandbox Checkout"}
            </button>
          </div>
        ))}
      </div>

      {sandboxNotice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{sandboxNotice}</span>
          </div>
          {checkoutUrl && (
            <a
              href={checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-[#FFE57F] hover:underline"
            >
              <span>Open Official Dodo Test Checkout</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </section>
  );
}
