import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai for Coding Academies & Training Institutes" },
  description:
    "Deliver realistic AI mock interviews, compiler drills, and verified scorecards for bootcamps, coaching centers, and placement training institutes.",
  alternates: { canonical: "https://veyrai.world/solutions/training" },
};

export default function TrainingSolutionPage() {
  return (
    <CommercialPageLayout
      breadcrumbs={[
        { name: "Veyrai", path: "/" },
        { name: "Solutions", path: "/business" },
        { name: "Coding Academies & Training", path: "/solutions/training" },
      ]}
      eyebrow="SOLUTIONS · TRAINING & COACHING"
      headline="Turn Course Completion Into Verified Interview Confidence"
      subheadline="Move beyond static quizzes. Give learners hands-on technical interviews with voice follow-ups, code execution inspection, and clear readiness evidence under your training methodology."
      heroVisual={{
        src: "/images/solutions/coaching-academies.webp",
        alt: "Conceptual illustration of a training academy learner with headphones and microphone practicing live coding, mock interviews, and receiving personal feedback",
        width: 1024,
        height: 768,
      }}
      primaryCta={{ label: "Create Your Academy Workspace", href: "/create-organization?type=TRAINING_INSTITUTE" }}
      secondaryCta={{ label: "Open Brand Studio", href: "/white-label/demo" }}
      tertiaryCta={{ label: "Request Demo", href: "/book-demo?type=Training%20Academy" }}
      capabilitiesTitle="Designed for Coding Bootcamps & Placement Academies"
      capabilitiesSubtitle="Scale mentor bandwidth with consistent AI technical evaluation."
      capabilities={[
        {
          badge: "Adaptive Voice",
          title: "24/7 Practice Availability",
          description: "Learners practice technical and behavioral interviews anytime without waiting for human mock scheduler bottlenecks.",
        },
        {
          badge: "Coding Rigor",
          title: "Algorithmic Probing",
          description: "Questions adapt dynamically to student code submissions and verbal explanations.",
        },
        {
          badge: "Graduated Feedback",
          title: "7-Day Improvement Focus",
          description: "Scorecards pinpoint weak concepts so instructors know exactly which topics require coaching.",
        },
      ]}
      workflowsTitle="Self-Service Rollout for Training Centers"
      workflows={[
        {
          step: "01",
          title: "Create Academy Workspace Free",
          detail: "Provision your dedicated academy workspace, branded portal, and starter assessment templates immediately with zero approval delay.",
        },
        {
          step: "02",
          title: "Import Batches & Customize Assessments",
          detail: "Upload student cohorts via CSV, tune coding & voice questions in Assessment Studio, and generate hosted assessment links.",
        },
        {
          step: "03",
          title: "Integrate API & Monitor Progress",
          detail: "Use automated Sandbox API credentials and developer docs to embed mock rounds straight inside your LMS.",
        },
      ]}
    />
  );
}
