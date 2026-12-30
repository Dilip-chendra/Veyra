"use client";

import React, { useEffect, useState } from "react";
import { Sparkles, CheckCircle2, ShieldCheck, Calendar, CreditCard, ArrowRight, Loader2, AlertCircle } from "lucide-react";
import { fetchFoundingAccessDeduplicated, clearFoundingAccessClientCache } from "./foundingAccessClientCache";

interface FoundingAccessBannerProps {
  compact?: boolean;
  className?: string;
}

export function FoundingAccessBanner({ compact = false, className = "" }: FoundingAccessBannerProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStatus = (force = false) => {
    fetchFoundingAccessDeduplicated(force)
      .then((json) => {
        if (json?.success) setData(json);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleActivate = async () => {
    setActivating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/founding-access", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error || "Unable to activate Founding Access right now.");
      } else {
        clearFoundingAccessClientCache();
        loadStatus(true);
      }
    } catch (e: any) {
      setErrorMsg(e?.message || "Activation failed");
    } finally {
      setActivating(false);
    }
  };

  const offer = data?.offer || {
    offerName: "VEYRAI FOUNDING ACCESS — 8 MONTHS FREE",
    freeMonthsDuration: 8,
    candidateFairUseMonthlyCap: 12,
    employerPilotCap: 25,
    offerCurrentlyOpen: true,
    remainingCapacity: null,
  };
  const userStatus = data?.userStatus;

  if (loading && compact) {
    return null;
  }

  return (
    <div
      className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950/60 via-slate-900 to-indigo-950/60 border border-emerald-500/30 p-5 sm:p-7 shadow-xl ${className}`}
    >
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{offer.offerName}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-950/70 border border-white/10 text-[11px] text-slate-300 font-medium">
              <CreditCard className="w-3 h-3 text-emerald-400" />
              <span>No Card • Zero Auto-Renewal</span>
            </span>
          </div>

          <h2 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
            {offer.freeMonthsDuration} Months of Full Platform Access — ₹0 / $0 During Founding Access
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Activate <strong>{offer.freeMonthsDuration} full calendar months</strong> of AI interview training from your personal activation date. No payment card required, no automatic renewal, and no surprise invoices. Fair-use capacity: <strong>{offer.candidateFairUseMonthlyCap} adaptive interviews per 30-day cycle</strong> ({offer.employerPilotCap} pilot assessments for employers).
          </p>

          {userStatus?.hasGrant && userStatus?.grant ? (
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {userStatus.isActive
                    ? `Active (${userStatus.remainingThis30DayCycle}/${userStatus.grant.monthlyFairUseCap} interviews remaining this cycle)`
                    : userStatus.isExpired
                    ? "8-Month Offer Period Concluded"
                    : userStatus.grant.status}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-300 font-mono text-[11px]">
                <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                <span>
                  Activated {new Date(userStatus.grant.activatedAt).toLocaleDateString()} • Expires{" "}
                  {new Date(userStatus.grant.expiresAt).toLocaleDateString()}
                </span>
              </span>
            </div>
          ) : (
            typeof offer.remainingCapacity === "number" && (
              <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  Verified genuine remaining founding allocations: {offer.remainingCapacity} / {offer.maxFoundingAccounts}
                </span>
              </div>
            )
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 text-xs text-rose-300 bg-rose-950/50 border border-rose-800/60 px-3 py-2 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="shrink-0">
          {!userStatus?.hasGrant ? (
            data?.authenticated ? (
              <button
                type="button"
                onClick={handleActivate}
                disabled={activating || !offer.offerCurrentlyOpen}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs shadow-lg shadow-emerald-500/20 transition-all cursor-pointer"
              >
                {activating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Activating 8 Months Free...</span>
                  </>
                ) : (
                  <>
                    <span>Activate 8 Months Free</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            ) : (
              <a
                href="/register"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-lg shadow-emerald-500/20 transition-all"
              >
                <span>Claim Founding Access (No Card)</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
