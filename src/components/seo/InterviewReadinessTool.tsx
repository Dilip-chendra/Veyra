"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Check, CheckCircle2, AlertTriangle, ArrowRight, Sparkles, RefreshCw, Layers, ShieldCheck, Compass } from "lucide-react";

interface ChecklistItem {
  id: string;
  category: "Algorithms & Coding" | "System Architecture" | "Spoken Communication" | "Resume & Experience" | "Behavioral & STAR";
  label: string;
  weight: number;
  tip: string;
}

const CHECKLIST_ITEMS: ChecklistItem[] = [
  // Algorithms
  {
    id: "algo-1",
    category: "Algorithms & Coding",
    label: "Can explain Time & Space Complexity (Big-O) accurately before writing code",
    weight: 7,
    tip: "State both average and worst case asymptotic bounds for CPU and auxiliary memory.",
  },
  {
    id: "algo-2",
    category: "Algorithms & Coding",
    label: "Can implement Two Pointers, Sliding Window, and Hash Map patterns reliably",
    weight: 7,
    tip: "Essential for 70%+ of array and string technical screening questions.",
  },
  {
    id: "algo-3",
    category: "Algorithms & Coding",
    label: "Can write clean recursion boundaries and dynamic programming memoization",
    weight: 6,
    tip: "Always identify base cases and state transition relations before coding.",
  },
  // System Design
  {
    id: "sys-1",
    category: "System Architecture",
    label: "Can estimate scale, QPS, bandwidth, and storage capacity under 5 minutes",
    weight: 7,
    tip: "Practice back-of-the-envelope calculations for read/write ratios and peak traffic.",
  },
  {
    id: "sys-2",
    category: "System Architecture",
    label: "Can articulate SQL vs. NoSQL trade-offs and database index strategies",
    weight: 7,
    tip: "Defend ACID guarantees, B-tree indexes, sharding keys, and replication lag.",
  },
  {
    id: "sys-3",
    category: "System Architecture",
    label: "Can design caching layers (Redis/Memcached) and eviction/invalidation policies",
    weight: 6,
    tip: "Understand Cache-Aside, Write-Through, and stampede/thundering herd mitigation.",
  },
  // Spoken Communication
  {
    id: "comm-1",
    category: "Spoken Communication",
    label: "Speaks thought process out loud without awkward multi-minute silences",
    weight: 8,
    tip: "Narrate hypothesis, trade-offs, and verification steps as you think.",
  },
  {
    id: "comm-2",
    category: "Spoken Communication",
    label: "Asks clarifying questions on edge cases, null inputs, and constraints first",
    weight: 7,
    tip: "Never jump straight into writing code without confirming requirements.",
  },
  {
    id: "comm-3",
    category: "Spoken Communication",
    label: "Can handle pushback or invalidation from the interviewer calmly and flexibly",
    weight: 5,
    tip: "Treat interviewer pushback as collaborative hints rather than personal criticism.",
  },
  // Resume & Experience
  {
    id: "res-1",
    category: "Resume & Experience",
    label: "Can defend every technology and library mentioned on my resume in depth",
    weight: 7,
    tip: "If a tool is on your resume, you must know its internals and alternative options.",
  },
  {
    id: "res-2",
    category: "Resume & Experience",
    label: "Can explain the exact technical bottleneck and architecture of my key project",
    weight: 7,
    tip: "Be ready to explain why you chose your tech stack and what broke in production.",
  },
  {
    id: "res-3",
    category: "Resume & Experience",
    label: "Can substantiate performance metrics (e.g. 'reduced latency by 35%') with evidence",
    weight: 6,
    tip: "Know what profiling tools you used, baseline numbers, and post-launch results.",
  },
  // Behavioral & STAR
  {
    id: "behav-1",
    category: "Behavioral & STAR",
    label: "Has 4–5 well-rehearsed stories structured in Situation, Task, Action, Result",
    weight: 7,
    tip: "Spend 60% of your explanation detailing your explicit personal actions.",
  },
  {
    id: "behav-2",
    category: "Behavioral & STAR",
    label: "Can clearly articulate a major technical failure and what was learned from it",
    weight: 7,
    tip: "Demonstrate emotional maturity, root-cause blameless post-mortem, and remediation.",
  },
  {
    id: "behav-3",
    category: "Behavioral & STAR",
    label: "Uses personal agency ('I built', 'I decided') rather than hiding behind 'we'",
    weight: 6,
    tip: "Interviewers need to evaluate your individual contribution, not your team's.",
  },
];

export function InterviewReadinessTool() {
  const [checkedIds, setCheckedIds] = useState<Set<string>>(
    new Set(["algo-1", "comm-2", "res-1", "behav-1"])
  );
  const [selectedRole, setSelectedRole] = useState<string>("Full Stack / General SWE");

  const toggleItem = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const resetAll = () => setCheckedIds(new Set());
  const selectAll = () => setCheckedIds(new Set(CHECKLIST_ITEMS.map((item) => item.id)));

  // Calculate score
  const totalWeight = useMemo(
    () => CHECKLIST_ITEMS.reduce((sum, item) => sum + item.weight, 0),
    []
  );

  const currentScore = useMemo(() => {
    const earned = CHECKLIST_ITEMS.filter((item) => checkedIds.has(item.id)).reduce(
      (sum, item) => sum + item.weight,
      0
    );
    return Math.round((earned / totalWeight) * 100);
  }, [checkedIds, totalWeight]);

  const readinessTier = useMemo(() => {
    if (currentScore >= 85) {
      return {
        label: "Interview-Ready (Top Tier)",
        color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30",
        message: "You have verified strong fundamentals across all critical screening pillars. A live simulated practice session will help solidify muscle memory.",
      };
    }
    if (currentScore >= 65) {
      return {
        label: "Developing (Competitive with Gaps)",
        color: "text-indigo-400 bg-indigo-500/10 border-indigo-500/30",
        message: "Solid foundation in core areas, but specific gaps in system design or spoken defense could risk elimination in round two.",
      };
    }
    if (currentScore >= 40) {
      return {
        label: "Needs Structured Calibration",
        color: "text-amber-400 bg-amber-500/10 border-amber-500/30",
        message: "Significant vulnerability in live spoken communication or architectural trade-offs. We recommend 2–3 weeks of focused deliberate practice.",
      };
    }
    return {
      label: "Early Stage Preparation",
      color: "text-rose-400 bg-rose-500/10 border-rose-500/30",
      message: "Key fundamentals are still unverified. Work through targeted data structure patterns and project defense drills before entering live rounds.",
    };
  }, [currentScore]);

  // Group by category
  const categories = useMemo(() => {
    const cats: Record<string, ChecklistItem[]> = {};
    for (const item of CHECKLIST_ITEMS) {
      if (!cats[item.category]) cats[item.category] = [];
      cats[item.category].push(item);
    }
    return cats;
  }, []);

  return (
    <div className="space-y-10">
      {/* Control Bar & Scorecard */}
      <div className="p-8 sm:p-10 rounded-3xl bg-slate-900/80 border border-white/10 shadow-2xl backdrop-blur-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-white/10">
          <div className="space-y-1.5">
            <label className="text-xs font-mono uppercase tracking-widest text-slate-400 font-bold">
              Select Target Engineering Track
            </label>
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                "Full Stack / General SWE",
                "Backend & Distributed Systems",
                "Frontend & Client Engineering",
                "AI / ML & Agentic Systems",
              ].map((role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => setSelectedRole(role)}
                  className={`text-xs px-3.5 py-1.5 rounded-xl border transition-all ${
                    selectedRole === role
                      ? "bg-indigo-600 text-white border-indigo-500 font-semibold"
                      : "bg-white/[0.02] text-slate-400 border-white/5 hover:text-white"
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={selectAll}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-medium underline underline-offset-4"
            >
              Check All
            </button>
            <span className="text-slate-600">•</span>
            <button
              type="button"
              onClick={resetAll}
              className="text-xs text-slate-400 hover:text-slate-300 font-medium flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Real-Time Meter */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div className="md:col-span-1 space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-slate-400 font-semibold">
              Readiness Score
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-5xl sm:text-6xl font-black font-mono text-white">
                {currentScore}%
              </span>
              <span className="text-sm text-slate-400">/ 100%</span>
            </div>
            <div className="w-full bg-slate-800 rounded-full h-3 overflow-hidden">
              <div
                className="bg-indigo-500 h-full transition-all duration-500 rounded-full"
                style={{ width: `${currentScore}%` }}
              />
            </div>
          </div>

          <div className="md:col-span-2 p-6 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
            <div className="flex items-center gap-2">
              <span className={`text-xs font-mono font-bold px-3 py-1 rounded-full border ${readinessTier.color}`}>
                {readinessTier.label}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {readinessTier.message}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Checkpoints by Category */}
      <div className="space-y-8">
        {Object.entries(categories).map(([catTitle, items]) => {
          const checkedCount = items.filter((i) => checkedIds.has(i.id)).length;
          return (
            <div
              key={catTitle}
              className="p-6 sm:p-8 rounded-3xl bg-white/[0.02] border border-white/10 space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-400" />
                  <span>{catTitle}</span>
                </h2>
                <span className="text-xs font-mono text-slate-400">
                  {checkedCount}/{items.length} Completed
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {items.map((item) => {
                  const isChecked = checkedIds.has(item.id);
                  return (
                    <div
                      key={item.id}
                      onClick={() => toggleItem(item.id)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-4 ${
                        isChecked
                          ? "bg-indigo-950/20 border-indigo-500/30 text-white"
                          : "bg-slate-900/40 border-white/5 text-slate-300 hover:border-white/10"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-md mt-0.5 shrink-0 flex items-center justify-center border transition-colors ${
                          isChecked
                            ? "bg-indigo-600 border-indigo-500 text-white"
                            : "border-slate-600 bg-slate-800"
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>

                      <div className="space-y-1 flex-1">
                        <div className="text-xs sm:text-sm font-medium leading-relaxed">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-slate-400 leading-normal">
                          <span className="text-indigo-400 font-semibold">Pro tip:</span> {item.tip}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Action Recommendation Banner */}
      <div className="p-8 sm:p-10 rounded-3xl bg-gradient-to-r from-indigo-950/50 via-slate-900 to-indigo-950/50 border border-indigo-500/30 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-center sm:text-left">
          <h4 className="text-xl font-bold text-white">
            Put Your Readiness to a Realistic Spoken Test
          </h4>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
            Self-assessment is only step one. Test your actual verbal composure, code execution, and system defense against Veyrai&apos;s autonomous voice AI interviewer.
          </p>
        </div>

        <Link
          href="/signup"
          className="shrink-0 inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-600/30 transition-all"
        >
          <span>Start Free AI Mock Interview</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
