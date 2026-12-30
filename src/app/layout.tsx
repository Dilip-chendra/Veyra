import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { ReferralTracker } from "@/components/referrals/ReferralTracker";
import { GlobalClientErrorMonitoring } from "@/components/common/GlobalClientErrorMonitoring";
import { RootClientErrorBoundary } from "@/components/common/RootClientErrorBoundary";
import { GlobalLoadingProvider, ToastProvider, PageNavigationIndicator } from "@/components/ui/loading";
import { GoogleAnalyticsConsent } from "@/components/analytics/GoogleAnalyticsConsent";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#06070d",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://veyrai.world"),
  title: {
    default: "Veyrai — Official AI Interview, Jobs & Internships Hub",
    template: "%s | Veyrai",
  },
  description:
    "Veyrai is the official AI interview and talent platform: voice AI mock interviews, ATS resume intelligence, coding prep, and verified jobs.",
  keywords: [
    "Veyrai",
    "veyrai",
    "veyrai.world",
    "Veyrai AI",
    "Veyra",
    "Veyra AI",
    "Veyrai interview",
    "Veyrai ai interviewer",
    "AI Interview",
    "AI Interviewer",
    "AI Interview Practice",
    "AI Mock Interview",
    "AI Interview Platform",
    "Voice AI Interview",
    "AI Interview Preparation",
    "Technical AI Interview",
    "AI Interview for Students",
    "AI Interview for Developers",
    "AI Interview for AI/ML Engineers",
    "AI coding interview",
    "AI system design interview",
  ],
  authors: [{ name: "Veyrai" }],
  creator: "Veyrai",
  publisher: "Veyrai",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://veyrai.world",
    siteName: "Veyrai",
    title: "Veyrai — Official AI Interview & Career Platform",
    description:
      "Official Veyrai platform for voice AI mock interviews, live coding & system design prep, ATS resume scoring, and verified tech jobs.",
    images: [
      {
        url: "https://veyrai.world/veyrai-og-landing-2026.png",
        width: 1024,
        height: 512,
        alt: "Veyrai — AI Interviewer & Interview Practice Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Veyrai — Official AI Interview, Jobs & Internships Hub",
    description:
      "Veyrai is the official AI interview and talent platform: voice AI mock interviews, ATS resume intelligence, coding prep, and verified jobs.",
    images: ["https://veyrai.world/veyrai-og-landing-2026.png"],
    creator: "@Dilipchendra369",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png", type: "image/png", sizes: "16x16" },
      { url: "/icon.png", type: "image/png", sizes: "192x192" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
  },
  manifest: "/manifest.webmanifest",
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
  },
};

const jsonLdData = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": "https://veyrai.world/#organization",
    "name": "Veyrai",
    "alternateName": [
      "veyrai",
      "Veyra",
      "Veyra AI",
      "veyrai.world",
      "Veyrai AI",
      "Veyrai Interviewer",
      "Veyrai Human Interviewer",
      "Veyrai Interview"
    ],
    "url": "https://veyrai.world",
    "mainEntityOfPage": "https://veyrai.world",
    "logo": {
      "@type": "ImageObject",
      "url": "https://veyrai.world/logo.png",
      "width": 512,
      "height": 512
    },
    "image": "https://veyrai.world/hero/veyrai-skill-assessment-hero.webp",
    "description":
      "Veyrai is the official AI technical interview, ATS resume intelligence, coding assessment, and verified hiring platform for engineers, universities, and companies.",
    "email": "founder@veyrai.world",
    "telephone": "+91-7075464029",
    "foundingDate": "2026",
    "founder": {
      "@type": "Person",
      "name": "Dilip Chendra",
      "jobTitle": "Founder & CEO",
      "url": "https://x.com/Dilipchendra369"
    },
    "sameAs": [
      "https://www.linkedin.com/company/veyrai369",
      "https://x.com/Dilipchendra369",
      "https://twitter.com/Dilipchendra369",
      "https://www.youtube.com/channel/UCa6Y_7i7XSMeP7noyN-_rDw"
    ],
    "knowsAbout": [
      "Voice AI Interview Practice",
      "Technical Coding Interviews",
      "System Design Architecture Defense",
      "Behavioral STAR Interviews",
      "Student & Fresher Job Preparation"
    ],
    "address": {
      "@type": "PostalAddress",
      "addressCountry": "IN",
      "addressRegion": "Telangana",
      "addressLocality": "Hyderabad"
    },
    "contactPoint": [
      {
        "@type": "ContactPoint",
        "contactType": "Customer Support",
        "email": "founder@veyrai.world",
        "telephone": "+91-7075464029",
        "url": "https://veyrai.world/contact",
        "availableLanguage": ["English"]
      }
    ]
  },
  {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": "https://veyrai.world/#localbusiness",
    "name": "Veyrai Technologies",
    "image": "https://veyrai.world/veyrai-og-2026.png",
    "url": "https://veyrai.world",
    "telephone": "+91-7075464029",
    "email": "founder@veyrai.world",
    "priceRange": "$$",
    "address": {
      "@type": "PostalAddress",
      "addressCountry": "IN",
      "addressRegion": "Telangana",
      "addressLocality": "Hyderabad"
    },
    "sameAs": [
      "https://www.linkedin.com/company/veyrai369",
      "https://x.com/Dilipchendra369",
      "https://www.youtube.com/channel/UCa6Y_7i7XSMeP7noyN-_rDw"
    ]
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": "https://veyrai.world/#website",
    "name": "Veyrai",
    "alternateName": ["veyrai", "Veyra", "Veyra AI", "veyrai.world", "Veyrai AI"],
    "url": "https://veyrai.world",
    "inLanguage": "en-US",
    "publisher": {
      "@id": "https://veyrai.world/#organization"
    },
    "description":
      "Official website of Veyrai — AI voice interviews, live coding & system design prep, ATS resume intelligence, white-label Studio, and verified jobs.",
    "potentialAction": {
      "@type": "SearchAction",
      "target": {
        "@type": "EntryPoint",
        "urlTemplate": "https://veyrai.world/jobs?q={search_term_string}"
      },
      "query-input": "required name=search_term_string"
    },
    "hasPart": [
      {
        "@type": "WebPage",
        "name": "AI Mock Interviews",
        "description": "Simulate full 45-minute technical, coding, and behavioral mock interviews with sub-200ms voice AI.",
        "url": "https://veyrai.world/ai-mock-interview"
      },
      {
        "@type": "WebPage",
        "name": "Resume Intelligence",
        "description": "Deterministic 6-dimension ATS analysis, non-fabricating bullet coach, and Voice Resume Advisor.",
        "url": "https://veyrai.world/resume-intelligence"
      },
      {
        "@type": "WebPage",
        "name": "Jobs & Internships",
        "description": "Browse verified tech jobs, internships, and company referral passes with zero login required.",
        "url": "https://veyrai.world/jobs"
      },
      {
        "@type": "WebPage",
        "name": "Veyrai for Individuals",
        "description": "Voice interview preparation, five live browser compilers, and project defense for engineers.",
        "url": "https://veyrai.world/students"
      },
      {
        "@type": "WebPage",
        "name": "Veyrai for Business",
        "description": "Automated technical candidate screening, live sandboxes, and evidence-backed scorecards.",
        "url": "https://veyrai.world/business"
      },
      {
        "@type": "WebPage",
        "name": "Veyrai Studio (White-Label)",
        "description": "Launch your own custom-branded AI interview and technical assessment portal.",
        "url": "https://veyrai.world/white-label"
      },
      {
        "@type": "WebPage",
        "name": "Developer API Portal",
        "description": "Integrate Veyrai voice interviews and Resume Intelligence via OpenAPI 3.1 REST APIs and webhooks.",
        "url": "https://veyrai.world/developers"
      },
      {
        "@type": "WebPage",
        "name": "Pricing Plans",
        "description": "Start with Founding Access or free interview credits and scale across teams.",
        "url": "https://veyrai.world/pricing"
      }
    ]
  },
  {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "itemListElement": [
      {
        "@type": "SiteNavigationElement",
        "position": 1,
        "name": "AI Mock Interviews",
        "description": "Simulate full 45-minute technical, coding, and behavioral mock interviews with sub-200ms voice AI.",
        "url": "https://veyrai.world/ai-mock-interview"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 2,
        "name": "Resume Intelligence",
        "description": "Deterministic 6-dimension ATS analysis, non-fabricating bullet coach, and Voice Resume Advisor.",
        "url": "https://veyrai.world/resume-intelligence"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 3,
        "name": "Jobs & Internships",
        "description": "Browse verified tech jobs, internships, and company referral passes with zero login required.",
        "url": "https://veyrai.world/jobs"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 4,
        "name": "Veyrai for Individuals",
        "description": "Voice interview preparation, five live browser compilers, and project defense for engineers.",
        "url": "https://veyrai.world/students"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 5,
        "name": "Veyrai for Business",
        "description": "Automated technical candidate screening, live sandboxes, and evidence-backed scorecards.",
        "url": "https://veyrai.world/business"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 6,
        "name": "Veyrai Studio (White-Label)",
        "description": "Launch your own custom-branded AI interview and technical assessment portal.",
        "url": "https://veyrai.world/white-label"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 7,
        "name": "Developer API Portal",
        "description": "Integrate Veyrai voice interviews and Resume Intelligence via OpenAPI 3.1 REST APIs and webhooks.",
        "url": "https://veyrai.world/developers"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 8,
        "name": "Pricing Plans",
        "description": "Start with Founding Access or free interview credits and scale across teams.",
        "url": "https://veyrai.world/pricing"
      }
    ]
  },
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": "https://veyrai.world/#software",
    "name": "Veyrai",
    "image": "https://veyrai.world/hero/veyrai-skill-assessment-hero.webp",
    "screenshot": "https://veyrai.world/hero/veyrai-skill-assessment-hero.webp",
    "applicationCategory": "EducationalApplication",
    "applicationSubCategory": "AI Interview Platform",
    "operatingSystem": "Web",
    "url": "https://veyrai.world",
    "description":
      "Autonomous AI interviewer platform providing voice-based realistic technical, coding, and behavioral interview practice with live code execution and diagnostic scoring.",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "INR",
      "description": "1 free lifetime interview calibration upon account creation"
    }
  }
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdData) }}
        />
      </head>
      <body suppressHydrationWarning className={`${inter.className} min-h-screen overflow-x-hidden text-slate-100 flex flex-col antialiased`}>
        <Suspense fallback={null}>
          <GoogleAnalyticsConsent />
        </Suspense>
        <GlobalClientErrorMonitoring />
        <GlobalLoadingProvider>
          <ToastProvider>
            <Suspense fallback={null}>
              <PageNavigationIndicator />
            </Suspense>
            <RootClientErrorBoundary>
              <Suspense fallback={null}>
                <ReferralTracker />
              </Suspense>
              <Navbar />
              <div className="flex-1 flex flex-col min-w-0">{children}</div>
            </RootClientErrorBoundary>
          </ToastProvider>
        </GlobalLoadingProvider>
      </body>
    </html>
  );
}
