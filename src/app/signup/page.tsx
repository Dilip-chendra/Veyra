"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, User, Building2, AlertCircle, Phone, Info } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { LoadingButton } from "@/components/ui/loading";
import { FoundingAccessSignupReminder } from "@/components/promotions/FoundingAccessSignupReminder";
import { AIProviderStack } from "@/components/ai/AIProviderStack";
import { StartupProgramSupporters } from "@/components/trust/StartupProgramSupporters";
import { trackAnalyticsEvent } from "@/lib/analytics";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"CANDIDATE" | "EMPLOYER">("CANDIDATE");
  const [error, setError] = useState<string | null>(null);
  const [oauthNotice, setOauthNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [returnUrl, setReturnUrl] = useState<string | null>(null);

  const getSafeReturnUrl = (url?: string | null) => {
    const candidate = url || returnUrl;
    if (candidate && candidate.startsWith("/") && !candidate.startsWith("//")) {
      return candidate;
    }
    return "/dashboard";
  };

  useEffect(() => {
    let currentReturnUrl: string | null = null;
    if (typeof window !== "undefined") {
      try {
        const params = new URLSearchParams(window.location.search);
        currentReturnUrl = params.get("returnUrl") || params.get("redirect");
        if (currentReturnUrl && currentReturnUrl.startsWith("/") && !currentReturnUrl.startsWith("//")) {
          setReturnUrl(currentReturnUrl);
        }
      } catch (e) {}
    }

    // Check if user is already authenticated
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          window.location.href = getSafeReturnUrl(currentReturnUrl);
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      try {
        const params = new URLSearchParams(window.location.search);
        const errParam = params.get("error");
        const providerParam = params.get("provider");
        if (errParam === "oauth_config_missing") {
          setOauthNotice(
            `${providerParam || "Social"} sign-up is pending client ID setup. Please create an account with email below.`
          );
        } else if (errParam) {
          setError(`Sign up error: ${errParam.replace(/_/g, " ")}`);
        }
      } catch (e) {}
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      let refCode = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("ref") : null;
      if (!refCode && typeof window !== "undefined") {
        try {
          refCode = localStorage.getItem("veyra_pending_ref") || sessionStorage.getItem("veyra_pending_ref") || null;
        } catch (e) {}
      }

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: cleanEmail,
          password,
          phone: phone.trim(),
          role,
          ref: refCode || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Signup failed");
      }

      if (typeof window !== "undefined") {
        try {
          if (data.user) {
            localStorage.setItem("veyra_user", JSON.stringify(data.user));
          }
          localStorage.setItem("veyra_remembered_email", cleanEmail);
          window.dispatchEvent(new Event("veyra_auth_change"));
        } catch (e) {}
      }

      trackAnalyticsEvent("sign_up", { method: "email", role_type: role.toLowerCase() }, data.user?.id || cleanEmail.length);
      const targetUrl = returnUrl ? returnUrl : "/onboarding";
      window.location.href = targetUrl;
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 pt-24 pb-16">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 mb-2">
            <BrandLogo size={36} showWordmark={false} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Create Your Veyrai Account</h1>
          <p className="text-xs text-slate-400">Step across from an autonomous human interviewer</p>
        </div>

        {/* Role Selector */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => setRole("CANDIDATE")}
            className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              role === "CANDIDATE" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Candidate</span>
          </button>
          <button
            type="button"
            onClick={() => setRole("EMPLOYER")}
            className={`py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              role === "EMPLOYER" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Employer / Team</span>
          </button>
        </div>

        {error && (
          <div className="flex items-center justify-between gap-2 p-3 bg-rose-950/70 border border-rose-800 rounded-xl text-xs text-rose-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-400 hover:text-rose-200 text-xs px-1"
              aria-label="Dismiss error"
            >
              ✕
            </button>
          </div>
        )}

        {oauthNotice && (
          <div className="flex items-start gap-2 p-3 bg-amber-950/70 border border-amber-800 rounded-xl text-xs text-amber-200">
            <Info className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <span>{oauthNotice}</span>
          </div>
        )}

        {/* Social Authentication */}
        <FoundingAccessSignupReminder />
        <OAuthButtons mode="signup" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="signup-name" className="text-xs font-semibold text-slate-300">Full Name</label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
              <input
                id="signup-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                placeholder="Alex Morgan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="text-xs font-semibold text-slate-300">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
              <input
                id="signup-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck="false"
                required
                placeholder="you@domain.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-phone" className="text-xs font-semibold text-slate-300">
              Mobile Number <span className="text-indigo-400 font-normal">(Required for Free Calibration)</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
              <input
                id="signup-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-password" className="text-xs font-semibold text-slate-300">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
              <input
                id="signup-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <LoadingButton
            type="submit"
            isLoading={loading}
            loadingText="Creating account..."
            variant="primary"
            fullWidth
            icon={ArrowRight}
            iconPosition="right"
            className="py-2.5 text-xs font-bold shadow-lg shadow-indigo-600/20"
          >
            Create Free Account
          </LoadingButton>
        </form>

        <div className="text-center pt-2 text-xs text-slate-400">
          Already have an account?{" "}
          <Link
            href={returnUrl ? `/login?returnUrl=${encodeURIComponent(returnUrl)}` : "/login"}
            className="text-indigo-400 hover:text-indigo-300 font-semibold underline"
          >
            Sign In
          </Link>
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex flex-col items-center gap-3">
          <AIProviderStack context="auth" label="Multi-model AI infrastructure" size="xs" maxItems={5} />
          <StartupProgramSupporters variant="compact" theme="dark" />
        </div>
      </div>
    </div>
  );
}
