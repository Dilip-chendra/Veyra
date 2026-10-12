"use client";

import React, { useEffect, useState } from "react";
import {
  Award,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  User,
  Save,
  FileText,
  GitBranch,
  Clock,
  Sliders,
  Sparkles,
} from "lucide-react";

export default function ProfilePage() {
  const [profileData, setProfileData] = useState<any>(null);
  const [targetRole, setTargetRole] = useState("Full Stack Software Engineer");
  const [experienceLevel, setExperienceLevel] = useState("Senior");
  const [githubHandle, setGithubHandle] = useState("");
  const [preferredInterviewer, setPreferredInterviewer] = useState("Elena Rostova");
  const [defaultDuration, setDefaultDuration] = useState(30);
  const [defaultDifficulty, setDefaultDifficulty] = useState("ADAPTIVE");
  const [targetCompanies, setTargetCompanies] = useState("");
  const [interviewGoals, setInterviewGoals] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setProfileData(data);
          if (data.profile) {
            setTargetRole(data.profile.targetRole || "Full Stack Software Engineer");
            setExperienceLevel(data.profile.experienceLevel || "Senior");
            setGithubHandle(data.profile.githubHandle || "");
            setPreferredInterviewer(data.profile.preferredInterviewer || "Elena Rostova");
            setDefaultDuration(Number(data.profile.defaultDuration) || 30);
            setDefaultDifficulty(data.profile.defaultDifficulty || "ADAPTIVE");
            setTargetCompanies(data.profile.targetCompanies || "");
            setInterviewGoals(data.profile.interviewGoals || "");
          }
        }
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedSuccess(false);

    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetRole,
          experienceLevel,
          githubHandle,
          preferredInterviewer,
          defaultDuration,
          defaultDifficulty,
          targetCompanies,
          interviewGoals,
        }),
      });
      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      }
    } catch (err) {
      console.error("Failed to save profile:", err);
    } finally {
      setSaving(false);
    }
  };

  const claims = profileData?.claims || [];
  const verified = claims.filter((c: any) => c.status === "VERIFIED");
  const untested = claims.filter((c: any) => c.status === "UNTESTED");
  const resumes = profileData?.resumes || [];
  const projects = profileData?.projects || [];

  return (
    <div className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800/80 text-xs font-semibold text-indigo-300">
          <Award className="w-3.5 h-3.5 text-indigo-400" />
          <span>Candidate Knowledge Model</span>
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Candidate Profile & Interview Memory</h1>
        <p className="text-xs text-slate-400 leading-relaxed">
          Configure your preferences once. Veyrai persistently remembers your target role, seniority, preferred interviewer, and claims to automatically customize all upcoming interview sessions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Col: Preferences Form */}
        <div className="lg:col-span-1 p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <User className="w-4 h-4 text-indigo-400" />
            <span>Interview Defaults</span>
          </h2>

          <form onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold">Target Engineering Role</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Full Stack Software Engineer"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold">Seniority Level</label>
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
              <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-slate-400" />
                <span>GitHub Handle</span>
              </label>
              <input
                type="text"
                value={githubHandle}
                onChange={(e) => setGithubHandle(e.target.value)}
                placeholder="e.g. username"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>Default Interviewer Persona</span>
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

            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold">Target Companies / Level</label>
              <input
                type="text"
                value={targetCompanies}
                onChange={(e) => setTargetCompanies(e.target.value)}
                placeholder="e.g. Google, Stripe, Meta, High-Scale Startups"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-slate-300 font-semibold">Interview Objectives</label>
              <textarea
                rows={2}
                value={interviewGoals}
                onChange={(e) => setInterviewGoals(e.target.value)}
                placeholder="e.g. Practice system design trade-offs and live concurrency defense"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-lg shadow-indigo-600/20 transition-all"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Save Preferences"}</span>
            </button>

            {savedSuccess && (
              <div className="text-emerald-400 text-[11px] font-semibold text-center bg-emerald-950/60 border border-emerald-800/80 py-1.5 rounded-lg">
                ✓ Preferences saved! Pre-filling upcoming interviews.
              </div>
            )}
          </form>
        </div>

        {/* Right 2 Cols: Claims, Resumes & Verified Abilities */}
        <div className="lg:col-span-2 space-y-6">
          {/* Saved Resumes & Documents */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-400" />
                <span>Saved Resumes ({resumes.length})</span>
              </h2>
            </div>
            {resumes.length === 0 ? (
              <div className="text-xs text-slate-400 italic p-3 bg-slate-950 rounded-2xl border border-slate-800/80">
                No resumes uploaded yet. Upload a resume during interview setup to save it permanently.
              </div>
            ) : (
              <div className="space-y-2">
                {resumes.map((r: any) => (
                  <div key={r.id} className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-xs flex items-center justify-between">
                    <span className="font-semibold text-slate-200">{r.filename}</span>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Uploaded {new Date(r.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Verified Abilities */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                <span>Verified Abilities ({verified.length})</span>
              </h2>
              <span className="text-[10px] text-slate-500">Only marked after actual transcript proof</span>
            </div>

            {verified.length === 0 ? (
              <div className="text-xs text-slate-400 italic p-4 bg-slate-950 rounded-2xl border border-slate-800/80">
                No abilities verified yet. Complete an interview session where your answers demonstrate deep technical reasoning to verify claims.
              </div>
            ) : (
              <div className="space-y-2">
                {verified.map((v: any) => (
                  <div key={v.id} className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-xs space-y-1">
                    <div className="font-semibold text-slate-200">{v.claimText}</div>
                    <div className="text-[10px] text-emerald-400 font-mono">Status: Verified with Evidence</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Untested Claims */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-amber-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>Untested Claims & Unknowns ({untested.length})</span>
              </h2>
              <span className="text-[10px] text-slate-500">Targeted in upcoming interviews</span>
            </div>

            {untested.length === 0 ? (
              <div className="text-xs text-slate-400 italic p-4 bg-slate-950 rounded-2xl border border-slate-800/80">
                No untested claims logged. Upload a resume to automatically extract quantified claims.
              </div>
            ) : (
              <div className="space-y-2">
                {untested.map((u: any) => (
                  <div key={u.id} className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-slate-500">
                      <span className="font-mono uppercase">{u.source}</span>
                      <span className="text-amber-400 font-semibold">Untested</span>
                    </div>
                    <div className="text-slate-300">{u.claimText}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
