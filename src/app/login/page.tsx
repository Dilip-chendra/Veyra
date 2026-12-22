"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, AlertCircle, Check, Info } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { OAuthButtons } from "@/components/auth/OAuthButtons";
import { LoadingButton } from "@/components/ui/loading";
import { AIProviderStack } from "@/components/ai/AIProviderStack";
import { StartupProgramSupporters } from "@/components/trust/StartupProgramSupporters";
import { trackAnalyticsEvent } from "@/lib/analytics";

export default function LoginPage() {
  const router = useRouter();
  const [authMode, setAuthMode] = useState<"otp" | "password">("otp");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [rememberEmail, setRememberEmail] = useState(true);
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
            `${providerParam || "Social"} authentication is pending client ID setup in environment settings. Please sign in with email/password or configure credentials.`
          );
        } else if (errParam === "oauth_credentials_missing") {
          setOauthNotice("OAuth client secret is not configured in server environment.");
        } else if (errParam === "invalid_oauth_state") {
          setError("OAuth state verification failed. Please try again.");
        } else if (errParam === "oauth_service_degraded") {
          setError(
            "Authentication database recovery is in progress. Please retry in a few seconds or sign in using Email OTP."
          );
        } else if (errParam) {
          setError(`Authentication error: ${errParam.replace(/_/g, " ")}`);
        }

        const savedEmail = localStorage.getItem("veyra_remembered_email");
        if (savedEmail) {
          setEmail(savedEmail);
          setRememberEmail(true);
        }
      } catch (e) {}
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOtpNotice(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();

      if (authMode === "otp") {
        if (!otpSent) {
          const res = await fetch("/api/auth/email-otp/request", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: cleanEmail }),
          });
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || "Unable to send verification code");
          }
          setOtpSent(true);
          setOtpNotice(data.message || "Check your email for the 6-digit verification code.");
          return;
        }

        const res = await fetch("/api/auth/email-otp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail, code: otpCode.trim() }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Invalid or expired verification code");
        }
        if (typeof window !== "undefined") {
          try {
            if (data.user) localStorage.setItem("veyra_user", JSON.stringify(data.user));
            if (rememberEmail) localStorage.setItem("veyra_remembered_email", cleanEmail);
            else localStorage.removeItem("veyra_remembered_email");
            window.dispatchEvent(new Event("veyra_auth_change"));
          } catch {}
        }
        trackAnalyticsEvent("login", { method: "email_otp" }, `otp_${data.user?.id || Date.now()}`);
        window.location.href = getSafeReturnUrl();
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.code === "PASSWORD_EDGE_UNSUPPORTED") {
          setAuthMode("otp");
          const otpReq = await fetch("/api/auth/email-otp/request", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: cleanEmail, mode: "login" }),
          }).catch(() => null);
          if (otpReq && otpReq.ok) {
            setOtpSent(true);
            setOtpNotice(
              "Legacy password login is bridged to Email Verification on Edge to preserve bcrypt(12) security. We sent a 6-digit code to your email — enter it below to access your existing account."
            );
          } else {
            setOtpSent(false);
            setOtpNotice(
              data.error ||
                "Switched to instant 6-digit Email Code sign-in — click below to receive your code now."
            );
          }
          return;
        }
        throw new Error(data.error || "Login failed");
      }

      if (typeof window !== "undefined") {
        try {
          if (data.user) {
            localStorage.setItem("veyra_user", JSON.stringify(data.user));
          }
          if (rememberEmail) {
            localStorage.setItem("veyra_remembered_email", cleanEmail);
          } else {
            localStorage.removeItem("veyra_remembered_email");
          }
          window.dispatchEvent(new Event("veyra_auth_change"));
        } catch (e) {}
      }

      trackAnalyticsEvent("login", { method: "password" }, `pw_${data.user?.id || Date.now()}`);
      window.location.href = getSafeReturnUrl();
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
          <h1 className="text-2xl font-bold tracking-tight text-white">Welcome Back to Veyrai</h1>
          <p className="text-xs text-slate-400">Sign in to your isolated candidate or employer account</p>
        </div>

        {error && (
          <div className="flex flex-col gap-1.5 p-3 bg-rose-950/70 border border-rose-800 rounded-xl text-xs text-rose-200">
            <div className="flex items-center justify-between gap-2">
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
            {error.toLowerCase().includes("invalid email or password") && (
              <div className="pl-6 text-[11px] text-slate-300">
                Forgotten your password?{" "}
                <Link
                  href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`}
                  className="text-indigo-400 hover:text-indigo-300 font-semibold underline underline-offset-2"
                >
                  Reset your password here
                </Link>
              </div>
            )}
          </div>
        )}

        {oauthNotice && (
          <div className="flex items-start gap-2 p-3 bg-amber-950/70 border border-amber-800 rounded-xl text-xs text-amber-200">
            <Info className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
            <span>{oauthNotice}</span>
          </div>
        )}

        {/* Social Authentication */}
        <OAuthButtons mode="login" />

        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800/90 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => { setAuthMode("password"); setError(null); setOtpNotice(null); }}
            className={`py-1.5 rounded-lg transition-colors ${authMode === "password" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-slate-200"}`}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => { setAuthMode("otp"); setError(null); }}
            className={`py-1.5 rounded-lg transition-colors ${authMode === "otp" ? "bg-indigo-600/20 text-indigo-300 border border-indigo-500/30" : "text-slate-400 hover:text-slate-200"}`}
          >
            Email Code (Fast)
          </button>
        </div>

        {otpNotice && (
          <div className="flex items-start gap-2 p-3 bg-indigo-950/60 border border-indigo-700/60 rounded-xl text-xs text-indigo-200">
            <Check className="w-4 h-4 shrink-0 text-indigo-400 mt-0.5" />
            <span>{otpNotice}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-xs font-semibold text-slate-300">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck="false"
                required
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          {authMode === "password" ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-xs font-semibold text-slate-300">Password</label>
                <Link
                  href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`}
                  className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>
          ) : otpSent ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-otp" className="text-xs font-semibold text-slate-300">6-Digit Email Code</label>
                <button
                  type="button"
                  onClick={() => { setOtpSent(false); setOtpCode(""); setOtpNotice(null); }}
                  className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 transition-colors"
                >
                  Resend / change email
                </button>
              </div>
              <input
                id="login-otp"
                name="otp"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl px-4 py-2 text-sm font-mono tracking-[0.35em] text-center text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          ) : null}

          <div className="flex items-center justify-between text-xs pt-1">
            <label className="flex items-center gap-2 cursor-pointer select-none text-slate-400 hover:text-slate-200">
              <input
                type="checkbox"
                checked={rememberEmail}
                onChange={(e) => setRememberEmail(e.target.checked)}
                className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-0 cursor-pointer"
              />
              <span className="text-[11px] font-medium text-slate-300">Remember email on this device</span>
            </label>
          </div>

          <LoadingButton
            type="submit"
            isLoading={loading}
            loadingText={authMode === "otp" ? (otpSent ? "Verifying code..." : "Sending code...") : "Signing in..."}
            variant="primary"
            fullWidth
            icon={ArrowRight}
            iconPosition="right"
            className="py-2.5 text-xs font-bold shadow-lg shadow-indigo-600/20"
          >
            {authMode === "otp" ? (otpSent ? "Verify & Sign In" : "Send 6-Digit Sign-In Code") : "Sign In to Account"}
          </LoadingButton>
        </form>

        <div className="text-center pt-2 space-y-2 text-xs text-slate-400">
          <div>
            Don&apos;t have an account?{" "}
            <Link
              href={returnUrl ? `/signup?returnUrl=${encodeURIComponent(returnUrl)}` : "/signup"}
              className="text-indigo-400 hover:text-indigo-300 font-semibold underline"
            >
              Create an account
            </Link>
          </div>
          <div>
            <Link
              href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}&recovery=1` : "?recovery=1"}`}
              className="text-[11px] text-slate-400 hover:text-indigo-300 underline underline-offset-2"
            >
              Legacy password or lost email inbox? Account recovery options
            </Link>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800/80 flex flex-col items-center gap-3 w-full">
          <AIProviderStack label="Powered by Veyrai AI Ecosystem" size="xs" />
          <StartupProgramSupporters variant="compact" theme="dark" className="w-full" />
        </div>
      </div>
    </div>
  );
}
