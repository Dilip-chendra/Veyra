import React from "react";
import type { Metadata } from "next";
import { JobService } from "@/lib/services/jobService";
import { normalizeJobFilters } from "@/lib/services/jobSearchHelpers";
import { getSession } from "@/lib/auth";
import { JobsPortalClient } from "./JobsPortalClient";

export const revalidate = 60; // ISR cache revalidation every minute

export const metadata: Metadata = {
  title: "Veyrai Jobs — Discover Internships, Fresher & Software Engineering Jobs",
  description:
    "Explore verified internships, fresher openings, and tech jobs at top companies. Search by skills, location, and experience with zero login required. Prepare with voice AI interviews.",
  alternates: {
    canonical: "https://veyrai.world/jobs",
  },
  openGraph: {
    title: "Veyrai Jobs — Discover Tech Opportunities & Prepare with AI",
    description:
      "Explore verified internships, fresher openings, and tech jobs at leading technology companies. No login required to browse. Calibrate your skills with AI mock interviews.",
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
    title: "Veyrai Jobs — Discover Internships & Software Engineering Roles",
    description:
      "Search and browse genuine internships, fresher jobs, and remote engineering positions. Free public access with voice AI interview preparation.",
    images: ["https://veyrai.world/veyrai-og-2026.png"],
    creator: "@Dilipchendra369",
  },
};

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
