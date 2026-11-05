import React from "react";
import type { Metadata } from "next";
import { COMPILER_LANGUAGES } from "@/lib/data/compilerLanguages";
import { OnlineCompilerView } from "@/components/tools/OnlineCompilerView";
import { getSession } from "@/lib/auth";
import { Footer } from "@/components/layout/Footer";

const config = COMPILER_LANGUAGES.java;

export const metadata: Metadata = {
  title: config.metaTitle,
  description: config.metaDescription,
  keywords: config.primaryKeywords,
  alternates: {
    canonical: "https://veyrai.world/tools/online-java-compiler",
  },
  openGraph: {
    title: config.metaTitle,
    description: config.metaDescription,
    url: `https://veyrai.world${config.route}`,
    siteName: "Veyrai",
    type: "website",
    images: [
      {
        url: "https://veyrai.world/veyrai-og-landing-2026.png",
        width: 1200,
        height: 630,
        alt: "Veyrai Online Java Compiler",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: config.metaTitle,
    description: config.metaDescription,
    images: ["https://veyrai.world/veyrai-og-landing-2026.png"],
    creator: "@Dilipchendra369",
  },
};

export default async function OnlineJavaCompilerPage() {
  const session = await getSession();

  const breadcrumbsSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://veyrai.world",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Online Compilers & Tools",
        item: "https://veyrai.world/tools",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: "Online Java Compiler",
        item: `https://veyrai.world${config.route}`,
      },
    ],
  };

  const softwareAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Veyrai Online Java Compiler",
    url: `https://veyrai.world${config.route}`,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "All",
    browserRequirements: "Requires modern JavaScript-enabled browser",
    description: config.metaDescription,
    softwareVersion: "Java 22.0.2 (OpenJDK)",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "INR",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareAppSchema) }}
      />
      <main className="flex-1 max-w-7xl mx-auto w-full px-2.5 sm:px-6 lg:px-8 pt-18 sm:pt-20 md:pt-24 pb-12 sm:pb-16">
        <OnlineCompilerView languageConfig={config} isAuthenticated={Boolean(session?.userId)} />
      </main>
      <Footer />
    </>
  );
}
