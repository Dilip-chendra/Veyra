import React from "react";
import type { Metadata } from "next";
import { GlobalSpatialBackground } from "@/components/landing/GlobalSpatialBackground";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Veyrai — Official AI Interview, Jobs & Internships Hub",
  description:
    "Veyrai is the official AI interview and talent platform: voice AI mock interviews, ATS resume intelligence, coding prep, and verified jobs.",
  alternates: {
    canonical: "https://veyrai.world",
  },
  openGraph: {
    title: "Veyrai — AI Technical Interview Preparation & Jobs",
    description:
      "Veyrai voice AI prepares engineers for technical coding and system design interviews. Access verified jobs, internships, and company referral passes.",
    url: "https://veyrai.world",
    siteName: "Veyrai",
    type: "website",
    images: [
      {
        url: "https://veyrai.world/veyrai-og-2026.png",
        width: 1200,
        height: 630,
        alt: "Veyrai — AI Technical Interview Preparation & Jobs",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Veyrai — AI Technical Interview Preparation & Jobs",
    description:
      "Veyrai voice AI prepares engineers for technical coding and system design interviews. Access verified jobs, internships, and company referral passes.",
    images: ["https://veyrai.world/veyrai-og-2026.png"],
    creator: "@Dilipchendra369",
  },
  other: {
    thumbnail: "https://veyrai.world/hero/veyrai-skill-assessment-hero.webp",
  },
};
import { HeroExperience } from "@/components/landing/HeroExperience";
import { AudiencePathwaysSection } from "@/components/landing/AudiencePathwaysSection";
import { WhiteLabelShowcaseSection } from "@/components/landing/WhiteLabelShowcaseSection";
import { LandingBrandingPreviewSection } from "@/components/whitelabel/LandingBrandingPreviewSection";
import { TechnologyEcosystemSection } from "@/components/landing/TechnologyEcosystemSection";
import { FoundingAccessLandingSection } from "@/components/promotions/FoundingAccessLandingSection";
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
import { LandingFaqSection } from "@/components/landing/LandingFaqSection";
import { FinalCTA } from "@/components/landing/FinalCTA";
import { Footer } from "@/components/layout/Footer";
import { JsonLd } from "@/components/seo/JsonLd";

const homeWebPageSchema = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": "https://veyrai.world/#webpage",
  url: "https://veyrai.world",
  name: "Veyrai — Official AI Interview, Jobs & Internships Hub",
  description:
    "Veyrai is the official AI interview and talent platform: voice AI mock interviews, ATS resume intelligence, coding prep, and verified jobs.",
  isPartOf: {
    "@id": "https://veyrai.world/#website",
  },
  about: {
    "@id": "https://veyrai.world/#organization",
  },
  primaryImageOfPage: {
    "@type": "ImageObject",
    "@id": "https://veyrai.world/#primaryimage",
    url: "https://veyrai.world/hero/veyrai-skill-assessment-hero.webp",
    width: 819,
    height: 1024,
    caption: "Veyrai — Skill Assessment, AI Interview & Verified Jobs",
  },
  thumbnailUrl: "https://veyrai.world/hero/veyrai-skill-assessment-hero.webp",
  image: "https://veyrai.world/hero/veyrai-skill-assessment-hero.webp",
  inLanguage: "en-US",
};

const homeFaqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: [
    {
      "@type": "Question",
      name: "What is Veyrai and how does it conduct realistic mock interviews?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Veyrai is an autonomous AI human interviewer engineered for true conversational realism. Featuring sub-200ms spoken dialogue powered by Cartesia Sonic-3.6 and Ink-2 streaming speech recognition, Veyrai interacts verbally, allows natural interruptions, challenges claims in your code or architecture, and generates evidence-backed diagnostic scorecards citing verbatim transcript timestamps.",
      },
    },
    {
      "@type": "Question",
      name: "Can students and candidates practice interviews for free?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. Every candidate receives 1 free lifetime full-length adaptive interview calibration upon sign-up with 100% platform access (including voice, Monaco code sandbox, and system design whiteboard). No credit card is required. Candidates can also earn complimentary interview credits via the Refer & Earn program.",
      },
    },
    {
      "@type": "Question",
      name: "Does Veyrai support live coding interviews with test execution?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Yes. The live coding arena features a full Monaco editor integrated with sandboxed Piston runtimes supporting Python 3, Java, C++, TypeScript, JavaScript, Go, C, and Rust. You can execute code against test cases in under 300ms while discussing your algorithmic approach and time/space complexity out loud.",
      },
    },
    {
      "@type": "Question",
      name: "How does the system design whiteboard interview work?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Candidates sketch distributed architectures on an interactive node-and-edge SVG canvas with microservices, databases, caches, load balancers, and message queues. You can trigger live stress tests, such as 10x traffic spikes and primary database failovers, while the AI interviewer evaluates your disaster recovery and partitioning strategies.",
      },
    },
    {
      "@type": "Question",
      name: "Where can freshers and software engineers discover verified jobs and internships?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Explore verified tech jobs, fresher openings, and internships on the Veyrai Jobs & Internships Hub at https://veyrai.world/jobs with zero login required. Eligible candidates who practice interviews on Veyrai can also request Internal Employee Referral Passes to stand out directly to hiring teams.",
      },
    },
    {
      "@type": "Question",
      name: "How does Veyrai evaluate performance without arbitrary fake scores?",
      acceptedAnswer: {
        "@type": "Answer",
        text: "Veyrai enforces a strict Zero Fake Data policy. Instead of generic single-number ratings, our evaluation dossier breaks down algorithmic efficiency, distributed systems depth, communication clarity, and problem decomposition with direct citations from your interview transcript and a tailored 7-day calibration roadmap.",
      },
    },
  ],
};

export default function LandingPage() {
  return (
    <main className="veyra-grain relative flex flex-col w-full overflow-x-hidden bg-[#06070d] text-white">
      {/* Global 3D Spatial Constellation & Particle Background Across Entire Page */}
      <GlobalSpatialBackground />

      {/* 01. Cinematic Hero Section with Live Typing Animations & Balanced Portrait HUD */}
      <HeroExperience />

      {/* 01b. Commercial Pathways: Individuals, Business, White Label */}
      <AudiencePathwaysSection />

      {/* 01c. Technology Ecosystem: Powered by Leading AI Technologies (Cartesia & Sarvam AI) */}
      <TechnologyEcosystemSection />

      {/* 01d. Target Company Logo Slider: Leading Tech Benchmark Opportunities */}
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

      {/* 12b. White-Label Architecture & Interactive Studio Preview */}
      <WhiteLabelShowcaseSection />
      <LandingBrandingPreviewSection />

      {/* 13. High-Contrast Editorial Evaluation Dossier & 7-Day Growth Plan */}
      <ReportPreview />

      {/* 14. The Human Cinematic Moment: Marcus Vance & Elena Rostova */}
      <HumanCinematicMoment />

      {/* 14b. Founding Access — 8 Months Free Full Policy & Activation Section */}
      <FoundingAccessLandingSection />

      {/* 14c. High-Quality AEO FAQ Section with FAQPage Structured Data */}
      <JsonLd data={homeWebPageSchema} />
      <JsonLd data={homeFaqSchema} />
      <LandingFaqSection />

      {/* 15. Monolithic Final CTA: Calibration Launch */}
      <FinalCTA />

      {/* Landing Page Footer */}
      <Footer />
    </main>
  );
}
