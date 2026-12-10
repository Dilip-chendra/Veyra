import React, { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobService } from "@/lib/services/jobService";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { JobsPortalClient } from "../../JobsPortalClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const getCompanyCached = cache(async (slug: string) =>
  db.company.findUnique({ where: { slug } }).catch(() => null)
);

export async function generateMetadata(props: { params: Promise<{ companySlug: string }> }): Promise<Metadata> {
  const { companySlug } = await props.params;
  const now = new Date();
  const company = await getCompanyCached(companySlug);

  if (!company) {
    return {
      title: "Company Not Found | Veyrai Jobs",
      description: "Browse verified engineering openings at top companies.",
      robots: { index: false, follow: false },
    };
  }

  const activeCount = await db.job
    .count({
      where: {
        companyId: company.id,
        status: "PUBLISHED",
        deletedAt: null,
        OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }],
      },
    })
    .catch(() => 1);

  const title = { absolute: `${company.name} Jobs & Internships | Veyrai Jobs` };
  const description =
    activeCount > 0
      ? `Explore ${activeCount} verified open position${activeCount === 1 ? "" : "s"} at ${company.name}. Review job requirements and prepare for ${company.name} technical interviews with Veyrai AI.`
      : `${company.name} career overview and engineering hiring profile on Veyrai Jobs. Explore other active tech openings and prepare with AI.`;

  return {
    title,
    description,
    robots: activeCount > 0 ? { index: true, follow: true } : { index: false, follow: true },
    alternates: {
      canonical: `https://veyrai.world/jobs/company/${company.slug}`,
    },
    openGraph: {
      title: `${company.name} Jobs & Internships | Veyrai Jobs`,
      description,
      url: `https://veyrai.world/jobs/company/${company.slug}`,
      siteName: "Veyrai Jobs",
      type: "website",
      images: [{ url: "https://veyrai.world/veyrai-og-2026.png", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${company.name} Jobs & Internships | Veyrai Jobs`,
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

  const company = await getCompanyCached(companySlug);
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

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${company.name} Open Positions`,
    description: `Explore verified opportunities at ${company.name}.`,
    url: `https://veyrai.world/jobs/company/${company.slug}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: initialData.jobs.length,
      itemListElement: initialData.jobs.map((job, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `https://veyrai.world/jobs/${job.slug}`,
        name: `${job.title} at ${company.name}`,
      })),
    },
  };

  const breadcrumbsJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://veyrai.world",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Jobs & Internships",
        item: "https://veyrai.world/jobs",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: company.name,
        item: `https://veyrai.world/jobs/company/${company.slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }}
      />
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
    </>
  );
}
