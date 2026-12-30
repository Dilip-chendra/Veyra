import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai for Universities — Campus Placement AI Readiness" },
  description:
    "Prepare graduating cohorts for technical, coding, and behavioral placements with structured AI voice interviews and departmental analytics.",
  alternates: { canonical: "https://veyrai.world/solutions/education" },
};

export default function EducationSolutionPage() {
  return (
    <CommercialPageLayout
      breadcrumbs={[
        { name: "Veyrai", path: "/" },
        { name: "Solutions", path: "/business" },
        { name: "Universities & Colleges", path: "/solutions/education" },
      ]}
      eyebrow="SOLUTIONS · HIGHER EDUCATION"
      headline="Scale Placement Cell Readiness Across Every Graduating Batch"
      subheadline="Give computer science, engineering, and MCA students unlimited realistic interview conditioning—combining spoken technical probing, compiler evaluation, and campus readiness tracking."
      heroVisual={{
        src: "/images/solutions/universities.webp",
        alt: "Conceptual illustration showing engineering students in a university lab completing placement readiness and batch AI interview assessments",
        width: 1024,
        height: 768,
      }}
      primaryCta={{ label: "Get Started Free", href: "/create-organization?type=UNIVERSITY_COLLEGE" }}
      secondaryCta={{ label: "Preview University Brand Portal", href: "/white-label/demo" }}
      tertiaryCta={{ label: "Request Demo", href: "/book-demo?type=University%20%2F%20College" }}
      capabilitiesTitle="Campus Placement Capabilities"
      capabilitiesSubtitle="Engineered for training & placement departments, deans, and technical clubs."
      capabilities={[
        {
          badge: "Cohort Readiness",
          title: "Role-Specific Placement Tracks",
          description: "Configure interviews aligned to software engineering, AI/ML, full-stack, and core foundational tracks.",
        },
        {
          badge: "Code & DSA",
          title: "Browser-Based Live Compilers",
          description: "Evaluate practical fluency across Java, Python, C, C++, and JavaScript with spoken reasoning checks.",
        },
        {
          badge: "Resume Verification",
          title: "Project Authenticity Defense",
          description: "Probe final-year capstone and internship projects so students learn to justify real architecture decisions.",
        },
        {
          badge: "Evidence Reports",
          title: "Consistent Placement Scorecards",
          description: "Provide students and mentors actionable competency breakdowns instead of generic subjective pass/fail marks.",
        },
        {
          badge: "INSTITUTIONAL IDENTITY",
          title: "Your Own Campus Portal Look",
          description: "Visualize your university emblem and student portal experience inside Brand Studio before rollout.",
        },
        {
          badge: "Student Experience",
          title: "Preserved Access Pathways",
          description: "Students can also access curated engineering job listings and preparation tools across mobile and desktop.",
        },
      ]}
      workflowsTitle="Self-Service University Onboarding"
      workflows={[
        {
          step: "01",
          title: "Instant Workspace Creation",
          detail: "Register your institution in under two minutes with automated Sandbox API credentials and a free starter batch allowance — no manual approval wait.",
        },
        {
          step: "02",
          title: "Cohort CSV Import & Launch",
          detail: "Import placement students via CSV or mint single-use hosted interview links under your own branded portal.",
        },
        {
          step: "03",
          title: "Track Scorecards & Scale",
          detail: "Review technical depth scorecards, code playback, and upgrade seamlessly when departmental volume grows.",
        },
      ]}
    />
  );
}
