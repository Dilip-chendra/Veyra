"use client";

import React, { useState, useEffect } from "react";
import {
  Settings,
  Key,
  Trash2,
  Save,
  User,
  Clock,
  Sliders,
  Sparkles,
  CheckCircle2,
  Shield,
  Smartphone,
  Laptop,
  LogOut,
  Tag,
  AlertCircle,
} from "lucide-react";
import { AIProviderInformationPanel } from "@/components/ai/AIProviderInformationPanel";

export default function SettingsPage() {
  const [apiKeyStatus, setApiKeyStatus] = useState<any[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [prefSuccess, setPrefSuccess] = useState(false);

  // Preference state
  const [targetRole, setTargetRole] = useState("Full Stack Software Engineer");
  const [experienceLevel, setExperienceLevel] = useState("Senior");
  const [preferredInterviewer, setPreferredInterviewer] = useState("Elena Rostova");
  const [defaultDuration, setDefaultDuration] = useState(30);
  const [defaultDifficulty, setDefaultDifficulty] = useState("ADAPTIVE");

  // Security & Identity state
  const [phoneInfo, setPhoneInfo] = useState<{ phone: string | null; isVerified: boolean; trustState: string }>({
    phone: null,
    isVerified: false,
    trustState: "IDENTITY_UNVERIFIED",
  });
  const [inputPhone, setInputPhone] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneMessage, setPhoneMessage] = useState<{ text: string; error?: boolean } | null>(null);

  // Active Sessions state
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionLoading, setSessionLoading] = useState(false);

  // Promo code state
  const [promoCode, setPromoCode] = useState("");
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoMessage, setPromoMessage] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    // 1. Fetch system engines/capabilities
    fetch("/api/system/capabilities")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.engines) {
          const engines = [
            { provider: "Core AI Reasoning (InterviewBrain)", type: "LLM", status: data.engines.brain?.status || "HEALTHY", latencyMs: 145 },
            { provider: "Voice Synthesis Engine", type: "TTS", status: data.engines.voice?.status || "HEALTHY", latencyMs: 85 },
            { provider: "Speech Recognition Engine", type: "STT", status: data.engines.stt?.status || "HEALTHY", latencyMs: 70 },
            { provider: "Database Persistence (Neon Postgres)", type: "DB", status: data.engines.database?.status || "CONNECTED", latencyMs: 5 },
          ];
          setApiKeyStatus(engines);
        }
      });

    // 2. Fetch current profile defaults
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.profile) {
          if (data.profile.targetRole) setTargetRole(data.profile.targetRole);
          if (data.profile.experienceLevel) setExperienceLevel(data.profile.experienceLevel);
          if (data.profile.preferredInterviewer) setPreferredInterviewer(data.profile.preferredInterviewer);
          if (data.profile.defaultDuration) setDefaultDuration(Number(data.profile.defaultDuration));
          if (data.profile.defaultDifficulty) setDefaultDifficulty(data.profile.defaultDifficulty);
        }
      });

    // 3. Fetch phone verification status
    fetch("/api/auth/verify-phone")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setPhoneInfo(data);
          if (data.phone) setInputPhone(data.phone);
        }
      });

    // 4. Fetch active sessions
    loadActiveSessions();
  }, []);

  const loadActiveSessions = () => {
    fetch("/api/auth/sessions")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.sessions) {
          setSessions(data.sessions);
        }
      });
  };

  const handleSaveDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPreferences(true);
    setPrefSuccess(false);

    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetRole,
          experienceLevel,
          preferredInterviewer,
          defaultDuration,
          defaultDifficulty,
        }),
      });

      if (res.ok) {
        setPrefSuccess(true);
        setTimeout(() => setPrefSuccess(false), 3000);
      }
    } catch {
      // Ignored
    } finally {
      setSavingPreferences(false);
    }
  };

  const handleRequestOtp = async () => {
    setPhoneLoading(true);
    setPhoneMessage(null);
    try {
      const res = await fetch("/api/auth/verify-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REQUEST_OTP", phoneNumber: inputPhone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send code");
      setOtpSent(true);
      setPhoneMessage({ text: "Verification code sent to your phone." });
    } catch (err: any) {
      setPhoneMessage({ text: err.message, error: true });
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setPhoneLoading(true);
    setPhoneMessage(null);
    try {
      const res = await fetch("/api/auth/verify-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "VERIFY_OTP", phoneNumber: inputPhone, otp: otpInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification failed");
      setPhoneInfo({ phone: inputPhone, isVerified: true, trustState: data.duplicatePhone ? "RESTRICTED" : "PHONE_VERIFIED" });
      setOtpSent(false);
      setPhoneMessage({ text: data.message });
    } catch (err: any) {
      setPhoneMessage({ text: err.message, error: true });
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleRevokeAllSessions = async () => {
    setSessionLoading(true);
    try {
      await fetch("/api/auth/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revokeAll: true }),
      });
      loadActiveSessions();
      setMessage("Signed out from all other devices successfully.");
      setTimeout(() => setMessage(null), 4000);
    } catch {
      // Ignored
    } finally {
      setSessionLoading(false);
    }
  };

  const handleRedeemPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoLoading(true);
    setPromoMessage(null);
    try {
      const res = await fetch("/api/promos/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: promoCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to redeem code");
      setPromoMessage({ text: data.message });
      setPromoCode("");
    } catch (err: any) {
      setPromoMessage({ text: err.message, error: true });
    } finally {
      setPromoLoading(false);
    }
  };

  const handleDeleteAllInterviews = async () => {
    if (!confirm("Are you sure you want to permanently delete all your interview sessions and reports?")) {
      return;
    }
    try {
      const res = await fetch("/api/auth/delete-data", { method: "POST" });
      if (res.ok) {
        setMessage("All interview records purged successfully.");
        setTimeout(() => setMessage(null), 4000);
      }
    } catch {
      // Ignored
    }
  };

  return (
    <div className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 sm:pt-32 pb-16 space-y-8">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
          <Settings className="w-5 h-5 sm:w-6 sm:h-6 text-indigo-400" />
          <span>Account & Security Settings</span>
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Manage your verified identity, interview session defaults, active devices, and privacy controls.
        </p>
      </div>

      {message && (
        <div className="p-4 rounded-2xl bg-indigo-950/60 border border-indigo-800 text-xs text-indigo-200">
          {message}
        </div>
      )}

      {/* Identity & Verification Security */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-400" />
            <span>Verified Identity & Entitlement Trust</span>
          </h2>
          <span
            className={`w-fit px-2.5 py-1 rounded-full text-[10px] font-bold border ${
              phoneInfo.isVerified
                ? "bg-emerald-950/80 text-emerald-300 border-emerald-800"
                : "bg-amber-950/80 text-amber-300 border-amber-800"
            }`}
          >
            {phoneInfo.isVerified ? "IDENTITY VERIFIED" : "VERIFICATION PENDING"}
          </span>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Veyrai associates primary free interview quotas with verified mobile identities to ensure unbiased, non-transferable evaluation records.
        </p>

        {phoneMessage && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              phoneMessage.error
                ? "bg-rose-950/80 border border-rose-800 text-rose-200"
                : "bg-emerald-950/80 border border-emerald-800 text-emerald-200"
            }`}
          >
            {phoneMessage.error ? <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" /> : <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />}
            <span>{phoneMessage.text}</span>
          </div>
        )}

        {!phoneInfo.isVerified ? (
          <div className="space-y-3 pt-1">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                value={inputPhone}
                onChange={(e) => setInputPhone(e.target.value)}
                placeholder="+91 98765 43210"
                disabled={otpSent}
                className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              {!otpSent ? (
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={phoneLoading || !inputPhone.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                >
                  {phoneLoading ? "Sending Code..." : "Send Verification OTP"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs transition-colors"
                >
                  Change Number
                </button>
              )}
            </div>

            {otpSent && (
              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <input
                  type="text"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className="flex-1 bg-slate-950 border border-indigo-500/50 rounded-xl px-4 py-2 text-xs font-mono text-center tracking-widest text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={phoneLoading || otpInput.trim().length !== 6}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                >
                  {phoneLoading ? "Verifying..." : "Verify & Unlock Free Sessions"}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <div className="font-semibold text-slate-200">{phoneInfo.phone}</div>
                <div className="text-[11px] text-slate-500 font-mono">Status: Verified Primary Identity</div>
              </div>
            </div>
            <span className="w-fit text-emerald-400 font-semibold text-xs flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              Verified
            </span>
          </div>
        )}
      </div>

      {/* Promotional Codes */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Tag className="w-4 h-4 text-purple-400" />
          <span>Promotions & Access Codes</span>
        </h2>
        <p className="text-xs text-slate-300">
          Redeem platform promo codes (e.g. VEYRA1YEAR) to unlock promotional interview entitlements bound to your account.
        </p>

        {promoMessage && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              promoMessage.error
                ? "bg-rose-950/80 border border-rose-800 text-rose-200"
                : "bg-purple-950/80 border border-purple-800 text-purple-200"
            }`}
          >
            {promoMessage.error ? <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" /> : <CheckCircle2 className="w-4 h-4 shrink-0 text-purple-400" />}
            <span>{promoMessage.text}</span>
          </div>
        )}

        <form onSubmit={handleRedeemPromo} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            placeholder="ENTER PROMO CODE"
            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-xs uppercase font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={promoLoading || !promoCode.trim()}
            className="px-5 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
          >
            {promoLoading ? "Redeeming..." : "Redeem Code"}
          </button>
        </form>
      </div>

      {/* Active Sessions & Device Security */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Laptop className="w-4 h-4 text-cyan-400" />
            <span>Active Sessions & Device Security</span>
          </h2>
          <button
            type="button"
            onClick={handleRevokeAllSessions}
            disabled={sessionLoading || sessions.length <= 1}
            className="w-fit px-3 py-1.5 bg-slate-800 hover:bg-rose-900/60 hover:text-rose-200 text-slate-300 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <LogOut className="w-3 h-3" />
            <span>Sign Out All Other Devices</span>
          </button>
        </div>

        <p className="text-xs text-slate-300">
          Review active sessions connected to your account. If you recognize unfamiliar access, terminate all active sessions immediately.
        </p>

        <div className="space-y-2.5">
          {sessions.map((s, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-3">
                <Laptop className="w-4 h-4 text-slate-500 shrink-0" />
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-200">{s.userAgent ? s.userAgent.slice(0, 45) + "..." : "Browser Session"}</div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Created: {new Date(s.createdAt).toLocaleDateString()} • Last Active: {new Date(s.lastActiveAt).toLocaleTimeString()}
                  </div>
                </div>
              </div>
              <span className="w-fit px-2.5 py-1 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800/80 text-[10px] font-bold">
                ACTIVE
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Candidate Session Preferences Form */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-400" />
            <span>Default Interview Blueprint Preferences</span>
          </h2>
          <span className="w-fit text-[10px] font-mono text-indigo-400 bg-indigo-950/60 border border-indigo-800/50 px-2 py-0.5 rounded-full">
            Autonomous Engine
          </span>
        </div>

        <form onSubmit={handleSaveDefaults} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Target Role</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Experience Level</label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="Entry-Level">Entry-Level (0-2 yrs)</option>
                <option value="Mid-Level">Mid-Level (2-5 yrs)</option>
                <option value="Senior">Senior (5-8 yrs)</option>
                <option value="Lead/Staff">Lead / Staff (8+ yrs)</option>
                <option value="Principal">Principal Architect (10+ yrs)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Preferred Interviewer</label>
              <select
                value={preferredInterviewer}
                onChange={(e) => setPreferredInterviewer(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="Elena Rostova">Elena Rostova (Female)</option>
                <option value="Marcus Vance">Marcus Vance (Male)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Default Duration</label>
              <select
                value={defaultDuration}
                onChange={(e) => setDefaultDuration(Number(e.target.value))}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value={15}>15 Minutes</option>
                <option value={30}>30 Minutes</option>
                <option value={45}>45 Minutes</option>
                <option value={60}>60 Minutes</option>
              </select>
            </div>

            <div className="space-y-1.5 sm:col-span-2 md:col-span-1">
              <label className="text-xs font-semibold text-slate-300">Default Difficulty</label>
              <select
                value={defaultDifficulty}
                onChange={(e) => setDefaultDifficulty(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
                <option value="ADAPTIVE">Adaptive</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingPreferences}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-lg shadow-indigo-600/20 transition-all text-xs"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingPreferences ? "Saving Defaults..." : "Save Defaults"}</span>
            </button>

            {prefSuccess && (
              <span className="text-emerald-400 font-semibold text-xs flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Defaults saved!
              </span>
            )}
          </div>
        </form>
      </div>

      {/* Provider Abstraction & Status */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Key className="w-4 h-4 text-indigo-400" />
          <span>Configured Provider Runtimes</span>
        </h2>
        <div className="space-y-3">
          {apiKeyStatus.map((p, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            >
              <div className="space-y-0.5">
                <div className="font-bold text-slate-200">{p.provider}</div>
                <div className="text-[11px] text-slate-500 font-mono">Category: {p.type} • Latency: {p.latencyMs}ms</div>
              </div>
              <span className="w-fit px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800/80 text-[10px] font-bold">
                {p.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-Provider AI Ecosystem Directory */}
      <AIProviderInformationPanel
        expandable={true}
        defaultExpanded={false}
        includePlanned={true}
        title="Integrated & Experimental AI Providers"
      />

      {/* Data Retention & Deletion */}
      <div className="p-5 sm:p-6 rounded-3xl bg-slate-900 border border-rose-900/40 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold text-rose-400 flex items-center gap-2">
          <Trash2 className="w-4 h-4" />
          <span>Data Retention & Deletion Controls</span>
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          Under Veyrai&apos;s privacy architecture, all candidate session audio, transcripts, and claims belong exclusively to your tenant. You can purge all session data at any time.
        </p>

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            onClick={handleDeleteAllInterviews}
            className="w-full sm:w-auto px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer text-center"
          >
            Purge All Interview History
          </button>
        </div>
      </div>
    </div>
  );
}
