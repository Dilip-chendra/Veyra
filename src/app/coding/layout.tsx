import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live Coding Arena — Workspace | Veyrai",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "https://veyrai.world/coding",
  },
};

export default function CodingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
