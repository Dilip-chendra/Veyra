import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Employer Calibration Dashboard — Workspace | Veyrai",
  robots: {
    index: false,
    follow: false,
  },
  alternates: {
    canonical: "https://veyrai.world/company",
  },
};

export default function CompanyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
