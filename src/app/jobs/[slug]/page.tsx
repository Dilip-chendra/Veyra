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

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.aboutRole,
    datePosted: job.createdAt.toISOString(),
    validThrough: job.applicationDeadline ? job.applicationDeadline.toISOString() : undefined,
    employmentType: job.employmentType === "FULL_TIME" ? "FULL_TIME" : job.employmentType === "INTERNSHIP" ? "INTERN" : "OTHER",
    hiringOrganization: {
      "@type": "Organization",
      name: job.company.name,
      sameAs: job.company.websiteUrl || undefined,
      logo: job.company.logoUrl ? `https://veyrai.world${job.company.logoUrl}` : undefined,
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: job.location,
        addressCountry: "IN",
      },
    },
    applicantLocationRequirements: job.workMode === "REMOTE" ? { "@type": "Country", name: "India" } : undefined,
    jobLocationType: job.workMode === "REMOTE" ? "TELECOMMUTE" : undefined,
    skills: skillsArray.join(", "),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <JobDetailView
        initialData={data}
        isAuthenticated={Boolean(session?.userId)}
      />
    </>
  );
}
