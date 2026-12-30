import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai for Recruitment Teams & Staffing Agencies" },
  description:
    "Pre-vet engineering candidates with autonomous AI voice screening, code execution checks, and transcript-cited hiring scorecards.",
  alternates: { canonical: "https://veyrai.world/solutions/recruitment" },
};

export default function RecruitmentSolutionPage() {
  return (
    <CommercialPageLayout
      breadcrumbs={[
        { name: "Veyrai", path: "/" },
        { name: "Solutions", path: "/business" },
        { name: "Recruitment & Staffing", path: "/solutions/recruitment" },
      ]}
      eyebrow="SOLUTIONS · RECRUITMENT & STAFFING"
      headline="Evaluate Real Engineering Depth Before Scheduling Senior Panels"
      subheadline="Screen applicants systematically with spoken technical probing and verified coding sandboxes—delivering comparable shortlists without exhausting core engineering interviewers."
      heroVisual={{
        src: "/images/solutions/recruitment-staffing.webp",
        alt: "Conceptual illustration of a recruitment specialist reviewing structured candidate assessments, interview evidence, and a hiring shortlist",
        width: 1024,
        height: 768,
      }}
      primaryCta={{ label: "Start Assessing Candidates", href: "/create-organization?type=RECRUITMENT_AGENCY" }}
      secondaryCta={{ label: "Explore Employer Hub", href: "/company" }}
      tertiaryCta={{ label: "Request Demo", href: "/book-demo?type=Recruitment%20Agency" }}
      statusNotice="Self-service onboarding active with free initial assessments, candidate cohort management, and instant Sandbox API credentials."
      capabilitiesTitle="Built for High-Volume & Boutique Technical Recruiting"
      capabilitiesSubtitle="Filter shallow keyword resumes from genuinely capable engineers."
      capabilities={[
        {
          badge: "Zero Bias Screening",
          title: "Consistent First-Round Rubric",
          description: "Evaluate candidates against role-calibrated criteria with verifiable conversation logs.",
        },
        {
          badge: "Deep Probing",
          title: "Follow-Ups That Test Understanding",
          description: "Detects memorized buzzwords by drilling into edge cases, scaling bottlenecks, and complexity.",
        },
        {
          badge: "Evidence Briefs",
          title: "Shareable Client Scorecards",
          description: "Send structured technical summaries alongside candidate submissions to accelerate hiring decisions.",
        },
      ]}
      workflowsTitle="Hiring Workflow Integration"
      workflows={[
        {
          step: "01",
          title: "Define Role Benchmark",
          detail: "Specify seniority, stack, coding depth, and must-verify system concepts.",
        },
        {
          step: "02",
          title: "Run Structured Screening",
          detail: "Applicants complete focused AI voice and live coding rounds on desktop or mobile.",
        },
        {
          step: "03",
          title: "Shortlist With Evidence",
          detail: "Advance top performers directly to final engineering rounds backed by transcript proof.",
        },
      ]}
    />
  );
}
