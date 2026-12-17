"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CustomerDemoPreviewClient } from "@/components/demo/CustomerDemoPreviewClient";

export default function EdgeDemoPreviewShellPage() {
  const [demo, setDemo] = useState<any>(null);
  const [unavailableReason, setUnavailableReason] = useState<"REVOKED" | "EXPIRED" | "NOT_FOUND" | null>(null);

  useEffect(() => {
    const initial = (window as any).__VEYRAI_INITIAL_DEMO__;
    const unavail = (window as any).__VEYRAI_DEMO_UNAVAILABLE__ as "REVOKED" | "EXPIRED" | "NOT_FOUND" | undefined;
    if (unavail) {
      setUnavailableReason(unavail);
      return;
    }
    if (initial && initial.organizationName) {
      setDemo(initial);
      return;
    }
    const match = window.location.pathname.match(/^\/demo\/([^/]+)/);
    if (!match) {
      setUnavailableReason("NOT_FOUND");
      return;
    }
    fetch(`/api/demos/public/${encodeURIComponent(match[1])}`, { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 410) {
          const d = await r.json().catch(() => ({}));
          setUnavailableReason(d?.status === "REVOKED" ? "REVOKED" : "EXPIRED");
          return;
        }
        if (!r.ok) {
          setUnavailableReason("NOT_FOUND");
          return;
        }
        const d = await r.json();
        if (d?.demo) setDemo(d.demo);
        else setUnavailableReason("NOT_FOUND");
      })
      .catch(() => setUnavailableReason("NOT_FOUND"));
  }, []);

  if (unavailableReason === "REVOKED" || unavailableReason === "EXPIRED") {
    return (
      <div className="min-h-screen bg-[#06070d] text-white flex items-center justify-center px-4">
        <div className="max-w-lg w-full rounded-2xl border border-amber-500/35 bg-amber-500/10 p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-white">
            {unavailableReason === "REVOKED"
              ? "Demonstration Link Revoked"
              : "Demonstration Link Expired"}
          </h1>
          <p className="text-sm text-slate-300">
            {unavailableReason === "REVOKED"
              ? "This personalised demonstration preview has been deactivated by Veyrai."
              : "This temporary demonstration preview has expired."}
          </p>
          <Link
            href="/white-label"
            className="inline-flex px-5 py-2.5 rounded-xl bg-white text-[#06070d] text-xs font-bold uppercase tracking-wider hover:bg-[#FFE57F]"
          >
            Explore Veyrai Studio
          </Link>
        </div>
      </div>
    );
  }

  if (unavailableReason === "NOT_FOUND") {
    return (
      <div className="min-h-screen bg-[#06070d] text-white flex items-center justify-center px-4">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-2xl font-bold">Demonstration Not Found</h1>
          <Link href="/white-label" className="inline-flex px-5 py-2.5 rounded-xl bg-white text-[#06070d] text-xs font-bold">
            Explore Veyrai Studio
          </Link>
        </div>
      </div>
    );
  }

  if (!demo) {
    return (
      <div className="min-h-screen bg-[#06070d] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#FFE57F] border-t-transparent animate-spin" />
      </div>
    );
  }

  return <CustomerDemoPreviewClient demo={demo} />;
}
