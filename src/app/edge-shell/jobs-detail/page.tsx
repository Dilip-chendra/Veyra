"use client";

import React, { useEffect, useState } from "react";
import { JobDetailView, type JobDetailViewProps } from "@/components/jobs/JobDetailView";

function readEdgeDetailPayload(): JobDetailViewProps | null {
  if (typeof document === "undefined") return null;
  try {
    const el = document.getElementById("__VEYRAI_EDGE_DATA__");
    if (el?.textContent) {
      return JSON.parse(el.textContent) as JobDetailViewProps;
    }
  } catch {}
  return null;
}

export default function EdgeJobsDetailShellPage() {
  const [ssrHtml] = useState<string>(() => {
    if (typeof document === "undefined") return "<!--VEYRAI_SSR_SLOT-->";
    return document.getElementById("veyrai-ssr-anchor")?.innerHTML ?? "<!--VEYRAI_SSR_SLOT-->";
  });
  const [payload] = useState<JobDetailViewProps | null>(readEdgeDetailPayload);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || !payload?.initialData?.job) {
    return (
      <div
        id="veyrai-ssr-anchor"
        className="min-h-screen bg-[#06070d]"
        dangerouslySetInnerHTML={{ __html: ssrHtml }}
      />
    );
  }

  return (
    <JobDetailView
      initialData={payload.initialData}
      isAuthenticated={payload.isAuthenticated}
    />
  );
}
