import React from "react";
import type { Metadata } from "next";
import { DeveloperPortalClient } from "@/components/developers/DeveloperPortalClient";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Veyrai Developer Portal — Partner REST API, OpenAPI 3.1 & Webhooks",
  description:
    "Integrate Veyrai AI voice interviews, live coding checks, system design assessments, and Resume Intelligence via scoped REST APIs and signed webhooks.",
  alternates: { canonical: "https://veyrai.world/developers" },
};

export default function DevelopersPage() {
  return <DeveloperPortalClient />;
}
