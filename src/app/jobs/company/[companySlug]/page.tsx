import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobService } from "@/lib/services/jobService";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { JobsPortalClient } from "../../JobsPortalClient";

export const revalidate = 60;

export async function generateMetadata(props: { params: Promise<{ companySlug: string }> }): Promise<Metadata> {
  const { companySlug } = await props.params;
  const company = await db.company.findUnique({ where: { slug: companySlug } });

  if (!company) {
    return {
      title: "Company Jobs | Veyrai Jobs",
      description: "Browse verified engineering openings at top companies.",
    };
  }

  const title = `${company.name} Jobs & Internships | Veyrai Jobs`;
  const description = `Explore current open positions at ${company.name}. Read complete job descriptions and prepare for ${company.name} technical interviews with Veyrai AI.`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://veyrai.world/jobs/company/${company.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://veyrai.world/jobs/company/${company.slug}`,
      siteName: "Veyrai Jobs",
      type: "website",
      images: [{ url: "https://veyrai.world/veyrai-og-2026.png", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["https://veyrai.world/veyrai-og-2026.png"],
      creator: "@Dilipchendra369",
    },
  };
}

export default async function CompanyJobsPage(props: {
  params: Promise<{ companySlug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { companySlug } = await props.params;
  const searchParams = await props.searchParams;

  const company = await db.company.findUnique({ where: { slug: companySlug } });
  if (!company) {
    notFound();
  }

  const search = typeof searchParams.search === "string" ? searchParams.search : undefined;
  const category = typeof searchParams.category === "string" ? searchParams.category : undefined;
  const workMode = typeof searchParams.workMode === "string" ? searchParams.workMode : undefined;
  const employmentType = typeof searchParams.employmentType === "string" ? searchParams.employmentType : undefined;
  const experienceLevel = typeof searchParams.experienceLevel === "string" ? searchParams.experienceLevel : undefined;
  const location = typeof searchParams.location === "string" ? searchParams.location : undefined;
  const sortBy = (typeof searchParams.sortBy === "string" ? searchParams.sortBy : "newest") as any;
  const page = typeof searchParams.page === "string" ? Number(searchParams.page) : 1;

  const [initialData, session] = await Promise.all([
    JobService.getPublishedJobs({
      companySlug: company.slug,
      search,
      category,
      workMode,
      employmentType,
      experienceLevel,
      location,
      sortBy,
      page,
      limit: 12,
    }),
    getSession(),
  ]);

  return (
    <JobsPortalClient
      initialData={initialData}
      initialFilters={{
        companySlug: company.slug,
        search,
        category,
        workMode,
        employmentType,
        experienceLevel,
        location,
        sortBy,
      }}
      isAuthenticated={Boolean(session?.userId)}
    />
  );
}
