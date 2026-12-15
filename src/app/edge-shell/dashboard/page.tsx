"use client";

import React, { Suspense } from "react";
import DashboardPage from "@/app/dashboard/page";

export default function EdgeDashboardShellPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#06070d]" />}>
      <DashboardPage />
    </Suspense>
  );
}
