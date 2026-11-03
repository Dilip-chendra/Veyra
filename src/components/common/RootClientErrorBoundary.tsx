"use client";

import React, { Component, ReactNode } from "react";
import { MinimalPageRecovery } from "@/components/ui/ErrorRecovery";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: (Error & { digest?: string }) | null;
}

export class RootClientErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    try {
      fetch("/api/monitor/error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "root_client_boundary_caught",
          message: error?.message || "Uncaught client exception",
          stack: error?.stack,
          componentStack: errorInfo?.componentStack,
          url: typeof window !== "undefined" ? window.location.href : "",
          timestamp: new Date().toISOString(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <MinimalPageRecovery
          title="Something went wrong"
          description="We encountered a temporary client-side error. You can refresh this view or return to the homepage."
          onRetry={this.handleRetry}
          error={this.state.error}
          errorType="root_client_exception"
        />
      );
    }
    return this.props.children;
  }
}
