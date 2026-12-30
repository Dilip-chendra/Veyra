import type { Metadata } from "next";
import { CommercialPageLayout } from "@/components/marketing/CommercialPageLayout";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai Enterprise — AI Assessment & Talent Architecture" },
  description:
    "Deploy custom AI interview rubrics, dedicated organisation workflows, and technical evaluation pipelines with Veyrai Enterprise.",
  alternates: { canonical: "https://veyrai.world/solutions/enterprise" },
};

export default function EnterpriseSolutionPage() {
  return (
    <CommercialPageLayout
      breadcrumbs={[
        { name: "Veyrai", path: "/" },
        { name: "Solutions", path: "/business" },
        { name: "Enterprise Engineering", path: "/solutions/enterprise" },
      ]}
      eyebrow="SOLUTIONS · ENTERPRISE"
      headline="Dedicated AI Assessment Infrastructure Built for Scale"
      subheadline="Align Veyrai's conversational voice AI, code inspection, and structured scoring rubrics with your internal hiring bar, skill leveling, and organizational governance standards."
      heroVisual={{
        src: "/images/solutions/enterprise-engineering.webp",
        alt: "Conceptual illustration of an enterprise engineering team reviewing system design architecture and role-level interview rubrics",
        width: 1024,
        height: 768,
      }}
      primaryCta={{ label: "Create Organization", href: "/create-organization?type=BUSINESS_COMPANY" }}
      secondaryCta={{ label: "Developer Portal & API", href: "/developers" }}
      tertiaryCta={{ label: "Contact Sales", href: "/book-demo?type=Engineering%20Organization&category=ENTERPRISE" }}
      capabilitiesTitle="Enterprise Capabilities & Governance Posture"
      capabilitiesSubtitle="Engineered for fast response times, clear reporting, and separate organisation access."
      capabilities={[
        {
          badge: "Streaming Voice",
          title: "Streaming Voice & Multi-Model Core",
          description: "Backed by Cartesia speech pipelines and dynamic frontier reasoning selection across workflows.",
        },
        {
          badge: "Security",
          title: "Audit Events & Isolated Boundaries",
          description: "Strict separation between public marketing shells, authenticated workspaces, and organizational access controls.",
        },
        {
          badge: "Custom Rubrics",
          title: "Organization-Tuned Scoring",
          description: "Calibrate engineering leveling guides across SWE, DevOps, AI/ML, and architectural tracks.",
        },
      ]}
      workflowsTitle="Enterprise Engagement Model"
      workflows={[
        {
          step: "01",
          title: "Architecture & Compliance Review",
          detail: "Align with our team on organisation access separation, billing preferences, and interview workflows.",
        },
        {
          step: "02",
          title: "Guided Controlled Pilot",
          detail: "Validate rubric alignment on a focused engineering track before broad rollout.",
        },
        {
          step: "03",
          title: "Dedicated Scale & Branding",
          detail: "Expand across internal teams, campus hiring, or custom branded portals.",
        },
      ]}
    />
  );
}
