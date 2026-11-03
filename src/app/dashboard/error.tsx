"use client";

import React from "react";
import { MinimalPageRecovery } from "@/components/ui/ErrorRecovery";

export default function DashboardErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <MinimalPageRecovery
      title="Unable to load dashboard"
      description="We encountered a temporary problem retrieving your metrics and activity. You can retry loading or return home."
      onRetry={reset}
      homeUrl="/"
      homeLabel="Return Home"
      error={error}
      errorType="dashboard_route_error"
    />
  );
}
