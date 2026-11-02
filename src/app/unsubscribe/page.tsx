"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, AlertCircle, Mail, ArrowLeft, Loader2 } from "lucide-react";

function UnsubscribeContent() {
  const searchParams = useSearchParams();
  const email = searchParams.get("email") || "";
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState<string>("");

  useEffect(() => {
    if (email && token) {
      handleAutoUnsubscribe();
    }
  }, [email, token]);

  const handleAutoUnsubscribe = async () => {
    setStatus("loading");
    try {
      const res = await fetch("/api/email/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token, reason: "DIRECT_LINK_CLICK" }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setStatus("success");
      } else {
        setStatus("error");
        setErrorMessage(data.error || "Unable to verify unsubscribe token.");
      }
    } catch {
      setStatus("error");
      setErrorMessage("Network error while processing your request. Please try again.");
    }
  };

  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-[#0d121f] border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6 text-center">
        {/* Brand */}
        <div>
          <Link href="/" className="inline-block">
            <span className="text-2xl font-black tracking-tight text-white">
              VEYRAI<span className="text-indigo-500">.AI</span>
            </span>
          </Link>
          <p className="text-xs text-slate-400 mt-1">Email Communication Preferences</p>
        </div>

        {status === "loading" && (
          <div className="py-8 space-y-4">
            <Loader2 className="w-10 h-10 text-indigo-400 animate-spin mx-auto" />
            <p className="text-sm text-slate-300">Updating your email preferences...</p>
          </div>
        )}

        {status === "success" && (
          <div className="py-6 space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-950/80 border border-emerald-700/60 flex items-center justify-center mx-auto text-emerald-400">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-white">You Have Been Unsubscribed</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              <span className="font-medium text-slate-200">{email}</span> will no longer receive platform announcements, feature updates, or community emails from Veyrai.
            </p>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800/80 text-[11px] text-slate-400 text-left">
              <strong>Note:</strong> You will still receive essential transactional emails directly related to your account security, such as password reset codes.
            </div>
            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Veyrai Homepage</span>
              </Link>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="py-6 space-y-4">
            <div className="w-14 h-14 rounded-full bg-red-950/80 border border-red-700/60 flex items-center justify-center mx-auto text-red-400">
              <AlertCircle className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-white">Unsubscribe Request Failed</h1>
            <p className="text-xs text-red-300">{errorMessage}</p>
            <p className="text-xs text-slate-400">
              If you are having trouble unsubscribing, please reply directly to the email or contact support at{" "}
              <a href="mailto:founder@veyrai.world" className="text-indigo-400 underline">
                founder@veyrai.world
              </a>.
            </p>
            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Return to Homepage</span>
              </Link>
            </div>
          </div>
        )}

        {status === "idle" && !email && (
          <div className="py-6 space-y-4">
            <div className="w-14 h-14 rounded-full bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
              <Mail className="w-7 h-7" />
            </div>
            <h1 className="text-lg font-bold text-white">Unsubscribe Link Required</h1>
            <p className="text-xs text-slate-400">
              Please click the unsubscribe link located in the footer of your Veyrai email to update your preferences.
            </p>
            <div>
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition"
              >
                <span>Return to Homepage</span>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#06070d]" />}>
      <UnsubscribeContent />
    </Suspense>
  );
}
