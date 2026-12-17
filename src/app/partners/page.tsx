import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Veyrai Partners & Custom Platform Alliances",
  description:
    "Partner with Veyrai to deliver AI technical interview platforms, assessment packages, and custom-branded portals for institutional and corporate clients.",
  alternates: { canonical: "https://veyrai.world/partners" },
};

export default function PartnersPage() {
  return (
    <CommercialPageLayout
      eyebrow="PARTNERS & ALLIANCES"
      headline="BUILD RECURRING OFFERINGS ON"
      italicWord="VEYRAI'S AI ENGINE."
      subheadline="We partner with EdTech operators, regional staffing consultancies, HR agencies, and campus networks who want to deliver modern AI interviewing without building speech models and sandboxes from scratch."
      heroVisual={{
        src: "/images/marketing/partners-resellers.webp",
        alt: "Partner collaboration around Veyrai's AI engine, with a co-branded learner platform and partner workspace",
        width: 1448,
        height: 1086,
      }}
      primaryCta={{ label: "Apply To Partner Program", href: "/book-demo?category=PARTNER_PROGRAM" }}
      secondaryCta={{ label: "Explore Brand Studio", href: "/white-label/demo" }}
      capabilitiesTitle="WHY AGENCIES PARTNER WITH VEYRAI."
      capabilitiesSubtitle="Focus on client relationships and outcomes while Veyrai powers core AI reliability."
      capabilities={[
        {
          badge: "CUSTOM BRAND ROUTE",
          title: "Your Identity Front & Center",
          description: "Present cohesive assessment portals and scorecards tailored to partner or end-client identities.",
        },
        {
          badge: "Zero R&D Overhead",
          title: "Full Stack AI & Compilers Included",
          description: "Voice synthesis, live coding execution, resume probing, and structured grading delivered as one platform.",
        },
        {
          badge: "Regional Flexibility",
          title: "India & Global Consultation",
          description: "Direct support for both Indian institutional volumes (INR / Razorpay) and upcoming international rollout.",
        },
      ]}
      workflowsTitle="Partner Onboarding Track"
      workflows={[
        {
          step: "01",
          title: "Submit Partner Scope",
          detail: "Share your client vertical, geography, and target monthly interview volume via our commercial intake.",
        },
        {
          step: "02",
          title: "Co-Brand Strategy Session",
          detail: "Review live demo accounts, custom brand milestones, and commercial seat tiers.",
        },
        {
          step: "03",
          title: "Launch First Client Cohort",
          detail: "Deliver structured technical assessments backed by dedicated founder support.",
        },
      ]}
    />
  );
}
