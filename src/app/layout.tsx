import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";
import { ReferralTracker } from "@/components/referrals/ReferralTracker";
import { GlobalClientErrorMonitoring } from "@/components/common/GlobalClientErrorMonitoring";
import { RootClientErrorBoundary } from "@/components/common/RootClientErrorBoundary";
import { GlobalLoadingProvider, ToastProvider, PageNavigationIndicator } from "@/components/ui/loading";
import { getSession } from "@/lib/auth";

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
    default: "Veyrai — AI Mock Interview & Technical Practice Hub",
    template: "%s | Veyrai",
  },
  description:
    "Master technical and coding interviews with Veyrai — the voice AI interviewer with sub-200ms spoken dialogue, live code execution, and adaptive follow-ups.",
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
  alternates: {
    canonical: "https://veyrai.world",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://veyrai.world",
    siteName: "Veyrai",
    title: "Veyrai — AI Interviewer",
    description:
      "Practice realistic interviews with an intelligent voice-based AI interviewer.",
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
    title: "Veyrai — AI Mock Interview & Technical Practice Hub",
    description:
      "Master technical and coding interviews with Veyrai — the voice AI interviewer with sub-200ms spoken dialogue, live code execution, and adaptive follow-ups.",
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
    "logo": "https://veyrai.world/logo.png",
    "description":
      "Veyrai is an intelligent voice-based AI interviewer for realistic interview practice, adaptive follow-up questions, and AI-powered interview evaluation.",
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
    "name": "Veyrai",
    "alternateName": ["veyrai", "Veyra", "Veyra AI", "veyrai.world", "Veyrai AI"],
    "url": "https://veyrai.world",
    "description":
      "Official website of Veyrai — Intelligent voice-based AI interviewer and interview practice platform.",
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
        "name": "Jobs & Internships Hub",
        "description": "Browse verified tech jobs, internships, and fresher engineering opportunities.",
        "url": "https://veyrai.world/jobs"
      },
      {
        "@type": "WebPage",
        "name": "Refer & Earn",
        "description": "Invite friends to Veyrai and earn complimentary AI mock interview credits.",
        "url": "https://veyrai.world/refer-and-earn"
      },
      {
        "@type": "WebPage",
        "name": "AI Mock Interview",
        "description": "Simulate full 45-minute technical and behavioral mock interviews with live voice AI.",
        "url": "https://veyrai.world/ai-mock-interview"
      },
      {
        "@type": "WebPage",
        "name": "Interview Practice",
        "description": "Practice coding, system design, and behavioral interviews out loud with active voice AI.",
        "url": "https://veyrai.world/ai-interview-practice"
      },
      {
        "@type": "WebPage",
        "name": "Technical AI Interview",
        "description": "Practice technical coding, complexity analysis, and architecture defense.",
        "url": "https://veyrai.world/technical-ai-interview"
      },
      {
        "@type": "WebPage",
        "name": "AI Coding Interview",
        "description": "Live code editor, multi-language sandbox execution, and algorithmic trade-off defense.",
        "url": "https://veyrai.world/coding-interview"
      },
      {
        "@type": "WebPage",
        "name": "AI System Design Interview",
        "description": "Interactive architecture canvas, capacity planning, and distributed systems defense.",
        "url": "https://veyrai.world/system-design-interview"
      },
      {
        "@type": "WebPage",
        "name": "Pricing Plans",
        "description": "1 free lifetime interview session and affordable subscription plans.",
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
        "name": "Jobs & Internships Hub",
        "description": "Browse verified tech jobs, internships, and fresher engineering opportunities.",
        "url": "https://veyrai.world/jobs"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 2,
        "name": "Refer & Earn",
        "description": "Invite friends to Veyrai and earn complimentary AI mock interview credits.",
        "url": "https://veyrai.world/refer-and-earn"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 3,
        "name": "AI Mock Interview",
        "description": "Simulate full 45-minute technical and behavioral mock interviews with live voice AI.",
        "url": "https://veyrai.world/ai-mock-interview"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 4,
        "name": "Interview Practice",
        "description": "Practice coding, system design, and behavioral interviews out loud with active voice AI.",
        "url": "https://veyrai.world/ai-interview-practice"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 5,
        "name": "Technical AI Interview",
        "description": "Practice technical coding, complexity analysis, and architecture defense.",
        "url": "https://veyrai.world/technical-ai-interview"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 6,
        "name": "AI Coding Interview",
        "description": "Live code editor, multi-language sandbox execution, and algorithmic trade-off defense.",
        "url": "https://veyrai.world/coding-interview"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 7,
        "name": "AI System Design Interview",
        "description": "Interactive architecture canvas, capacity planning, and distributed systems defense.",
        "url": "https://veyrai.world/system-design-interview"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 8,
        "name": "Pricing Plans",
        "description": "1 free lifetime interview session and affordable subscription plans.",
        "url": "https://veyrai.world/pricing"
      }
    ]
  },
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "Veyrai",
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

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await getSession();

  return (
    <html lang="en" className="dark">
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
        {/* Google Analytics 4 Tracking */}
        <script
          async
          src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_GA_ID || "G-22M8L5B6QG"}`}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${process.env.NEXT_PUBLIC_GA_ID || "G-22M8L5B6QG"}', {
                page_path: window.location.pathname,
              });
            `,
          }}
        />
      </head>
      <body className={`${inter.className} min-h-screen overflow-x-hidden text-slate-100 flex flex-col antialiased`}>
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
              <Navbar initialSession={session} />
              <div className="flex-1 flex flex-col min-w-0">{children}</div>
            </RootClientErrorBoundary>
          </ToastProvider>
        </GlobalLoadingProvider>
      </body>
    </html>
  );
}
