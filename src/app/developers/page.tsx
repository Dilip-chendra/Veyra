import React from "react";
import type { Metadata } from "next";
import { DeveloperPortalClient } from "@/components/developers/DeveloperPortalClient";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai Developer Portal — REST API, OpenAPI 3.1 & Webhooks" },
  description:
    "Integrate Veyrai AI voice interviews, live coding checks, system design assessments, and Resume Intelligence via scoped REST APIs and signed webhooks.",
  alternates: { canonical: "https://veyrai.world/developers" },
};

export default function DevelopersPage() {
  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Veyrai", path: "/" },
    { name: "Developer API Portal", path: "/developers" },
  ]);
  return (
    <>
      <JsonLd data={breadcrumbs} />
      <DeveloperPortalClient />
    </>
  );
}
