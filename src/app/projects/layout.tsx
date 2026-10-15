import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "GitHub Architecture Defense — Workspace | Veyrai",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "https://veyrai.world/projects",
  },
};

export default function ProjectsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
