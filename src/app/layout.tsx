import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://veyrai.world"),
  title: {
    default: "Veyrai — AI Interviewer & Interview Practice Platform",
    template: "%s | Veyrai",
  },
  description:
    "Veyrai is an intelligent voice-based AI interviewer for realistic interview practice, adaptive follow-up questions, and AI-powered interview evaluation.",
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
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Veyrai — AI Interviewer & Interview Practice Platform",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Veyrai — AI Interviewer & Interview Practice Platform",
    description:
      "Practice realistic interviews with an intelligent voice-based AI interviewer. Adaptive follow-up questions, live code verification, and AI-powered evaluation.",
    images: ["/og-image.png"],
    creator: "@veyra_ai",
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
    "email": "contact@veyrai.world"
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
      "target": "https://veyrai.world/blog?q={search_term_string}",
      "query-input": "required name=search_term_string"
    },
    "hasPart": [
      {
        "@type": "WebPage",
        "name": "AI Mock Interview",
        "description": "Simulate full 45-minute technical and behavioral mock interviews with live voice AI.",
        "url": "https://veyrai.world/ai-mock-interview"
      },
      {
        "@type": "WebPage",
        "name": "Features & Technology",
        "description": "Sub-200ms voice turn-taking, Monaco code editor, and evidence-backed evaluation scorecards.",
        "url": "https://veyrai.world/features"
      },
      {
        "@type": "WebPage",
        "name": "Pricing Plans",
        "description": "3 free lifetime interview sessions and affordable passes at ₹95.",
        "url": "https://veyrai.world/pricing"
      },
      {
        "@type": "WebPage",
        "name": "AI System Design Interview",
        "description": "Interactive architecture canvas and real-time distributed systems trade-off defense.",
        "url": "https://veyrai.world/system-design-interview"
      },
      {
        "@type": "WebPage",
        "name": "Voice AI Interviewer",
        "description": "Ultra-low latency conversational speech with streaming turn-taking realism.",
        "url": "https://veyrai.world/voice-ai-interviewer"
      },
      {
        "@type": "WebPage",
        "name": "Technical AI Interview",
        "description": "Practice coding and algorithmic defense with live cloud code execution.",
        "url": "https://veyrai.world/technical-ai-interview"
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
        "name": "AI Mock Interview",
        "description": "Simulate full 45-minute technical and behavioral mock interviews with live voice AI.",
        "url": "https://veyrai.world/ai-mock-interview"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 2,
        "name": "Features & Technology",
        "description": "Sub-200ms voice turn-taking, Monaco code editor, and evidence-backed evaluation scorecards.",
        "url": "https://veyrai.world/features"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 3,
        "name": "Pricing Plans",
        "description": "3 free lifetime interview sessions and affordable passes at ₹95.",
        "url": "https://veyrai.world/pricing"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 4,
        "name": "AI System Design Interview",
        "description": "Interactive architecture canvas and real-time distributed systems trade-off defense.",
        "url": "https://veyrai.world/system-design-interview"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 5,
        "name": "Voice AI Interviewer",
        "description": "Ultra-low latency conversational speech with streaming turn-taking realism.",
        "url": "https://veyrai.world/voice-ai-interviewer"
      },
      {
        "@type": "SiteNavigationElement",
        "position": 6,
        "name": "Technical AI Interview",
        "description": "Practice coding and algorithmic defense with live cloud code execution.",
        "url": "https://veyrai.world/technical-ai-interview"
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
      "description": "3 free interview calibrations upon account creation"
    }
  }
];

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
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
      </head>
      <body className={`${inter.className} min-h-screen text-slate-100 flex flex-col antialiased`}>
        <Navbar />
        <div className="flex-1 flex flex-col">{children}</div>
      </body>
    </html>
  );
}
