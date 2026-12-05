"use client";

import React, { useState } from "react";
import { CodeEditorPane } from "@/components/coding/CodeEditorPane";
import { Sparkles, Code, Info, X, BookOpen, Layers } from "lucide-react";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";

export default function CodingArenaPage() {
  const [interviewerComment, setInterviewerComment] = useState<string | null>(
    "Welcome to the Live Coding Arena. Select a problem and language, implement your solution, and click 'Submit for Review' to receive complexity feedback."
  );
  const [showInstructionsModal, setShowInstructionsModal] = useState<boolean>(false);

  return (
    <div className="flex-1 max-w-7xl mx-auto w-full px-2 sm:px-6 lg:px-8 pt-16 sm:pt-20 md:pt-24 pb-3 sm:pb-8 flex flex-col h-[calc(100dvh-4rem)] sm:h-auto sm:min-h-screen">
      {/* Top Header - Compact on mobile, expansive on desktop */}
      <div className="flex items-center justify-between gap-2 pb-2 sm:pb-4 shrink-0">
        <div className="space-y-0.5">
          <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-950 border border-emerald-800/80 text-[11px] font-mono text-emerald-300">
            <Code className="w-3 h-3 text-emerald-400" />
            <span>Isolated Multi-Language Sandbox</span>
          </div>
          <h1 className="text-base sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <span>Live Coding Arena</span>
            <span className="sm:hidden text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800">
              Sandbox Active
            </span>
          </h1>
          <p className="text-xs text-slate-400 hidden sm:block">
            Write, compile, and execute code in isolated runtimes with automated test verification and complexity analysis.
          </p>
        </div>

        {/* Mobile Instructions Drawer Button */}
        <button
          type="button"
          onClick={() => setShowInstructionsModal(true)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-950/70 border border-indigo-700/60 text-indigo-300 hover:text-white text-xs font-semibold sm:hidden transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
          <span>Challenge Info</span>
        </button>
      </div>

      {/* Desktop Interviewer Feedback Callout */}
      {interviewerComment && (
        <div className="hidden sm:block p-3.5 rounded-2xl bg-indigo-950/30 border border-indigo-800/40 text-xs text-indigo-200 mb-3 shrink-0">
          <div className="flex items-start gap-3">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <span className="font-bold text-indigo-300">Interviewer Review: </span>
              <span className="text-slate-300">{interviewerComment}</span>
            </div>
          </div>
        </div>
      )}

      {/* AI Coding Stack Strip */}
      <AIModelToolbar
        context="coding"
        title="Coding Evaluation & Voice Stack"
        showCaption={false}
        className="mb-3 hidden sm:flex shrink-0"
      />

      {/* Mobile Challenge Instructions Modal */}
      {showInstructionsModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
          <div className="w-full sm:max-w-md bg-slate-900 border border-slate-700 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-white">Coding Challenge Info</h3>
              </div>
              <button
                onClick={() => setShowInstructionsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed text-slate-300">
              <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-800/50">
                <div className="font-bold text-indigo-300 mb-1 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Interviewer Feedback</span>
                </div>
                <p className="text-slate-300 text-[11px]">{interviewerComment}</p>
              </div>

              <div>
                <h4 className="font-semibold text-slate-200 mb-1">Problem Objective</h4>
                <p className="text-[11px] text-slate-400">
                  Given an array of integers <code className="text-indigo-300 font-mono">nums</code> and an integer <code className="text-indigo-300 font-mono">target</code>, return indices of the two numbers such that they add up to target.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Target Time:</span>
                  <span className="font-mono text-emerald-400 font-bold">O(N)</span>
                </div>
                <div className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                  <span className="text-slate-500 block">Target Space:</span>
                  <span className="font-mono text-indigo-400 font-bold">O(N)</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowInstructionsModal(false)}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
            >
              Back to Code
            </button>
          </div>
        </div>
      )}

      {/* Editor & Execution Panel: Fills 100% of remaining screen on mobile */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <CodeEditorPane
          onRequestCodeReview={(code, lang) => {
            fetch("/api/code/execute", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ language: lang, code }),
            })
              .then((r) => r.json())
              .then((res) => {
                if (res?.complexityAnalysis) {
                  const ca = res.complexityAnalysis;
                  setInterviewerComment(
                    `Estimated Time: ${ca.estimatedTimeComplexity} • Space: ${ca.estimatedSpaceComplexity}. Probe: ${ca.potentialProbes[0]}`
                  );
                }
              })
              .catch(() => {});
          }}
        />
      </div>
    </div>
  );
}
