import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Veyrai Jobs — Tech Internships & Openings",
  description:
    "Explore verified tech jobs, internships, and fresher engineering openings at top companies. Search with zero login required and prepare with voice AI.",
  alternates: {
    canonical: "https://veyrai.world/jobs",
  },
  openGraph: {
    title: "Veyrai Jobs — Tech Internships & Openings",
    description:
      "Explore verified tech jobs, internships, and fresher engineering openings at top companies. Search with zero login required and prepare with voice AI.",
    url: "https://veyrai.world/jobs",
    type: "website",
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
};

export default function JobsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
