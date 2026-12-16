"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";
import { LiveRoom } from "@/components/interview/LiveRoom";

export default function EdgeInterviewLiveShellPage() {
  const params = useParams();
  const router = useRouter();
  const id =
    (params?.id as string) ||
    (typeof window !== "undefined"
      ? window.location.pathname.match(/^\/interviews\/([^/]+)\/live/)?.[1] || ""
      : "");

  const [liveData, setLiveData] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) {
      setErrorMsg("Invalid interview session link.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    fetch(`/api/interviews/${encodeURIComponent(id)}/live-data`, { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = `/login?returnUrl=${encodeURIComponent(`/interviews/${id}/live`)}`;
          return null;
        }
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload?.error || "Unable to load interview session.");
        }
        return payload;
      })
      .then((data) => {
        if (cancelled || !data) return;
        if (data.redirectTo) {
          router.replace(data.redirectTo);
          return;
        }
        setLiveData(data);
        setLoading(false);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setErrorMsg(err?.message || "Failed to initialize live interview studio.");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-7 h-7 text-indigo-400 animate-spin" />
          <p className="text-sm font-medium text-slate-300">Loading interview studio...</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !liveData) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center space-y-4">
          <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
          <h2 className="text-base font-bold text-white">Interview Session Unavailable</h2>
          <p className="text-xs text-slate-400">{errorMsg || "Unable to access this interview session."}</p>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-colors"
          >
            Return to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return <LiveRoom {...liveData} />;
}
