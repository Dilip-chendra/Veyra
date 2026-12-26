import React, { cache } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { JobService } from "@/lib/services/jobService";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { JobDetailView } from "@/components/jobs/JobDetailView";
import { parseJobSections } from "@/lib/data/jobSections";
import { buildJobPostingLocationSchema } from "@/lib/data/jobPostalAddress";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

// Deduplicate identical tombstone, redirect, and job DB lookups across generateMetadata and page render
const resolveJobSlugOnce = cache(async (slug: string) => {
  const tombstone = await db.deletedJobSlug
    .findUnique({ where: { slug } })
    .catch(() => null);
  if (tombstone) {
    return { status: "TOMBSTONE" as const, data: null, redirectTo: null };
  }

  const redirectRecord = await db.jobSlugRedirect
    .findUnique({ where: { fromSlug: slug } })
    .catch(() => null);
  if (redirectRecord && redirectRecord.toSlug && redirectRecord.toSlug !== slug) {
    const targetData = await JobService.getJobBySlug(redirectRecord.toSlug).catch(() => null);
    if (targetData?.job) {
      return { status: "REDIRECT" as const, data: null, redirectTo: redirectRecord.toSlug };
    }
    return { status: "NOT_FOUND" as const, data: null, redirectTo: null };
  }

  const data = await JobService.getJobBySlug(slug, null).catch(() => null);
  if (!data?.job) {
    return { status: "NOT_FOUND" as const, data: null, redirectTo: null };
  }
  return { status: "FOUND" as const, data, redirectTo: null };
});

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await props.params;
  const resolved = await resolveJobSlugOnce(slug);

  if (resolved.status === "REDIRECT" && resolved.redirectTo) {
    permanentRedirect(`/jobs/${resolved.redirectTo}`);
  }

  if (resolved.status !== "FOUND" || !resolved.data?.job) {
    return {
      title: "Job Not Found | Veyrai Jobs",
      description: "This job listing is no longer available on Veyrai Jobs.",
      robots: { index: false, follow: false },
    };
  }

  const { job } = resolved.data;
  const companyName = job.company?.name || "Hiring Organization";
  const isExpired =
    job.status !== "PUBLISHED" ||
    Boolean(job.applicationDeadline && new Date(job.applicationDeadline) < new Date());

  const title = {
    absolute: `${job.title} at ${companyName} | Veyrai Jobs`,
  };
  const workModeLabel =
    job.workMode === "REMOTE"
      ? "Remote"
      : job.workMode === "HYBRID"
      ? "Hybrid"
      : job.workMode === "ONSITE"
      ? "On-site"
      : "Work Mode Not Specified";
  const description = `${job.title} opening at ${companyName} in ${job.location} (${workModeLabel}). ${job.experienceRequirement || job.experienceLevel}. View requirements, skills, and prepare with Veyrai AI.`;

  return {
    title,
    description,
    robots: isExpired
      ? { index: false, follow: true } // De-index expired jobs cleanly per Google recommendations
      : { index: true, follow: true },
    alternates: {
      canonical: `https://veyrai.world/jobs/${job.slug}`,
    },
    openGraph: {
      title: `${job.title} at ${companyName} | Veyrai Jobs`,
      description,
      url: `https://veyrai.world/jobs/${job.slug}`,
      siteName: "Veyrai Jobs",
      type: "website",
      images: [
        {
          url: "https://veyrai.world/veyrai-og-2026.png",
          width: 1200,
          height: 630,
          alt: `${job.title} at ${companyName}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${job.title} at ${companyName} | Veyrai Jobs`,
      description,
      images: ["https://veyrai.world/veyrai-og-2026.png"],
      creator: "@Dilipchendra369",
    },
  };
}

export default async function JobDetailPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const resolved = await resolveJobSlugOnce(slug);

  if (resolved.status === "REDIRECT" && resolved.redirectTo) {
    permanentRedirect(`/jobs/${resolved.redirectTo}`);
  }

  if (resolved.status !== "FOUND" || !resolved.data?.job) {
    notFound();
  }

  const session = await getSession();
  let data = resolved.data;
  if (session?.userId) {
    const [saved, app] = await Promise.all([
      db.savedJob.findUnique({
        where: { userId_jobId: { userId: session.userId, jobId: resolved.data.job.id } },
        select: { id: true },
      }).catch(() => null),
      db.jobApplication.findUnique({
        where: { userId_jobId: { userId: session.userId, jobId: resolved.data.job.id } },
        select: { status: true },
      }).catch(() => null),
    ]);
    data = {
      ...resolved.data,
      isSaved: Boolean(saved),
      applicationStatus: app?.status || null,
    };
  }

  const { job } = data;

  const isExpired =
    job.status !== "PUBLISHED" ||
    Boolean(job.applicationDeadline && new Date(job.applicationDeadline) < new Date());

  // Google JobPosting Structured Data (JSON-LD)
  // Per Google Search Central:
  // - NEVER output JobPosting structured data if the job is expired, filled, or unpublished.
  // - validThrough MUST only use genuine employer application deadlines; no automatic 90-day expiry.
  // - directApply MUST only be true if application happens on-platform (DIRECT_VEYRAI).
  let jobPostingJsonLd: any = null;

  if (!isExpired) {
    let skillsArray: string[] = [];
    try {
      skillsArray = JSON.parse(job.requiredSkills || "[]");
    } catch {}

    // Resolve valid logo URL (avoid prepending domain to full URLs or data URIs)
    let orgLogo: string = "https://veyrai.world/logo.png";
    if (job.company?.logoUrl) {
      if (job.company.logoUrl.startsWith("http") || job.company.logoUrl.startsWith("data:")) {
        orgLogo = job.company.logoUrl;
      } else if (job.company.logoUrl.startsWith("/")) {
        orgLogo = `https://veyrai.world${job.company.logoUrl}`;
      }
    }

    const parsedCreated = job.createdAt ? new Date(job.createdAt) : new Date();
    const datePosted = isNaN(parsedCreated.getTime()) ? new Date() : parsedCreated;

    // Use actual application deadline ONLY (do not invent 90-day expiry)
    const parsedDeadline = job.applicationDeadline ? new Date(job.applicationDeadline) : null;
    const validThrough =
      parsedDeadline && !isNaN(parsedDeadline.getTime()) ? parsedDeadline.toISOString() : undefined;

    // Normalize employmentType according to schema.org
    const employmentTypeMap: Record<string, string> = {
      FULL_TIME: "FULL_TIME",
      INTERNSHIP: "INTERN",
      PART_TIME: "PART_TIME",
      CONTRACT: "CONTRACTOR",
    };
    const schemaEmploymentType = employmentTypeMap[job.employmentType] || "FULL_TIME";

    // Parse salary if available
    let baseSalarySchema: any = undefined;
    if (job.salaryRange) {
      const isMonthly = /month/i.test(job.salaryRange);
      const numbers = job.salaryRange.match(/[\d,]+/g);
      if (numbers && numbers.length > 0) {
        const cleanNums = numbers
          .map((n: string) => parseInt(n.replace(/,/g, ""), 10))
          .filter((n: number) => !isNaN(n) && n > 0);
        if (cleanNums.length === 1) {
          baseSalarySchema = {
            "@type": "MonetaryAmount",
            currency: job.salaryCurrency || "INR",
            value: {
              "@type": "QuantitativeValue",
              value: cleanNums[0],
              unitText: isMonthly ? "MONTH" : "YEAR",
            },
          };
        } else if (cleanNums.length >= 2) {
          baseSalarySchema = {
            "@type": "MonetaryAmount",
            currency: job.salaryCurrency || "INR",
            value: {
              "@type": "QuantitativeValue",
              minValue: Math.min(cleanNums[0], cleanNums[1]),
              maxValue: Math.max(cleanNums[0], cleanNums[1]),
              unitText: isMonthly ? "MONTH" : "YEAR",
            },
          };
        }
      }
    }

    // directApply: only true if application flow happens on-platform
    const directApply = job.applicationType === "DIRECT_VEYRAI";

    // Build role-specific description matching rendered page content
    const parsedSections = parseJobSections(job);
    let fullDescriptionHtml = `<p>${(job.aboutRole || "").replace(/\n/g, "<br/>")}</p>`;
    for (const sec of parsedSections) {
      if (sec.contentType === "list" && sec.items.length > 0) {
        fullDescriptionHtml += `<h3>${sec.title}</h3><ul>${sec.items.map((it: string) => `<li>${it}</li>`).join("")}</ul>`;
      } else if (sec.contentType === "tags" && sec.items.length > 0) {
        fullDescriptionHtml += `<h3>${sec.title}</h3><p>${sec.items.join(", ")}</p>`;
      } else if (sec.contentType === "text" && sec.content) {
        fullDescriptionHtml += `<h3>${sec.title}</h3><p>${sec.content.replace(/\n/g, "<br/>")}</p>`;
      }
    }

    const safeCompanyName = job.company?.name || "Hiring Organization";

    jobPostingJsonLd = {
      "@context": "https://schema.org",
      "@type": "JobPosting",
      title: job.title,
      description: fullDescriptionHtml,
      datePosted: datePosted.toISOString(),
      ...(validThrough ? { validThrough } : {}),
      employmentType: schemaEmploymentType,
      hiringOrganization: {
        "@type": "Organization",
        name: safeCompanyName,
        sameAs: job.company?.websiteUrl || undefined,
        logo: orgLogo,
      },
      identifier: {
        "@type": "PropertyValue",
        name: safeCompanyName,
        value: job.id,
      },
      ...(() => {
        const loc = buildJobPostingLocationSchema({
          workMode: job.workMode,
          location: job.location,
          streetAddress: job.streetAddress,
          addressLocality: job.addressLocality,
          addressRegion: job.addressRegion,
          postalCode: job.postalCode,
          addressCountry: job.addressCountry,
          applicantLocationRequirements: job.applicantLocationRequirements,
          company: job.company,
        });
        return {
          ...(loc.jobLocation ? { jobLocation: loc.jobLocation } : {}),
          ...(loc.jobLocationType ? { jobLocationType: loc.jobLocationType } : {}),
          ...(loc.applicantLocationRequirements
            ? { applicantLocationRequirements: loc.applicantLocationRequirements }
            : {}),
        };
      })(),
      ...(directApply ? { directApply: true } : {}),
      baseSalary: baseSalarySchema,
      skills: skillsArray.length > 0 ? skillsArray.join(", ") : undefined,
    };
  }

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
        name: job.category?.name || "Category",
        item: `https://veyrai.world/jobs/category/${job.category?.slug || "software-engineering"}`,
      },
      {
        "@type": "ListItem",
        position: 4,
        name: `${job.title} at ${job.company?.name || "Hiring Organization"}`,
        item: `https://veyrai.world/jobs/${job.slug}`,
      },
    ],
  };

  return (
    <>
      {jobPostingJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jobPostingJsonLd) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsJsonLd) }}
      />
      <JobDetailView
        initialData={data}
        isAuthenticated={Boolean(session?.userId)}
      />
    </>
  );
}
