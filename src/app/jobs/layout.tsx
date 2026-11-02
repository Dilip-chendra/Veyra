import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    template: "%s | Veyrai Jobs",
    default: "Jobs & Internships in Tech | Veyrai",
  },
  description:
    "Explore verified internships, fresher openings, and software engineering jobs at top tech companies. Free public access with voice AI technical interview preparation.",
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
  alternates: {
    canonical: "https://veyrai.world/jobs",
  },
};

export default function JobsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
