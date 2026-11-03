"use client";

import React from "react";
import { MinimalPageRecovery } from "@/components/ui/ErrorRecovery";

export default function InterviewsErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <MinimalPageRecovery
      title="Interview connection interrupted"
      description="We encountered a temporary audio or connection issue. You can reconnect to the session or return to the dashboard."
      onRetry={reset}
      homeUrl="/dashboard"
      homeLabel="Return to Dashboard"
      error={error}
      errorType="interview_room_error"
    />
  );
}
