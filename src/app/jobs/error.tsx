"use client";

import React from "react";
import { MinimalPageRecovery } from "@/components/ui/ErrorRecovery";

export default function JobsErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <MinimalPageRecovery
      title="Unable to load job listings"
      description="We encountered a temporary connection issue. You can try refreshing the listings or return to the homepage."
      onRetry={reset}
      homeUrl="/"
      homeLabel="Return Home"
      error={error}
      errorType="jobs_route_error"
    />
  );
}
