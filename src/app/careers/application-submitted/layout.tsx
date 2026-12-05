import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Application Status",
  description: "View your Veyrai career application submission confirmation and verification status.",
  robots: { index: false, follow: false },
  alternates: { canonical: "https://veyrai.world/careers/application-submitted" },
};

export default function CareerSubmittedLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
