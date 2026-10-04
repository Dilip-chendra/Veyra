import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/Navbar";

const inter = Inter({ subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL("https://veyrai.world"),
  title: {
    default: "Veyra AI — Human AI Interviewer",
    template: "%s | Veyra AI",
  },
  description:
    "Veyra AI conducts natural, adaptive technical and behavioral interviews using real-time voice interaction, candidate context, live coding, and evidence-based evaluation.",
  keywords: [
    "Veyra AI",
    "Veyra",
    "Veyra AI interviewer",
    "Veyra human interviewer",
    "Veyra interview AI",
    "Veyra AI interview",
    "Veyra AI interview platform",
    "Veyra AI mock interview",
    "Veyra AI Human Interviewer",
    "AI technical interview",
    "AI coding interview",
    "AI system design interview",
  ],
  authors: [{ name: "Veyra AI" }],
  creator: "Veyra AI",
  publisher: "Veyra AI",
  alternates: {
    canonical: "https://veyrai.world",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://veyrai.world",
    siteName: "Veyra AI",
    title: "Veyra AI — Human AI Interviewer",
    description:
      "Veyra AI conducts natural, adaptive technical and behavioral interviews using real-time voice interaction, candidate context, live coding, and evidence-based evaluation.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Veyra AI — Human AI Interviewer",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Veyra AI — Human AI Interviewer",
    description:
      "Veyra AI conducts natural, adaptive technical and behavioral interviews using real-time voice interaction, candidate context, live coding, and evidence-based evaluation.",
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
    "name": "Veyra AI",
    "alternateName": [
      "Veyra",
      "Veyra AI Interviewer",
      "Veyra AI Human Interviewer",
      "Veyra Interview Platform"
    ],
    "url": "https://veyrai.world",
    "logo": "https://veyrai.world/logo.png",
    "description":
      "Veyra AI is an AI-powered human interviewer platform conducting natural, adaptive technical and behavioral interviews with real-time voice, coding sandboxes, and evidence-based candidate evaluations.",
    "email": "contact@veyrai.world"
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "Veyra AI",
    "alternateName": "Veyra AI Human Interviewer",
    "url": "https://veyrai.world",
    "description":
      "Official website for Veyra AI — The Human AI Interviewer. Natural voice, adaptive questioning, and real-time execution."
  },
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "Veyra AI Human Interviewer",
    "applicationCategory": "EducationalApplication",
    "operatingSystem": "Web",
    "url": "https://veyrai.world",
    "description":
      "Autonomous AI human interviewer platform for engineering and technical interview preparation with live voice interaction and code evaluation.",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD"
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
