"use client";

import React from "react";
import { MinimalPageRecovery } from "@/components/ui/ErrorRecovery";

export default function ToolsErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <MinimalPageRecovery
      title="Editor environment reset"
      description="The code playground or compiler editor encountered a client-side glitch. You can reset the editor or return home."
      onRetry={reset}
      homeUrl="/tools"
      homeLabel="All Compilers"
      error={error}
      errorType="tools_route_error"
    />
  );
}
