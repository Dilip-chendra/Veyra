import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai Partners & Custom Platform Alliances" },
  description:
    "Partner with Veyrai to deliver AI technical interview platforms, assessment packages, and custom-branded portals for institutional and corporate clients.",
  alternates: { canonical: "https://veyrai.world/partners" },
};

export default function PartnersPage() {
  return (
    <CommercialPageLayout
      breadcrumbs={[
        { name: "Veyrai", path: "/" },
        { name: "Veyrai for Business", path: "/business" },
        { name: "Partners & Alliances", path: "/partners" },
      ]}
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
      primaryCta={{ label: "Become a Partner", href: "/create-organization?type=ENTREPRENEUR_RESELLER" }}
      secondaryCta={{ label: "Developer Portal & API", href: "/developers" }}
      tertiaryCta={{ label: "Contact Sales", href: "/book-demo?category=PARTNER_PROGRAM" }}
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
      workflowsTitle="Self-Service Partner Track"
      workflows={[
        {
          step: "01",
          title: "Register Partner Organization Instantly",
          detail: "Create your partner organization with free starter assessments, isolated workspace, and Sandbox API keys (`vyk_test_...`) immediately.",
        },
        {
          step: "02",
          title: "Configure Branding & Assessment Templates",
          detail: "Set up your custom brand palette, invite team members, and test hosted learner launches.",
        },
        {
          step: "03",
          title: "Integrate REST API & Scale Clients",
          detail: "Use our downloadable OpenAPI 3.1 kit and optional commercial consultation when scaling client volume.",
        },
      ]}
    />
  );
}
