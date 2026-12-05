import React from "react";
import type { Metadata } from "next";
import { JobService } from "@/lib/services/jobService";
import { normalizeJobFilters } from "@/lib/services/jobSearchHelpers";
import { getSession } from "@/lib/auth";
import { JobsPortalClient } from "./JobsPortalClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

export async function generateMetadata(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  const sp = await props.searchParams;
  const pageNum = typeof sp.page === "string" ? parseInt(sp.page, 10) : 1;
  const hasFilterParams = Boolean(
    sp.search ||
      sp.q ||
      sp.category ||
      (sp.workMode && sp.workMode !== "ALL") ||
      (sp.employmentType && sp.employmentType !== "ALL") ||
      (sp.experienceLevel && sp.experienceLevel !== "ALL") ||
      sp.experience ||
      sp.location ||
      sp.loc ||
      sp.hasReferral === "true" ||
      sp.referral === "true" ||
      (sp.sortBy && sp.sortBy !== "newest") ||
      (pageNum && pageNum > 1)
  );

  return {
    title:
      pageNum > 1
        ? { absolute: `Veyrai Jobs — Page ${pageNum} | Tech Internships & Openings` }
        : { absolute: "Veyrai Jobs — Tech Internships & Openings" },
    description:
      "Explore verified tech jobs, internships, and fresher engineering openings at top companies. Search with zero login required and prepare with voice AI.",
    robots: hasFilterParams
      ? { index: false, follow: true }
      : { index: true, follow: true },
    alternates: {
      canonical: "https://veyrai.world/jobs",
    },
    openGraph: {
      title: "Veyrai Jobs — Tech Internships & Openings",
      description:
        "Explore verified tech jobs, internships, and fresher engineering openings at top companies. Search with zero login required and prepare with voice AI.",
      url: "https://veyrai.world/jobs",
      siteName: "Veyrai",
      type: "website",
      images: [
        {
          url: "https://veyrai.world/veyrai-og-2026.png",
          width: 1200,
          height: 630,
          alt: "Veyrai Jobs — Tech Opportunities & AI Interview Preparation",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: "Veyrai Jobs — Tech Internships & Openings",
      description:
        "Explore verified tech jobs, internships, and fresher engineering openings at top companies. Search with zero login required and prepare with voice AI.",
      images: ["https://veyrai.world/veyrai-og-2026.png"],
      creator: "@Dilipchendra369",
    },
  };
}

export default async function JobsPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  const normalized = normalizeJobFilters(searchParams);

  let initialData: any = {
    jobs: [],
    total: 0,
    page: 1,
    limit: 12,
    totalPages: 1,
    categories: [],
    totalCompanies: 0,
    initialFetchFailed: false,
  };
  let session = null;

  try {
    const [fetchedJobs, fetchedSession] = await Promise.all([
      JobService.getPublishedJobs(normalized).catch((err) => {
        console.warn("[JobsPage Server Component] Handled job query issue gracefully:", err?.message);
        return null;
      }),
      getSession().catch(() => null),
    ]);

    if (fetchedJobs && Array.isArray(fetchedJobs.jobs)) {
      initialData = { ...fetchedJobs, initialFetchFailed: false };
    } else {
      initialData.initialFetchFailed = true;
    }
    session = fetchedSession;
  } catch (err: any) {
    console.warn("[JobsPage Server Component] Caught server error:", err?.message);
    initialData.initialFetchFailed = true;
  }

  const jobList = Array.isArray(initialData?.jobs) ? initialData.jobs : [];

  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Veyrai Jobs & Internships Hub",
    description:
      "Explore verified internships, fresher openings, and tech jobs at top companies. Search by skills, location, and experience with zero login required. Prepare with voice AI interviews.",
    url: "https://veyrai.world/jobs",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: jobList.length,
      itemListElement: jobList.map((job: any, idx: number) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `https://veyrai.world/jobs/${job.slug}`,
        name: `${job.title} at ${job?.company?.name || "Company"}`,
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
          search: normalized.search,
          category: normalized.category,
          workMode: normalized.workMode,
          employmentType: normalized.employmentType,
          experienceLevel: normalized.experienceLevel,
          location: normalized.location,
          hasReferral: normalized.hasReferral,
          sortBy: normalized.sortBy,
        }}
        isAuthenticated={Boolean(session?.userId)}
      />
    </>
  );
}
