import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create Account",
  description: "Create your Veyrai candidate or employer account to start adaptive AI interview preparation.",
  robots: { index: false, follow: true },
  alternates: { canonical: "https://veyrai.world/signup" },
};

export default function SignupLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
