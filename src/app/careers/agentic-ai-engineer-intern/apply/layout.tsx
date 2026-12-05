import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Apply — Agentic AI Engineer Intern",
  description: "Submit your application materials for the Agentic AI Engineer Internship at Veyrai.",
  robots: { index: false, follow: true },
  alternates: { canonical: "https://veyrai.world/careers/agentic-ai-engineer-intern/apply" },
};

export default function CareerApplyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
