import React from "react";
import type { Metadata } from "next";
import { JobService } from "@/lib/services/jobService";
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
    name: "Veyrai Jobs & Internships Hub",
    description:
      "Explore verified internships, fresher openings, and tech jobs at top companies. Search by skills, location, and experience with zero login required. Prepare with voice AI interviews.",
    url: "https://veyrai.world/jobs",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: initialData.jobs.length,
      itemListElement: initialData.jobs.map((job, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `https://veyrai.world/jobs/${job.slug}`,
        name: `${job.title} at ${job.company.name}`,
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
