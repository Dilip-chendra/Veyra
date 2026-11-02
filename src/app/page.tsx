import React from "react";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { GlobalSpatialBackground } from "@/components/landing/GlobalSpatialBackground";

export const metadata: Metadata = {
  title: "Veyrai — AI Technical Interview Preparation, Jobs & Internships",
  description:
    "Master technical coding and system design interviews with voice AI. Discover verified internships, fresher openings, and software engineer jobs with referral access.",
  alternates: {
    canonical: "https://veyrai.world",
  },
  openGraph: {
    title: "Veyrai — AI Technical Interview Preparation, Jobs & Internships",
    description:
      "Master technical coding and system design interviews with voice AI. Discover verified internships, fresher openings, and software engineer jobs with referral access.",
    url: "https://veyrai.world",
    siteName: "Veyrai",
    type: "website",
    images: [
      {
        url: "https://veyrai.world/veyrai-og-2026.png",
        width: 1200,
        height: 630,
        alt: "Veyrai — AI Technical Interview Preparation, Jobs & Internships",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Veyrai — AI Technical Interview Preparation, Jobs & Internships",
    description:
      "Master technical coding and system design interviews with voice AI. Discover verified internships, fresher openings, and software engineer jobs with referral access.",
    images: ["https://veyrai.world/veyrai-og-2026.png"],
    creator: "@Dilipchendra369",
  },
};
import { HeroExperience } from "@/components/landing/HeroExperience";
import { SocialProofSection } from "@/components/landing/SocialProofSection";
import { CompanyLogoSlider } from "@/components/landing/CompanyLogoSlider";
import { CinematicVideoSection } from "@/components/landing/CinematicVideoSection";
import { KineticHeadline } from "@/components/landing/KineticHeadline";
import { InterviewFlowVisualization } from "@/components/landing/InterviewFlowVisualization";
import { AdaptiveInterviewScene } from "@/components/landing/AdaptiveInterviewScene";
import { RealtimeVoiceExperience } from "@/components/landing/RealtimeVoiceExperience";
import { ResumeTransformation } from "@/components/landing/ResumeTransformation";
import { JobSkillMap } from "@/components/landing/JobSkillMap";
import { ProjectDefenseScene } from "@/components/landing/ProjectDefenseScene";
import { InterviewIntelligence3D } from "@/components/landing/InterviewIntelligence3D";
import { InterviewMemoryTimeline } from "@/components/landing/InterviewMemoryTimeline";
import { InterviewTypeExplorer } from "@/components/landing/InterviewTypeExplorer";
import { ReportPreview } from "@/components/landing/ReportPreview";
import { HumanCinematicMoment } from "@/components/landing/HumanCinematicMoment";
import { FinalCTA } from "@/components/landing/FinalCTA";
import { Footer } from "@/components/layout/Footer";

export default async function LandingPage() {
  const session = await getSession();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <main className="veyra-grain relative flex flex-col w-full overflow-x-hidden bg-[#06070d] text-white">
      {/* Global 3D Spatial Constellation & Particle Background Across Entire Page */}
      <GlobalSpatialBackground />

      {/* 01. Cinematic Hero Section with Live Typing Animations & Balanced Portrait HUD */}
      <HeroExperience />

      {/* 01b. Social Proof Trust Metrics: Members, Completed Interviews, Rating */}
      <SocialProofSection />

      {/* 01c. Target Company Logo Slider: Leading Tech Benchmark Opportunities */}
      <CompanyLogoSlider />

      {/* 02. Authentic Cinematic Product Video Frame (Placed 2nd) */}
      <CinematicVideoSection />

      {/* 03. Kinetic Manifesto: LISTEN -> EXTRACT -> CHALLENGE -> ADAPT */}
      <KineticHeadline />

      {/* 04. Conveyor vs Dynamic Branching Architecture Comparison */}
      <InterviewFlowVisualization />

      {/* 05. Live Interactive Context-Driven Dialogue Simulation */}
      <AdaptiveInterviewScene />

      {/* 06. Realtime Cartesia Sonic-3.6 Voice Stream & Waveform Engine */}
      <RealtimeVoiceExperience />

      {/* 07. Deep Resume Transformation & Claim Extraction Engine */}
      <ResumeTransformation />

      {/* 08. Dynamic Role & Skill Calibration Map */}
      <JobSkillMap />

      {/* 09. Live Syntax-Highlighted Code & Architecture Defense */}
      <ProjectDefenseScene />

      {/* 10. Signature 3D Gyroscopic Intelligence Core (Three.js WebGL) */}
      <div id="architecture">
        <InterviewIntelligence3D />
      </div>

      {/* 11. Cross-Turn Contradiction & Memory Timeline */}
      <InterviewMemoryTimeline />

      {/* 12. Interactive Multi-Track Interview Explorer */}
      <InterviewTypeExplorer />

      {/* 13. High-Contrast Editorial Evaluation Dossier & 7-Day Growth Plan */}
      <ReportPreview />

      {/* 14. The Human Cinematic Moment: Marcus Vance & Elena Rostova */}
      <HumanCinematicMoment />

      {/* 15. Monolithic Final CTA: Calibration Launch */}
      <FinalCTA />

      {/* Landing Page Footer */}
      <Footer />
    </main>
  );
}
