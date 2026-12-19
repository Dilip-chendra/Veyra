import React from "react";
import type { Metadata } from "next";
import { PartnerLaunchRedeemClient } from "@/components/org/PartnerLaunchRedeemClient";

export const metadata: Metadata = {
  title: "Launch Partner Assessment | Veyrai",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function BrandedPartnerLaunchPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { slug } = await props.params;
  const { token = "" } = await props.searchParams;
  return <PartnerLaunchRedeemClient slug={slug} token={token} />;
}
