import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import crypto from "crypto";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import {
  normalizeOrganizationType,
  parseEnabledFeatures,
} from "@/lib/services/tenantAccessService";
import { recordServerMilestoneSafe } from "@/lib/services/siteAnalyticsService";
import { CustomerDemoPreviewClient } from "@/components/demo/CustomerDemoPreviewClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  title: "Personalised Platform Preview | Veyrai",
  robots: { index: false, follow: false },
};

export default async function CustomerDemoPage(props: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await props.params;
  const cleanToken = String(token || "").trim();
  if (!cleanToken || !/^[a-f0-9]{16,128}$/i.test(cleanToken)) {
    notFound();
  }

  const tokenHash = crypto.createHash("sha256").update(cleanToken).digest("hex");
  const demo = await db.customerDemoPreview.findUnique({ where: { tokenHash } }).catch(() => null);
  if (!demo) {
    notFound();
  }

  if (demo.status === "REVOKED" || demo.expiresAt.getTime() <= Date.now()) {
    return (
      <div className="min-h-screen bg-[#06070d] text-white flex items-center justify-center px-4">
        <div className="max-w-lg w-full rounded-2xl border border-amber-500/35 bg-amber-500/10 p-8 text-center space-y-4">
          <h1 className="text-2xl font-bold text-white">
            {demo.status === "REVOKED"
              ? "Demonstration Link Revoked"
              : "Demonstration Link Expired"}
          </h1>
          <p className="text-sm text-slate-300">
            {demo.status === "REVOKED"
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

  await db.customerDemoPreview
    .update({
      where: { id: demo.id },
      data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
    })
    .catch(() => null);
  recordServerMilestoneSafe("demo_viewed").catch(() => null);

  return (
    <CustomerDemoPreviewClient
      demo={{
        organizationName: demo.organizationName,
        organizationType: normalizeOrganizationType(demo.organizationType),
        logoUrl: demo.logoUrl,
        primaryColor: demo.primaryColor,
        secondaryColor: demo.secondaryColor,
        aiInterviewerName: demo.aiInterviewerName,
        welcomeMessage: demo.welcomeMessage,
        enabledFeatures: parseEnabledFeatures(demo.enabledFeaturesJson),
        expiresAt: demo.expiresAt.toISOString(),
        isSampleDemo: true,
      }}
    />
  );
}
