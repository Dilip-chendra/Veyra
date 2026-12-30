import React, { Suspense } from "react";
import type { Metadata } from "next";
import { CreateOrganizationClient } from "@/components/org/CreateOrganizationClient";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Create Organization — Instant Self-Service Onboarding",
  description:
    "Register your university, academy, recruiting team, or company on Veyrai and provision an isolated AI workspace and Sandbox API key instantly.",
  alternates: { canonical: "https://veyrai.world/create-organization" },
};

export default function CreateOrganizationPage() {
  return (
    <>
      <JsonLd
        data={buildBreadcrumbSchema([
          { name: "Veyrai", path: "/" },
          { name: "Veyrai for Business", path: "/business" },
          { name: "Create Organization", path: "/create-organization" },
        ])}
      />
      <Suspense fallback={<div className="min-h-screen bg-[#06070d]" />}>
        <CreateOrganizationClient />
      </Suspense>
    </>
  );
}
