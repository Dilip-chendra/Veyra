"use client";

import React, { useEffect, useState } from "react";
import { SharedReportVerificationClient } from "@/components/reports/SharedReportVerificationClient";

export default function EdgeVerifyReportShellPage() {
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const m = window.location.pathname.match(/^\/verify\/report\/([^/]+)/);
    setToken(m?.[1] ? decodeURIComponent(m[1]) : "");
  }, []);

  if (token === null) {
    return (
      <div className="min-h-screen bg-[#080C18] text-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#635BEE] border-t-transparent animate-spin" />
          <p className="text-sm text-[#94A3B8]">Verifying Veyrai assessment record...</p>
        </div>
      </div>
    );
  }

  return <SharedReportVerificationClient token={token} />;
}
