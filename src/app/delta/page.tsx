import type { Metadata } from "next";
import { CandidateDeltaPassportClient } from "@/components/delta/CandidateDeltaPassportClient";

export const metadata: Metadata = {
  title: "Veyrai DELTA — Skill Passport & Adaptive Verification",
  description:
    "Prove your skills once. Reuse verified technical evidence across applications and complete targeted assessments only where verification is still needed.",
};

export default function DeltaPassportPage() {
  return <CandidateDeltaPassportClient />;
}
