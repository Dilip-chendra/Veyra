import React, { Suspense } from "react";
import type { Metadata } from "next";
import { CreateOrganizationClient } from "@/components/org/CreateOrganizationClient";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Create Organization — Instant Self-Service Onboarding | Veyrai",
  description:
    "Register your university, coaching academy, recruitment agency, or engineering company on Veyrai and provision an isolated AI workspace and Sandbox API key immediately.",
  alternates: { canonical: "https://veyrai.world/create-organization" },
};

export default function CreateOrganizationPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#06070d]" />}>
      <CreateOrganizationClient />
    </Suspense>
  );
}
