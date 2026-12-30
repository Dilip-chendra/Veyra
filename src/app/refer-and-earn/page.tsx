import React from "react";
import type { Metadata } from "next";
import { ReferAndEarnClient } from "./ReferAndEarnClient";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Refer & Earn Free AI Interviews | Veyrai" },
  description:
    "Invite engineering peers to Veyrai: both receive a free full-length AI mock interview with low-latency voice dialogue and live code execution.",
  alternates: {
    canonical: "https://veyrai.world/refer-and-earn",
  },
  openGraph: {
    title: "Refer & Earn Free AI Interviews | Veyrai",
    description:
      "Invite engineering peers to Veyrai: both receive a free full-length AI mock interview with low-latency voice dialogue and live code execution.",
    url: "https://veyrai.world/refer-and-earn",
    siteName: "Veyrai",
    type: "website",
    images: [{ url: "https://veyrai.world/veyrai-og-2026.png", width: 1200, height: 630 }],
  },
};

import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export default function ReferAndEarnPage() {
  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Veyrai", path: "/" },
    { name: "Refer & Earn", path: "/refer-and-earn" },
  ]);
  return (
    <>
      <JsonLd data={breadcrumbs} />
      <ReferAndEarnClient />
    </>
  );
}
