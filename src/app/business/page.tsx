import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai for Business — AI Candidate Screening & Evaluation" },
  description:
    "Deploy autonomous AI voice screening, live coding assessments, and evidence-grounded candidate scorecards for engineering hiring teams, universities, and academies.",
  alternates: { canonical: "https://veyrai.world/business" },
};

export default function BusinessPage() {
  return (
    <CommercialPageLayout
      breadcrumbs={[
        { name: "Veyrai", path: "/" },
        { name: "Veyrai for Business", path: "/business" },
      ]}
      eyebrow="VEYRAI FOR BUSINESS"
      headline="SCALE ENGINEERING SCREENING WITHOUT LOWERING"
      italicWord="YOUR TECHNICAL BAR."
      subheadline="Automate structured first-round voice interviews, verify coding fluency inside real browser sandboxes, and shortlist candidates using verbatim transcript evidence."
      primaryCta={{ label: "Get Started Free", href: "/create-organization?type=BUSINESS_COMPANY" }}
      secondaryCta={{ label: "Put Your Brand On It", href: "/white-label/demo" }}
      tertiaryCta={{ label: "Request Demo", href: "/book-demo" }}
      statusNotice="Self-service onboarding live · Free initial usage allocation, dedicated workspace & automated Sandbox API credentials."
      capabilitiesTitle="BUILT FOR TECHNICAL HIRING TEAMS."
      capabilitiesSubtitle="Consistent depth across hundreds of applicants—zero scheduling friction."
      capabilities={[
        {
          badge: "LIVE CORE",
          title: "Autonomous Technical Interrogation",
          description:
            "Every applicant goes through adaptive spoken probing tuned to real engineering depth rather than keyword resume guesswork.",
        },
        {
          badge: "INTERVIEW RESULTS",
          title: "Comparable Candidate Scorecards",
          description:
            "Inspect architectural tradeoffs, spoken articulation, and code behavior backed by verbatim citations—zero black-box ratings.",
        },
        {
          badge: "SANDBOX IDE",
          title: "Live Multi-Language Verification",
          description:
            "Assess real algorithm compilation in Java, Python, C, C++, and JavaScript while candidates explain time complexity aloud.",
        },
        {
          badge: "LIVE PORTAL",
          title: "Employer Role & Pipeline Hub",
          description:
            "Publish verified openings, manage technical applications, and track completion states inside the active Employer Portal.",
        },
        {
          badge: "PROCTORED FLOW",
          title: "Focused Interview Environment",
          description:
            "LiveRoom workflows preserve structured session pacing across voice, live coding, and system architecture tracks.",
        },
        {
          badge: "YOUR BRAND",
          title: "Upgradeable To Your Own Platform",
          description:
            "When ready to present interviews under your own organizational emblem and domain feel, graduate seamlessly via Brand Studio.",
        },
      ]}
      workflowsTitle="Commercial Deployment Process"
      workflows={[
        {
          step: "01",
          title: "Align on Roles & Rubrics",
          detail: "Share your target skills, monthly interview volume, and evaluation format during a tailored demo.",
        },
        {
          step: "02",
          title: "Pilot With Real Candidates",
          detail: "Launch structured interview tracks quickly via the existing Veyrai employer workflow with direct support.",
        },
        {
          step: "03",
          title: "Scale & Customize Branding",
          detail: "Expand across cohorts or graduate cleanly to custom organizational branding as volume grows.",
        },
      ]}
    />
  );
}
