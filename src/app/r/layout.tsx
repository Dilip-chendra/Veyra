import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Referral Invite",
  description: "Open your Veyrai referral invitation link.",
  robots: { index: false, follow: false },
};

export default function ReferralRedirectLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
