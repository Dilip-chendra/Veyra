"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Loader2, ShieldAlert, ShieldCheck } from "lucide-react";

interface Props {
  slug: string;
  token: string;
}

export function PartnerLaunchRedeemClient({ slug, token }: Props) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [meta, setMeta] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [requiresSignInUrl, setRequiresSignInUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setChecking(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/org/public/${encodeURIComponent(slug)}/launch?token=${encodeURIComponent(token)}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(json.error || "Unable to verify launch link.");
          return;
        }
        setMeta(json);
      } catch {
        if (active) setErrorMsg("Unable to contact portal launch service.");
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [slug, token]);

  const handleLaunch = async () => {
    setLaunching(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/org/public/${encodeURIComponent(slug)}/launch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to launch assessment.");
        return;
      }
      if (json.requiresSignIn && json.signInUrl) {
        setRequiresSignInUrl(json.signInUrl);
        return;
      }
      if (json.redirectUrl) {
        router.push(json.redirectUrl);
      }
    } catch {
      setErrorMsg("Launch failed. Please check your connection and try again.");
    } finally {
      setLaunching(false);
    }
  };

  const accent = meta?.organization?.primaryColor || "#FFE57F";

  return (
    <div className="min-h-screen bg-[#06070d] text-white flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full rounded-2xl border border-white/10 bg-[#0b0d17] p-8 space-y-6">
        {checking ? (
          <div className="flex items-center gap-3 text-sm text-slate-300">
            <Loader2 className="w-5 h-5 animate-spin text-[#FFE57F]" />
            <span>Verifying single-use hosted assessment link...</span>
          </div>
        ) : errorMsg ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 text-sm flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div>{errorMsg}</div>
            </div>
            <Link href={`/p/${slug}`} className="inline-flex items-center gap-2 text-xs text-[#FFE57F] hover:underline">
              Return to Organization Portal <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider" style={{ color: accent }}>
                <ShieldCheck className="w-4 h-4" /> Hosted Partner Assessment
              </div>
              <h1 className="text-2xl font-semibold text-white">
                {meta?.organization?.displayName || meta?.organization?.name}
              </h1>
              <p className="text-sm text-slate-400">
                {meta?.session?.templateTitle || "Technical Assessment & AI Interview"} ·{" "}
                {meta?.session?.durationMinutes || 30} minutes
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#06070d] border border-white/10 text-xs space-y-1.5">
              <div><span className="text-slate-400">Candidate:</span> <strong className="text-white">{meta?.session?.learnerName || meta?.session?.learnerEmail}</strong></div>
              <div><span className="text-slate-400">Email:</span> <span className="font-mono text-slate-300">{meta?.session?.learnerEmail}</span></div>
              <div><span className="text-slate-400">Security:</span> Single-use replay-protected link</div>
            </div>

            {requiresSignInUrl ? (
              <div className="space-y-3">
                <p className="text-xs text-amber-200">Please verify your existing Veyrai account to continue to this hosted session:</p>
                <Link
                  href={requiresSignInUrl}
                  className="w-full py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 text-slate-950"
                  style={{ backgroundColor: accent }}
                >
                  Sign In to Continue <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <button
                disabled={launching}
                onClick={handleLaunch}
                className="w-full py-3 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 text-slate-950 transition hover:opacity-90"
                style={{ backgroundColor: accent }}
              >
                {launching ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {launching ? "Starting Interview Workspace..." : "Launch Assessment Now"}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
