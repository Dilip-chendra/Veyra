import React from "react";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { ReferAndEarnClient } from "./ReferAndEarnClient";

export const metadata: Metadata = {
  title: "Refer & Earn Free AI Interviews | Veyrai",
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

export default async function ReferAndEarnPage() {
  const session = await getSession();

  return (
    <ReferAndEarnClient
      session={session ? { userId: session.userId, name: session.name, email: session.email } : null}
    />
  );
}
