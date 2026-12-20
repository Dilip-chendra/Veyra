import type { Metadata } from "next";
import { SharedReportVerificationClient } from "@/components/reports/SharedReportVerificationClient";

export const metadata: Metadata = {
  title: "Veyrai Report Verification",
  description: "Candidate-authorized Veyrai skill assessment verification view.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default async function VerifyReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SharedReportVerificationClient token={decodeURIComponent(token)} />;
}
