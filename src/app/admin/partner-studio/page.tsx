import React from "react";
import type { Metadata } from "next";
import { FounderPartnerStudioClient } from "@/components/admin/FounderPartnerStudioClient";

export const metadata: Metadata = {
  title: "Founder Partner Studio | Veyrai",
  robots: { index: false, follow: false },
};

export const dynamic = "force-static";

export default function AdminPartnerStudioPage() {
  return <FounderPartnerStudioClient />;
}
