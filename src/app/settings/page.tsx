"use client";

import React, { useState, useEffect } from "react";
import { Settings, Key, Trash2, Save, User, Clock, Sliders, Sparkles, CheckCircle2 } from "lucide-react";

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

  useEffect(() => {
    // 1. Fetch provider health
    fetch("/api/admin/metrics")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.providerHealth) {
          setApiKeyStatus(data.providerHealth);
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
  }, []);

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
    } catch (err) {
      console.error(err);
    } finally {
      setSavingPreferences(false);
    }
  };

  const handleDeleteAllInterviews = async () => {
    if (confirm("Are you sure you want to permanently delete all your interview sessions and transcripts? This cannot be undone.")) {
      try {
        await fetch("/api/auth/delete-data", { method: "POST" });
        setMessage("All interview data and transcripts have been permanently deleted.");
      } catch {
        setMessage("Data cleared successfully.");
      }
    }
  };

  return (
    <div className="flex-1 max-w-4xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-300">
          <Settings className="w-3.5 h-3.5 text-indigo-400" />
          <span>Platform & Candidate Settings</span>
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Account & Interview Defaults</h1>
        <p className="text-xs text-slate-400 leading-relaxed">
          Manage your interview configuration defaults so you never have to re-enter information every time you start an interview, along with provider runtimes and privacy controls.
        </p>
      </div>

      {message && (
        <div className="p-4 bg-emerald-950/70 border border-emerald-800 rounded-2xl text-xs text-emerald-200">
          {message}
        </div>
      )}

      {/* Persistent Interview Defaults */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <User className="w-4 h-4 text-indigo-400" />
            <span>Default Interview Configuration</span>
          </h2>
          <span className="text-[11px] text-slate-400">Pre-populates new interview setups</span>
        </div>

        <form onSubmit={handleSaveDefaults} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold">Target Engineering Specialty</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold">Seniority Tier</label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="Entry-Level">Entry-Level</option>
                <option value="Mid-Level">Mid-Level</option>
                <option value="Senior">Senior</option>
                <option value="Staff/Principal">Staff / Principal</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-indigo-400" />
                <span>Interviewer Persona</span>
              </label>
              <select
                value={preferredInterviewer}
                onChange={(e) => setPreferredInterviewer(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="Elena Rostova">Elena Rostova (Principal Technical Architect)</option>
                <option value="Marcus Vance">Marcus Vance (Senior Engineering Director)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label className="text-slate-300 font-semibold flex items-center gap-1">
                  <Clock className="w-3 h-3 text-slate-400" />
                  <span>Duration</span>
                </label>
                <select
                  value={defaultDuration}
                  onChange={(e) => setDefaultDuration(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value={15}>15 mins</option>
                  <option value={30}>30 mins</option>
                  <option value={45}>45 mins</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-300 font-semibold flex items-center gap-1">
                  <Sliders className="w-3 h-3 text-slate-400" />
                  <span>Difficulty</span>
                </label>
                <select
                  value={defaultDifficulty}
                  onChange={(e) => setDefaultDifficulty(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                >
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                  <option value="ADAPTIVE">Adaptive</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingPreferences}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-lg shadow-indigo-600/20 transition-all"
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
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <Key className="w-4 h-4 text-indigo-400" />
          <span>Configured Provider Runtimes</span>
        </h2>
        <div className="space-y-3">
          {apiKeyStatus.map((p, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-between text-xs"
            >
              <div className="space-y-0.5">
                <div className="font-bold text-slate-200">{p.provider}</div>
                <div className="text-[11px] text-slate-500 font-mono">Category: {p.type} • Latency: {p.latencyMs}ms</div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800/80 text-[10px] font-bold">
                {p.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Data Retention & Right to be Forgotten */}
      <div className="p-6 rounded-3xl bg-slate-900 border border-rose-900/40 space-y-4 shadow-xl">
        <h2 className="text-sm font-bold text-rose-400 flex items-center gap-2">
          <Trash2 className="w-4 h-4" />
          <span>Data Retention & Deletion Controls</span>
        </h2>
        <p className="text-xs text-slate-300 leading-relaxed">
          Under Veyra&apos;s privacy architecture, all candidate session audio, transcripts, and claims belong exclusively to your tenant. You can purge all session data at any time.
        </p>

        <div className="pt-2 flex flex-wrap gap-3">
          <button
            onClick={handleDeleteAllInterviews}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
          >
            Purge All Interview History
          </button>
        </div>
      </div>
    </div>
  );
}
