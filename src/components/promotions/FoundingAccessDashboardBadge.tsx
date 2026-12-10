"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Sparkles, CheckCircle2, Calendar, ArrowRight } from "lucide-react";
import { fetchFoundingAccessDeduplicated } from "./foundingAccessClientCache";

export function FoundingAccessDashboardBadge({ className = "" }: { className?: string }) {
  const [status, setStatus] = useState<any>(null);

  useEffect(() => {
    fetchFoundingAccessDeduplicated()
      .then((json) => {
        if (json?.success) setStatus(json.userStatus);
      })
      .catch(() => {});
  }, []);

  if (!status) return null;

  if (status.isActive && status.grant) {
    return (
      <div
        className={`inline-flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200 font-medium ${className}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
        <span className="font-bold text-emerald-300">VEYRAI FOUNDING ACCESS — 8M FREE</span>
        <span className="text-slate-300 text-[11px]">
          · {status.remainingThis30DayCycle}/{status.grant.monthlyFairUseCap} cycle interviews left
        </span>
        <span className="text-slate-400 text-[11px] inline-flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          Ends {new Date(status.grant.expiresAt).toLocaleDateString()}
        </span>
      </div>
    );
  }

  return (
    <Link
      href="/pricing#founding-access"
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-500/35 text-xs text-emerald-300 font-semibold transition-colors ${className}`}
    >
      <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      <span>Activate VEYRAI FOUNDING ACCESS — 8 Months Free</span>
      <ArrowRight className="w-3 h-3" />
    </Link>
  );
}
