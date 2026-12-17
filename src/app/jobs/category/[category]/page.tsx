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

const VIRTUAL_CATEGORY_FALLBACKS: Record<string, { id: string; slug: string; name: string; description: string }> = {
  "fresher-jobs": {
    id: "fresher-jobs",
    slug: "fresher-jobs",
    name: "Fresher Tech Jobs",
    description: "Entry-level software engineering, fresher developer jobs, and graduate technical openings across startups and enterprise teams.",
  },
  "internships": {
    id: "internships",
    slug: "internships",
    name: "Student Internships",
    description: "Verified engineering, product, and data science internships for students and recent graduates.",
  },
  "software-engineering": {
    id: "software-engineering",
    slug: "software-engineering",
    name: "Software Engineering",
    description: "Full-stack, backend, frontend, and systems engineering positions with verified technical interview prep.",
  },
  "remote-jobs": {
    id: "remote-jobs",
    slug: "remote-jobs",
    name: "Remote Opportunities",
    description: "Verified remote engineering and technical positions open for distributed applicants.",
  },
  "ai-ml-jobs": {
    id: "ai-ml-jobs",
    slug: "ai-ml-jobs",
    name: "AI & Machine Learning Jobs",
    description: "Applied AI, LLM engineering, machine learning, and data science roles.",
  },
};

const getCategoryCached = cache(async (slug: string) => {
  const clean = slug.toLowerCase().trim();
  const dbCat = await db.jobCategory.findUnique({ where: { slug: clean } }).catch(() => null);
  return dbCat || VIRTUAL_CATEGORY_FALLBACKS[clean] || null;
});

export async function generateMetadata(props: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category: categorySlug } = await props.params;
  const now = new Date();
  const category = await getCategoryCached(categorySlug);

  if (!category) {
    return {
      title: "Job Category Not Found | Veyrai Jobs",
      description: "Browse curated tech jobs and internships on Veyrai Jobs.",
      robots: { index: false, follow: false },
    };
  }

  const activeCount = await db.job
    .count({
      where: {
        status: "PUBLISHED",
        deletedAt: null,
        OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: now } }],
        AND: [{ OR: [{ categoryId: category.id }, { categories: { contains: category.slug } }] }],
      },
    })
    .catch(() => 1);

  const title = { absolute: `${category.name} in India & Remote | Veyrai Jobs` };
  const description = `${category.description || `Browse verified ${category.name} openings at top companies.`} Compare experience levels, locations, and prepare with AI.`;

  return {
    title,
    description,
    robots: activeCount > 0 ? { index: true, follow: true } : { index: false, follow: true },
    alternates: {
      canonical: `https://veyrai.world/jobs/category/${category.slug}`,
    },
    openGraph: {
      title: `${category.name} in India & Remote | Veyrai Jobs`,
      description,
      url: `https://veyrai.world/jobs/category/${category.slug}`,
      siteName: "Veyrai Jobs",
      type: "website",
      images: [{ url: "https://veyrai.world/veyrai-og-2026.png", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: `${category.name} in India & Remote | Veyrai Jobs`,
      description,
      images: ["https://veyrai.world/veyrai-og-2026.png"],
      creator: "@Dilipchendra369",
    },
  };
}

export default async function CategoryJobsPage(props: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { category: categorySlug } = await props.params;
  const searchParams = await props.searchParams;

  const category = await getCategoryCached(categorySlug);
  if (!category) {
    notFound();
  }

  const search = typeof searchParams.search === "string" ? searchParams.search : undefined;
  const workMode = typeof searchParams.workMode === "string" ? searchParams.workMode : undefined;
  const employmentType = typeof searchParams.employmentType === "string" ? searchParams.employmentType : undefined;
  const experienceLevel = typeof searchParams.experienceLevel === "string" ? searchParams.experienceLevel : undefined;
  const location = typeof searchParams.location === "string" ? searchParams.location : undefined;
  const sortBy = (typeof searchParams.sortBy === "string" ? searchParams.sortBy : "newest") as any;
  const page = typeof searchParams.page === "string" ? Number(searchParams.page) : 1;

  const [initialData, session] = await Promise.all([
    JobService.getPublishedJobs({
      category: category.slug,
      search,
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
    name: `${category.name} Openings`,
    description: category.description || `Browse verified ${category.name} openings at top companies.`,
    url: `https://veyrai.world/jobs/category/${category.slug}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: initialData.jobs.length,
      itemListElement: initialData.jobs.map((job, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `https://veyrai.world/jobs/${job.slug}`,
        name: `${job.title} at ${job.company?.name || "Hiring Company"}`,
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
        name: category.name,
        item: `https://veyrai.world/jobs/category/${category.slug}`,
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
          category: category.slug,
          search,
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
