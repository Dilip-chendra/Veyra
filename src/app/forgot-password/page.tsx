"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { 
  ArrowRight, 
  Lock, 
  Mail, 
  KeyRound, 
  CheckCircle2, 
  AlertCircle, 
  ArrowLeft,
  Eye,
  EyeOff,
  RotateCw
} from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

function ForgotPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [recoverySigningIn, setRecoverySigningIn] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [showInboxRecovery, setShowInboxRecovery] = useState(false);
  const [contactEmail, setContactEmail] = useState("");
  const [appealNote, setAppealNote] = useState("");
  const [appealSent, setAppealSent] = useState<string | null>(null);

  useEffect(() => {
    const qEmail = searchParams.get("email");
    if (qEmail) {
      setEmail(qEmail);
    }
    if (searchParams.get("recovery") === "1") {
      setShowInboxRecovery(true);
    }
  }, [searchParams]);

  // Step 1: Request 6-digit Verification Code
  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResendNotice(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to send verification code. Please try again.");
      }

      setMaskedEmail(data.maskedEmail || cleanEmail);
      setStep(2);
    } catch (err: any) {
      setError(err.message || "Failed to process request. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Resend Verification Code
  const handleResendCode = async () => {
    if (resending || loading) return;
    setError(null);
    setResendNotice(null);
    setResending(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to resend code. Please try again shortly.");
      }

      setResendNotice("A new 6-digit verification code has been dispatched to your email.");
      setCode("");
    } catch (err: any) {
      setError(err.message || "Could not resend code.");
    } finally {
      setResending(false);
    }
  };

  // Change Email (Phase 44 Requirement)
  const handleChangeEmail = () => {
    setStep(1);
    setCode("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
    setResendNotice(null);
  };

  // Step 2: Reset Password with Verified Code
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResendNotice(null);

    const cleanCode = code.replace(/\D/g, "").trim();

    if (cleanCode.length !== 6) {
      setError("Please enter the complete 6-digit verification code.");
      return;
    }

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match. Please re-enter.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code: cleanCode,
          newPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.code === "PASSWORD_EDGE_UNSUPPORTED") {
          setError(
            "Updating a bcrypt(12) password exceeds Edge CPU limits — click 'Verify 6-Digit Code & Sign In Now' below to sign directly into your recovered account with all history preserved."
          );
          return;
        }
        throw new Error(data.error || "Failed to reset password.");
      }

      setStep(3);
    } catch (err: any) {
      setError(err.message || "Failed to reset password.");
    } finally {
      setLoading(false);
    }
  };

  const handleEdgeRecoverySignIn = async () => {
    setError(null);
    const cleanCode = code.replace(/\D/g, "").trim();
    if (cleanCode.length !== 6) {
      setError("Please enter the 6-digit recovery code first.");
      return;
    }
    setRecoverySigningIn(true);
    try {
      const res = await fetch("/api/auth/recovery-signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code: cleanCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Invalid or expired recovery code.");
      }
      if (typeof window !== "undefined" && data.user) {
        try {
          localStorage.setItem("veyra_user", JSON.stringify(data.user));
          window.dispatchEvent(new Event("veyra_auth_change"));
        } catch {}
      }
      window.location.href = "/dashboard";
    } catch (err: any) {
      setError(err.message || "Failed to complete recovery sign-in.");
    } finally {
      setRecoverySigningIn(false);
    }
  };

  const handleManualInboxAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAppealSent(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/account-recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          contactEmail: contactEmail.trim().toLowerCase(),
          note: appealNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to submit recovery request.");
      setAppealSent(data.message || "Manual account recovery request logged for Founder Security Review.");
    } catch (err: any) {
      setError(err.message || "Failed to submit manual recovery request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 pt-24 pb-16">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl space-y-6">
        {/* Brand Logo & Heading */}
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 mb-2">
            <BrandLogo size={36} showWordmark={false} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            {step === 1 && "Forgot Your Password?"}
            {step === 2 && "Reset Your Password"}
            {step === 3 && "Password Updated Successfully"}
          </h1>
          <p className="text-xs text-slate-400">
            {step === 1 && "Enter the email address associated with your Veyrai account"}
            {step === 2 && "Enter your 6-digit verification code and new password"}
            {step === 3 && "Your password has been changed. You can now sign in with your new password"}
          </p>
        </div>

        {/* Error Notification */}
        {error && (
          <div className="flex items-center gap-2 p-3 bg-rose-950/70 border border-rose-800 rounded-xl text-xs text-rose-200">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Resend Success Notification */}
        {resendNotice && (
          <div className="flex items-center gap-2 p-3 bg-emerald-950/60 border border-emerald-800/80 rounded-xl text-xs text-emerald-200">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{resendNotice}</span>
          </div>
        )}

        {/* STEP 1: Enter Email */}
        {step === 1 && (
          <form onSubmit={handleRequestCode} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="forgot-email" className="text-xs font-semibold text-slate-300">Registered Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck="false"
                  required
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? "Sending Verification Code..." : "Send Verification Code"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <div className="text-center pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Sign In</span>
              </Link>
            </div>
          </form>
        )}

        {/* STEP 2: Code & New Password */}
        {step === 2 && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            {/* Delivery Confirmation Box */}
            <div className="p-3.5 bg-indigo-950/40 border border-indigo-800/60 rounded-xl text-xs space-y-1 text-slate-300">
              <div className="flex items-center gap-1.5 font-semibold text-indigo-300">
                <Mail className="w-4 h-4 text-indigo-400" />
                <span>Verification code sent</span>
              </div>
              <p className="text-[11px] text-slate-400">
                We sent a 6-digit code to <strong className="text-slate-200 font-mono">{maskedEmail || email}</strong>
              </p>
              <p className="text-[11px] text-slate-400">
                Check your inbox and spam folder. The code expires in 10 minutes.
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-code" className="text-xs font-semibold text-slate-300">6-Digit Verification Code</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
                <input
                  id="reset-code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]*"
                  required
                  maxLength={6}
                  placeholder="123456"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-200 font-mono tracking-widest placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-new-password" className="text-xs font-semibold text-slate-300">New Password (min 8 characters)</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
                <input
                  id="reset-new-password"
                  name="new-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-10 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-500 hover:text-slate-300 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="reset-confirm-password" className="text-xs font-semibold text-slate-300">Confirm New Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-3 text-slate-500" />
                <input
                  id="reset-confirm-password"
                  name="confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  placeholder="Repeat new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-10 pr-4 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleEdgeRecoverySignIn}
              disabled={recoverySigningIn || loading}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>{recoverySigningIn ? "Signing In..." : "Verify 6-Digit Code & Sign In Now"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={loading || recoverySigningIn}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <span>{loading ? "Updating Password..." : "Or Update Password (Node Mode)"}</span>
            </button>

            <div className="flex items-center justify-between text-[11px] pt-1">
              <button
                type="button"
                onClick={handleResendCode}
                disabled={resending || loading}
                className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RotateCw className={`w-3 h-3 ${resending ? "animate-spin" : ""}`} />
                <span>{resending ? "Sending..." : "Resend Code"}</span>
              </button>

              <button
                type="button"
                onClick={handleChangeEmail}
                className="text-slate-400 hover:text-slate-200 font-medium underline underline-offset-2 cursor-pointer"
              >
                Change Email
              </button>
            </div>

            <div className="text-center pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Return to Sign In</span>
              </Link>
            </div>
          </form>
        )}

        {/* STEP 3: Success Screen */}
        {step === 3 && (
          <div className="text-center space-y-4 py-2">
            <div className="inline-flex p-3 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-white">Password Updated Successfully</h2>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Your password has been securely updated. You can now sign in using your new credentials.
              </p>
            </div>
            <Link
              href="/login"
              className="inline-flex w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-indigo-600/20 transition-all items-center justify-center gap-2"
            >
              <span>Sign In to Account</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
        {/* Manual Unavailable-Inbox Recovery Drawer */}
        {step !== 3 && (
          <div className="pt-3 border-t border-slate-800/80 space-y-3">
            <button
              type="button"
              onClick={() => setShowInboxRecovery((v) => !v)}
              className="text-[11px] font-medium text-slate-400 hover:text-indigo-300 underline underline-offset-2 w-full text-center cursor-pointer"
            >
              {showInboxRecovery ? "Hide manual inbox recovery" : "Lost access to your registered email inbox? Request manual review"}
            </button>

            {showInboxRecovery && (
              <form onSubmit={handleManualInboxAppeal} className="space-y-2.5 p-3.5 rounded-2xl bg-slate-950/90 border border-slate-800 text-xs">
                <p className="text-[11px] text-slate-400">
                  For legacy password accounts whose old university or work email inbox is no longer accessible. No data is exposed without verified identity confirmation.
                </p>
                {appealSent && (
                  <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-700/70 text-emerald-200 text-[11px]">
                    {appealSent}
                  </div>
                )}
                <input
                  type="email"
                  required
                  placeholder="Previous registered account email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500"
                />
                <input
                  type="email"
                  required
                  placeholder="Reachable contact email for verification"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500"
                />
                <textarea
                  rows={2}
                  maxLength={350}
                  placeholder="Optional details (e.g. approximate signup month or past interview role)"
                  value={appealNote}
                  onChange={(e) => setAppealNote(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 placeholder-slate-500"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 bg-indigo-600/90 hover:bg-indigo-500 text-white text-[11px] font-bold rounded-lg cursor-pointer"
                >
                  {loading ? "Submitting Appeal..." : "Submit Manual Account Recovery Request"}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={
      <div className="flex-1 flex items-center justify-center px-4 pt-24 pb-16">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center text-slate-400 text-xs">
          Loading recovery portal...
        </div>
      </div>
    }>
      <ForgotPasswordContent />
    </Suspense>
  );
}
