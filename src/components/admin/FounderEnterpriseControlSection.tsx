"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, Globe, Loader2, ShieldAlert, Sparkles } from "lucide-react";

interface Props {
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    organizationType: string;
    partnerTier: string;
    status: string;
    customDomain?: string | null;
  }>;
  onRefresh: () => Promise<void>;
}

export function FounderEnterpriseControlSection({ organizations, onRefresh }: Props) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState(organizations[0]?.id || "");
  const [whiteLabelContractEnabled, setWhiteLabelContractEnabled] = useState(false);
  const [removePoweredBy, setRemovePoweredBy] = useState(false);
  const [concurrencyLimit, setConcurrencyLimit] = useState(50);
  const [storageLimitMb, setStorageLimitMb] = useState(1024);

  const handleSeedDemos = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/partner-studio/seed-demos", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to provision synthetic prospective demos.");
        return;
      }
      setNotice(
        `Seeded synthetic prospective demos: ${(json.provisioned || [])
          .map((d: any) => `${d.key} (${d.portalPath})`)
          .join(" & ")}. Strictly labelled as prospective demos.`
      );
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleApplyEnterpriseGate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrgId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/org/white-label", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId,
          whiteLabelContractEnabled,
          removePoweredBy,
          concurrencyLimit,
          storageLimitMb,
          publishNow: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to update Founder white-label contract gate.");
        return;
      }
      setNotice("Updated Founder white-label & resource contract settings cleanly.");
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#FFE57F]">
            Founder Enterprise Multi-Tenant Controls
          </div>
          <h3 className="text-base font-semibold text-white mt-0.5">
            Prospective Pilot Demos &amp; Contractual White-Label Gate
          </h3>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={handleSeedDemos}
          className="px-4 py-2.5 rounded-xl bg-[#635BEE] text-white text-xs font-semibold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>Seed / Refresh KITSW &amp; Joinloop Synthetic Demos</span>
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="p-4 rounded-xl border border-white/10 bg-[#06070d] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#60A5FA]" />
              KITSW Placement Demo (100–500 Participants)
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
              PROSPECTIVE DEMO
            </span>
          </div>
          <p className="text-slate-400">
            Campus placement readiness workflow (CSE/ECE cohorts, AI interviews + coding + placement CSV export). Synthetic demo accounts only; not a signed commercial contract.
          </p>
          <Link href="/p/kitsw-pilot-demo" className="inline-flex text-[#FFE57F] hover:underline font-mono text-[11px]">
            Preview /p/kitsw-pilot-demo -&gt;
          </Link>
        </div>

        <div className="p-4 rounded-xl border border-white/10 bg-[#06070d] space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[#48D6A8]" />
              Joinloop Commercial White-Label Demo
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
              PROSPECTIVE DEMO
            </span>
          </div>
          <p className="text-slate-400">
            Custom-domain &amp; API partner demo showing domain DNS verification lifecycle, BYOK encryption, and white-label portal branding.
          </p>
          <Link href="/p/joinloop-partner-demo" className="inline-flex text-[#FFE57F] hover:underline font-mono text-[11px]">
            Preview /p/joinloop-partner-demo -&gt;
          </Link>
        </div>
      </div>

      {organizations.length > 0 && (
        <form onSubmit={handleApplyEnterpriseGate} className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
          <div className="sm:col-span-2">
            <label className="block text-slate-400 mb-1">Target Organization</label>
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
            >
              {organizations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} (/p/{o.slug})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Concurrency Cap</label>
            <input
              type="number"
              value={concurrencyLimit}
              onChange={(e) => setConcurrencyLimit(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">Storage Cap (MB)</label>
            <input
              type="number"
              value={storageLimitMb}
              onChange={(e) => setStorageLimitMb(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={whiteLabelContractEnabled}
                onChange={(e) => setWhiteLabelContractEnabled(e.target.checked)}
              />
              <span>Full White-Label Contract</span>
            </label>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={removePoweredBy}
                disabled={!whiteLabelContractEnabled}
                onChange={(e) => setRemovePoweredBy(e.target.checked)}
              />
              <span>Hide Powered By Veyrai</span>
            </label>
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-2 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs"
            >
              Apply Founder Gate
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
