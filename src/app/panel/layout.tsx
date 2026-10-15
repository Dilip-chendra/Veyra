import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Multi-Interviewer Panel Simulator — Workspace | Veyrai",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "https://veyrai.world/panel",
  },
};

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
