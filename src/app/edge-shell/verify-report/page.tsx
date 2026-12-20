"use client";

import React, { useEffect, useState } from "react";
import { SharedReportVerificationClient } from "@/components/reports/SharedReportVerificationClient";

export default function EdgeVerifyReportShellPage() {
  const [token, setToken] = useState<string>("");

  useEffect(() => {
    const m = window.location.pathname.match(/^\/verify\/report\/([^/]+)/);
    if (m) setToken(decodeURIComponent(m[1]));
  }, []);

  return <SharedReportVerificationClient token={token} />;
}
