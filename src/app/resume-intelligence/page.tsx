import type { Metadata } from "next";
import ResumeIntelligenceWorkspace from "@/components/resume/ResumeIntelligenceWorkspace";
import { JsonLd } from "@/components/seo/JsonLd";
import { buildBreadcrumbSchema } from "@/lib/seo/breadcrumbs";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: { absolute: "Veyrai Resume Intelligence — ATS Diagnostics & Voice Advisor" },
  description:
    "Deterministic 6-dimension ATS analysis, honest non-fabricating bullet coaching, multi-JD comparison, and Cartesia Voice Resume Advisor.",
  alternates: {
    canonical: "https://veyrai.world/resume-intelligence",
  },
  openGraph: {
    title: "Veyrai Resume Intelligence — ATS Diagnostics & Voice Advisor",
    description:
      "Deterministic 6-dimension ATS analysis, honest non-fabricating bullet coaching, multi-JD comparison, and Cartesia Voice Resume Advisor.",
    url: "https://veyrai.world/resume-intelligence",
    type: "website",
  },
};

export default function ResumeIntelligencePage() {
  const breadcrumbs = buildBreadcrumbSchema([
    { name: "Veyrai", path: "/" },
    { name: "Resume Intelligence", path: "/resume-intelligence" },
  ]);
  return (
    <>
      <JsonLd data={breadcrumbs} />
      <ResumeIntelligenceWorkspace />
    </>
  );
}
