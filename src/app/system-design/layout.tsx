import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "System Design Whiteboard — Workspace | Veyrai",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "https://veyrai.world/system-design",
  },
};

export default function SystemDesignLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
