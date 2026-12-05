import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in to your Veyrai account to access live AI mock interviews, scorecards, and job tracking.",
  robots: { index: false, follow: true },
  alternates: { canonical: "https://veyrai.world/login" },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
