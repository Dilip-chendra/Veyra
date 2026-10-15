import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Resume Claim Extractor — Workspace | Veyrai",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "https://veyrai.world/resumes",
  },
};

export default function ResumesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
