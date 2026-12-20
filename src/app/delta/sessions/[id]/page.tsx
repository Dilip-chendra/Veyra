import type { Metadata } from "next";
import { DeltaSessionRunnerClient } from "@/components/delta/DeltaSessionRunnerClient";

export const metadata: Metadata = {
  title: "Veyrai DELTA — Targeted Adaptive Assessment",
  description: "Complete targeted skill verification and transfer exercises to update your Veyrai Skill Passport.",
};

export default async function DeltaSessionRunnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DeltaSessionRunnerClient sessionId={id} />;
}
