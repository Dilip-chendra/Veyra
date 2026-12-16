"use client";

import React, { Suspense, useEffect, useState } from "react";
import { JobsPortalClient, type JobsPortalClientProps } from "@/app/jobs/JobsPortalClient";

interface EdgeJobsPayload extends JobsPortalClientProps {}

const EMPTY_PAYLOAD: EdgeJobsPayload = {
  initialData: {
    jobs: [],
    total: 0,
    page: 1,
    limit: 12,
    totalPages: 1,
    categories: [],
    totalCompanies: 0,
    initialFetchFailed: true,
  },
  initialFilters: {
    workMode: "ALL",
    employmentType: "ALL",
    experienceLevel: "ALL",
    sortBy: "newest",
  },
  isAuthenticated: false,
};

function readEdgePayload(): EdgeJobsPayload {
  if (typeof document === "undefined") return EMPTY_PAYLOAD;
  try {
    const el = document.getElementById("__VEYRAI_EDGE_DATA__");
    if (el?.textContent) {
      return JSON.parse(el.textContent) as EdgeJobsPayload;
    }
  } catch {}
  return EMPTY_PAYLOAD;
}

function EdgeJobsPortalInner() {
  const [ssrHtml] = useState<string>(() => {
    if (typeof document === "undefined") return "<!--VEYRAI_SSR_SLOT-->";
    return document.getElementById("veyrai-ssr-anchor")?.innerHTML ?? "<!--VEYRAI_SSR_SLOT-->";
  });
  const [payload] = useState<EdgeJobsPayload>(readEdgePayload);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div
        id="veyrai-ssr-anchor"
        className="min-h-screen bg-[#06070d]"
        dangerouslySetInnerHTML={{ __html: ssrHtml }}
      />
    );
  }

  return (
    <JobsPortalClient
      initialData={payload.initialData}
      initialFilters={payload.initialFilters}
      isAuthenticated={payload.isAuthenticated}
    />
  );
}

export default function EdgeJobsListShellPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#06070d]" />}>
      <EdgeJobsPortalInner />
    </Suspense>
  );
}
