"use client";

import React from "react";
import { MinimalPageRecovery } from "@/components/ui/ErrorRecovery";

export default function RootErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <MinimalPageRecovery
      title="Something went wrong"
      description="We encountered an unexpected issue while rendering this page. You can try refreshing or return to the homepage."
      onRetry={reset}
      homeUrl="/"
      homeLabel="Return Home"
      error={error}
      errorType="root_route_error"
    />
  );
}
