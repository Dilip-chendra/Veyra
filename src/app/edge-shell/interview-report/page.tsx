"use client";

import React, { Suspense } from "react";
import InterviewReportPage from "@/app/interviews/[id]/report/page";

export default function EdgeInterviewReportShellPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#06070d]" />}>
      <InterviewReportPage />
    </Suspense>
  );
}
