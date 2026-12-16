"use client";

import React, { useState } from "react";
import { Globe, ShieldCheck, CheckCircle2, AlertCircle } from "lucide-react";
import { GLOBAL_MONETISATION_PLANS } from "@/lib/services/dodoPaymentsService";

interface Props {
  orgId?: string | null;
  compact?: boolean;
}

export function GlobalMonetisationPreviewSection({ orgId = null, compact = false }: Props) {
  const [creatingCode, setCreatingCode] = useState<string | null>(null);
  const [sandboxNotice, setSandboxNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const visiblePlans = compact
    ? GLOBAL_MONETISATION_PLANS.filter((p) => p.audience === "ORGANISATION")
    : GLOBAL_MONETISATION_PLANS;

  const handleTestCheckout = async (planCode: string) => {
    setCreatingCode(planCode);
    setSandboxNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/billing/dodo/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planCode, orgId: orgId || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Sign in first to preview a Dodo Payments test-mode session.");
        return;
      }
      setSandboxNotice(
        `Test-mode session prepared (${data.checkoutSession?.currency} ${((data.checkoutSession?.amountMinor || 0) / 100).toFixed(2)}). Zero real payment charged.`
      );
    } catch {
      setErrorMsg("Unable to initialize test-mode session right now.");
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
            <span>International USD / EUR Preview · Dodo Payments Test Mode</span>
          </div>
          <h2 id="global-monetisation-heading" className="text-xl sm:text-2xl font-bold text-white">
            Global Multi-Currency Billing Readiness
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Razorpay remains active for India INR payments. International USD and EUR checkout is staged in sandbox test mode pending final merchant verification.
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
                {plan.currency} · {plan.audience}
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
              {creatingCode === plan.code ? "Preparing Test Session…" : "Preview Sandbox Session"}
            </button>
          </div>
        ))}
      </div>

      {sandboxNotice && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{sandboxNotice}</span>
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
