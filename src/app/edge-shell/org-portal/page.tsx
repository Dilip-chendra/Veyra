"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BrandedPortalEntryClient } from "@/components/org/BrandedPortalEntryClient";
import type { PublicOrganizationPortalPayload } from "@/lib/services/organizationProvisioningService";

export default function EdgeOrgPortalShellPage() {
  const [portal, setPortal] = useState<PublicOrganizationPortalPayload | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const initial = (window as any).__VEYRAI_INITIAL_PORTAL__ as PublicOrganizationPortalPayload | undefined;
    if (initial && initial.slug) {
      setPortal(initial);
      return;
    }
    const match = window.location.pathname.match(/^\/p\/([^/]+)/);
    if (!match) {
      setMissing(true);
      return;
    }
    fetch(`/api/org/public/${encodeURIComponent(match[1])}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.organization) setPortal(data.organization);
        else setMissing(true);
      })
      .catch(() => setMissing(true));
  }, []);

  if (missing) {
    return (
      <div className="min-h-screen bg-[#06070d] text-white flex items-center justify-center px-4">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-2xl font-bold">Platform Not Found</h1>
          <p className="text-sm text-slate-400">This organisation portal does not exist or is inactive.</p>
          <Link href="/" className="inline-flex px-5 py-2.5 rounded-xl bg-white text-[#06070d] text-xs font-bold">
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  if (!portal) {
    return (
      <div className="min-h-screen bg-[#06070d] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-[#FFE57F] border-t-transparent animate-spin" />
      </div>
    );
  }

  return <BrandedPortalEntryClient organization={portal} />;
}
