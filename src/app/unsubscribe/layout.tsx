import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Email Communication Preferences",
  description: "Manage your email notification and announcement preferences on Veyrai.",
  robots: { index: false, follow: false },
  alternates: { canonical: "https://veyrai.world/unsubscribe" },
};

export default function UnsubscribeLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
