"use client";

import React, { useEffect, useState } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [isStaleChunk, setIsStaleChunk] = useState(false);

  useEffect(() => {
    const errorMsg = (error?.message || "").toLowerCase();
    const isChunkFailure =
      error?.name === "ChunkLoadError" ||
      errorMsg.includes("loading chunk") ||
      errorMsg.includes("failed to fetch dynamically imported module") ||
      errorMsg.includes("cannot find module") ||
      errorMsg.includes("failed to fetch rsc");

    if (isChunkFailure) {
      setIsStaleChunk(true);
      try {
        const reloadKey = "veyra_global_chunk_reload";
        const lastReload = sessionStorage.getItem(reloadKey);
        const now = Date.now();

        if (!lastReload || now - Number(lastReload) > 30000) {
          sessionStorage.setItem(reloadKey, String(now));
          window.location.reload();
          return;
        }
      } catch (e) {}
    }

    try {
      fetch("/api/monitor/error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "global_layout_error",
          message: error?.message || "Fatal root layout error",
          digest: error?.digest,
          url: typeof window !== "undefined" ? window.location.href : "",
          timestamp: new Date().toISOString(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch (e) {}
  }, [error]);

  return (
    <html lang="en" className="dark">
      <head>
        <title>Veyrai — Service Recovery</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        style={{
          margin: 0,
          padding: "24px",
          minHeight: "100vh",
          backgroundColor: "#06070d",
          color: "#f8fafc",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "20px",
          }}
        >
          {/* Logo mark */}
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "14px",
              background: "linear-gradient(135deg, #6366f1 0%, #a855f7 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#ffffff",
              fontSize: "24px",
              fontWeight: 800,
              boxShadow: "0 10px 25px -5px rgba(99, 102, 241, 0.4)",
            }}
          >
            V
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <h1
              style={{
                margin: 0,
                fontSize: "22px",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: "#ffffff",
              }}
            >
              {isStaleChunk ? "Updating to Latest Version…" : "Something went wrong"}
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: "14px",
                color: "#94a3b8",
                lineHeight: "1.5",
              }}
            >
              {isStaleChunk
                ? "A fresh production update was recently released. Reloading the latest version."
                : "We ran into an unexpected issue. Please try refreshing or return to the homepage."}
            </p>
          </div>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              justifyContent: "center",
              width: "100%",
              marginTop: "8px",
            }}
          >
            <button
              type="button"
              onClick={() => {
                if (isStaleChunk) {
                  window.location.reload();
                } else {
                  reset();
                }
              }}
              style={{
                flex: "1 1 140px",
                padding: "10px 20px",
                borderRadius: "10px",
                backgroundColor: "#4f46e5",
                color: "#ffffff",
                fontSize: "13px",
                fontWeight: 600,
                border: "none",
                cursor: "pointer",
                boxShadow: "0 4px 12px rgba(79, 70, 229, 0.3)",
              }}
            >
              {isStaleChunk ? "Reload Page" : "Try Again"}
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.href = "/";
              }}
              style={{
                flex: "1 1 140px",
                padding: "10px 20px",
                borderRadius: "10px",
                backgroundColor: "#1e293b",
                color: "#cbd5e1",
                fontSize: "13px",
                fontWeight: 500,
                border: "1px solid #334155",
                cursor: "pointer",
              }}
            >
              Return Home
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
