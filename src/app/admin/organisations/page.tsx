import React from "react";
import type { Metadata } from "next";
import { FounderOrgRequestsPanel } from "@/components/admin/FounderOrgRequestsPanel";
import { FounderOrganisationsControlSection } from "@/components/admin/FounderOrganisationsControlSection";
import { FounderCommercialPipelineSection } from "@/components/admin/FounderCommercialPipelineSection";

export const metadata: Metadata = {
  title: "Founder Organisation Approvals | Veyrai",
  robots: { index: false, follow: false },
};

export const dynamic = "force-static";

export default function AdminOrganisationsPage() {
  return (
    <>
      <FounderOrgRequestsPanel />
      <FounderOrganisationsControlSection />
      <FounderCommercialPipelineSection />
    </>
  );
}
