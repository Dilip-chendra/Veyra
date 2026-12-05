import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Referral Program Invite",
  description: "Claim a Veyrai referral invitation to earn complimentary mock interview access.",
  robots: { index: false, follow: false },
};

export default function ReferralLandingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
