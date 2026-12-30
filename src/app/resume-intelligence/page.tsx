import type { Metadata } from "next";
import ResumeIntelligenceWorkspace from "@/components/resume/ResumeIntelligenceWorkspace";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Veyrai Resume Intelligence — ATS Diagnostics & Voice Career Advisor",
  description:
    "Deterministic 6-dimension ATS analysis, honest non-fabricating bullet coaching, multi-JD comparison, and Cartesia Voice Resume Advisor.",
  alternates: {
    canonical: "https://veyrai.world/resume-intelligence",
  },
  openGraph: {
    title: "Veyrai Resume Intelligence — ATS Diagnostics & Voice Career Advisor",
    description:
      "Deterministic 6-dimension ATS analysis, honest non-fabricating bullet coaching, multi-JD comparison, and Cartesia Voice Resume Advisor.",
    url: "https://veyrai.world/resume-intelligence",
    type: "website",
  },
};

export default function ResumeIntelligencePage() {
  return <ResumeIntelligenceWorkspace />;
}
