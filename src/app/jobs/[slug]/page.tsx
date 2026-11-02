import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JobService } from "@/lib/services/jobService";
import { getSession } from "@/lib/auth";
import { JobDetailView } from "@/components/jobs/JobDetailView";

export const revalidate = 60; // Revalidate every minute

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await props.params;
  const data = await JobService.getJobBySlug(slug);
  if (!data?.job) {
    return {
      title: "Job Listing | Veyrai Jobs",
      description: "Discover tech opportunities and internships on Veyrai Jobs.",
    };
  }

  const { job } = data;
  const title = `${job.title} at ${job.company.name} | Veyrai Jobs`;
  const description = `${job.title} opening at ${job.company.name} in ${job.location}. ${job.experienceRequirement || job.experienceLevel}. Read full job description and prepare with AI.`;

  return {
    title,
    description,
    alternates: {
      canonical: `https://veyrai.world/jobs/${job.slug}`,
    },
    openGraph: {
      title,
      description,
      url: `https://veyrai.world/jobs/${job.slug}`,
      siteName: "Veyrai Jobs",
      type: "website",
      images: [
        {
          url: "https://veyrai.world/veyrai-og-2026.png",
          width: 1200,
          height: 630,
          alt: `${job.title} at ${job.company.name}`,
        },
      ],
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

export default async function JobDetailPage(props: { params: Promise<{ slug: string }> }) {
  const { slug } = await props.params;
  const [data, session] = await Promise.all([
    JobService.getJobBySlug(slug),
    getSession(),
  ]);

  if (!data?.job) {
    notFound();
  }

  const { job } = data;

  // Google JobPosting Structured Data (JSON-LD)
  let skillsArray: string[] = [];
  try {
    skillsArray = JSON.parse(job.requiredSkills || "[]");
  } catch {}

  // Resolve valid logo URL (avoid prepending domain to full URLs or data URIs)
  let orgLogo: string = "https://veyrai.world/logo.png";
  if (job.company.logoUrl) {
    if (job.company.logoUrl.startsWith("http")) {
      orgLogo = job.company.logoUrl;
    } else if (job.company.logoUrl.startsWith("/")) {
      orgLogo = `https://veyrai.world${job.company.logoUrl}`;
    }
  }

  // Calculate validThrough (default to 90 days from datePosted if no explicit deadline)
  const datePosted = job.createdAt ? new Date(job.createdAt) : new Date();
  const validThrough = job.applicationDeadline
    ? new Date(job.applicationDeadline).toISOString()
    : new Date(datePosted.getTime() + 90 * 24 * 60 * 60 * 1000).toISOString();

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
        .map((n) => parseInt(n.replace(/,/g, ""), 10))
        .filter((n) => !isNaN(n) && n > 0);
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

  const jobPostingJsonLd = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.aboutRole || `${job.title} opening at ${job.company.name}`,
    datePosted: datePosted.toISOString(),
    validThrough,
    employmentType: schemaEmploymentType,
    hiringOrganization: {
      "@type": "Organization",
      name: job.company.name,
      sameAs: job.company.websiteUrl || undefined,
      logo: orgLogo,
    },
    identifier: {
      "@type": "PropertyValue",
      name: job.company.name,
      value: job.id,
    },
    jobLocation:
      job.workMode === "REMOTE"
        ? {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressCountry: "IN",
            },
          }
        : {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: job.location,
              addressCountry: "IN",
            },
          },
    applicantLocationRequirements:
      job.workMode === "REMOTE" ? { "@type": "Country", name: "India" } : undefined,
    jobLocationType: job.workMode === "REMOTE" ? "TELECOMMUTE" : undefined,
    directApply: true,
    baseSalary: baseSalarySchema,
    skills: skillsArray.length > 0 ? skillsArray.join(", ") : undefined,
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
        name: job.category?.name || "Category",
        item: `https://veyrai.world/jobs/category/${job.category?.slug || "software-engineering"}`,
      },
      {
        "@type": "ListItem",
        position: 4,
        name: `${job.title} at ${job.company.name}`,
        item: `https://veyrai.world/jobs/${job.slug}`,
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jobPostingJsonLd) }}
      />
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
