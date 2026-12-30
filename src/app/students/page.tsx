import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai for Individuals — Voice AI Interviews & Verified Jobs" },
  description:
    "Prepare for software engineering, AI/ML, and system design interviews with adaptive voice interviews, five live compilers, and verified hiring listings.",
  alternates: { canonical: "https://veyrai.world/students" },
};

export default function StudentsPage() {
  return (
    <CommercialPageLayout
      breadcrumbs={[
        { name: "Veyrai", path: "/" },
        { name: "Veyrai for Individuals", path: "/students" },
      ]}
      eyebrow="VEYRAI FOR INDIVIDUALS"
      headline="Master Technical Interviews Under Realistic Engineering Probing"
      subheadline="Practice spoken technical, coding, behavioral, and system design rounds with sub-200ms conversational AI directors. Verify your problem solving inside five browser compilers and receive structured, transcript-cited scorecards."
      primaryCta={{ label: "Start Free Practice", href: "/signup" }}
      secondaryCta={{ label: "Browse Open Jobs & Internships", href: "/jobs" }}
      statusNotice="Founding candidate access and individual practice tracks remain fully preserved."
      capabilitiesTitle="Everything Engineers Need to Prepare & Stand Out"
      capabilitiesSubtitle="Focused modules designed to expose weaknesses before real hiring interviews."
      capabilities={[
        {
          badge: "Voice AI",
          title: "Natural Spoken Technical Interviews",
          description:
            "Hold real-time engineering discussions with adaptive probing that responds to your reasoning rather than fixed static prompt lists.",
        },
        {
          badge: "Live IDE",
          title: "5-Language Compiler Sandbox",
          description:
            "Write and validate solutions in Java 22, Python 3, C, C++20, and JavaScript while discussing algorithmic complexity.",
        },
        {
          badge: "Resume & GitHub",
          title: "Project & Claim Verification",
          description:
            "Defend architecture choices drawn directly from your resume claims and public repositories.",
        },
        {
          badge: "System Design",
          title: "Distributed Architecture Defense",
          description:
            "Practice capacity planning, caching trade-offs, database partitioning, and failure recovery under pressure.",
        },
        {
          badge: "Verified Scorecards",
          title: "Evidence-Grounded Feedback",
          description:
            "Receive transparent competency breakdowns anchored to verbatim transcript moments plus PDF scorecards.",
        },
        {
          badge: "Career Ecosystem",
          title: "Jobs, Internships & Referral Passes",
          description:
            "Explore active engineering job listings, earn free interview credits through referrals, and track readiness over time.",
        },
      ]}
      workflowsTitle="How Individual Practice Works"
      workflows={[
        {
          step: "01",
          title: "Create Account & Pick Track",
          detail: "Sign up quickly via Email OTP or OAuth, select your target engineering role, and upload your resume.",
        },
        {
          step: "02",
          title: "Complete Live Voice or Coding Round",
          detail: "Interact naturally with AI evaluators across voice dialogue, live algorithm problems, and design prompts.",
        },
        {
          step: "03",
          title: "Review Scorecard & Close Gaps",
          detail: "Inspect transcript-grounded strengths, missed concepts, and repeatable follow-up drills.",
        },
      ]}
      faqs={[
        {
          q: "Is student pricing or free access affected by business launches?",
          a: "No. Existing candidate accounts, free practice allowances, founding access rules, and Razorpay packs remain untouched.",
        },
        {
          q: "Can I use online compilers without starting a full voice interview?",
          a: "Yes. Standalone browser compilers are available directly under Developer Tools.",
        },
      ]}
    />
  );
}
