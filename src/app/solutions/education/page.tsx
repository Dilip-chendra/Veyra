import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Veyrai for Universities & Colleges — Campus Placement AI Readiness",
  description:
    "Prepare graduating cohorts for technical, coding, and behavioral placements with structured AI voice interviews and departmental analytics.",
  alternates: { canonical: "https://veyrai.world/solutions/education" },
};

export default function EducationSolutionPage() {
  return (
    <CommercialPageLayout
      eyebrow="SOLUTIONS · HIGHER EDUCATION"
      headline="Scale Placement Cell Readiness Across Every Graduating Batch"
      subheadline="Give computer science, engineering, and MCA students unlimited realistic interview conditioning—combining spoken technical probing, compiler evaluation, and campus readiness tracking."
      heroVisual={{
        src: "/images/solutions/universities.webp",
        alt: "Conceptual illustration showing engineering students in a university lab completing placement readiness and batch AI interview assessments",
        width: 1024,
        height: 768,
      }}
      primaryCta={{ label: "Request Campus Pilot", href: "/book-demo?type=University%20%2F%20College" }}
      secondaryCta={{ label: "Preview University Brand Portal", href: "/white-label/demo" }}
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
      workflowsTitle="University Onboarding Sequence"
      workflows={[
        {
          step: "01",
          title: "Batch Sizing & Track Mapping",
          detail: "Confirm student headcount, target placement roles, and preferred faculty visibility structure.",
        },
        {
          step: "02",
          title: "Pilot Assessment Sprint",
          detail: "Run a structured baseline mock cycle across selected final-year students to measure readiness gaps.",
        },
        {
          step: "03",
          title: "Full Cohort & Brand Expansion",
          detail: "Roll out department-wide training or plan your custom university-branded interview hub.",
        },
      ]}
    />
  );
}
