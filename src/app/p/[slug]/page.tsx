import React, { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicOrganizationPortalBySlug } from "@/lib/services/organizationProvisioningService";
import { BrandedPortalEntryClient } from "@/components/org/BrandedPortalEntryClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const resolvePortalOnce = cache(async (slug: string) => {
  return getPublicOrganizationPortalBySlug(slug).catch(() => null);
});

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await props.params;
  const org = await resolvePortalOnce(slug);
  if (!org) {
    return {
      title: "Platform Not Found | Veyrai",
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${org.displayName} — AI Interview & Assessment Platform | Powered by Veyrai`,
    description:
      org.welcomeMessage ||
      `${org.displayName} interview, coding evaluation, and career development portal powered by Veyrai.`,
    robots: { index: false, follow: false },
  };
}

export default async function BrandedOrganizationPortalPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const org = await resolvePortalOnce(slug);
  if (!org) {
    notFound();
  }

  return <BrandedPortalEntryClient organization={org} />;
}
