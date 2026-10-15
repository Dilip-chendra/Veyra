import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Candidate Skill Radar — Workspace | Veyrai",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "https://veyrai.world/skills",
  },
};

export default function SkillsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
