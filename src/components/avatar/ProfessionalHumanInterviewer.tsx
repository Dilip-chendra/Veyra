"use client";

import React from "react";
import { BehaviorState, Emotion, GazeTarget, GestureType } from "@/types";
import { ShieldCheck, Volume2, Activity, RefreshCw } from "lucide-react";

export interface ProfessionalHumanInterviewerProps {
  gender?: "female" | "male";
  interviewerName?: string;
  interviewerTitle?: string;
  state?: BehaviorState;
  emotion?: Emotion;
  gaze?: GazeTarget;
  gesture?: GestureType;
  audioAnalyser?: AnalyserNode | null;
  isAiSpeaking?: boolean;
  currentQuestionText?: string | null;
  className?: string;
  onPersonaToggle?: () => void;
  onReplayAudio?: () => void;
}

/**
 * ProfessionalHumanInterviewer — Veyra v1 Executive Interviewer Presentation.
 *
 * Renders ONLY the authentic, high-resolution photograph of the interviewer:
 * - Marcus Vance: /avatars/interviewer_male.jpg
 * - Elena Rostova: /avatars/interviewer_female.jpg
 *
 * ABSOLUTE VISUAL RULES:
 * - Static high-definition photograph only
 * - ZERO facial animation, eye animation, lip animation, or SVG overlays
 * - ZERO Three.js meshes or emojis
 * - Presence and realism conveyed through Cartesia Sonic-3.6 realtime voice and adaptive intelligence
 */
export const ProfessionalHumanInterviewer: React.FC<ProfessionalHumanInterviewerProps> = ({
  gender = "female",
  interviewerName,
  interviewerTitle,
  state = "LISTENING",
  isAiSpeaking = false,
  currentQuestionText = null,
  className = "",
  onPersonaToggle,
  onReplayAudio,
}) => {
  const isMale = gender === "male";
  const photoSrc = isMale
    ? "/avatars/interviewer_male.jpg"
    : "/avatars/interviewer_female.jpg";

  const displayName =
    interviewerName || (isMale ? "Marcus Vance" : "Elena Rostova");
  const displayTitle =
    interviewerTitle ||
    (isMale
      ? "Senior Engineering Director"
      : "VP of Engineering & Principal Technical Architect");

  const badgeMap: Record<BehaviorState, { label: string; color: string }> = {
    INTRODUCING: { label: "Speaking • Welcome", color: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" },
    LISTENING: { label: "Listening Intently", color: "bg-sky-500/20 text-sky-300 border-sky-500/30" },
    THINKING: { label: "Analyzing Response", color: "bg-purple-500/20 text-purple-300 border-purple-500/30" },
    QUESTIONING: { label: "Asking Question", color: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30" },
    CLARIFYING: { label: "Clarifying Objective", color: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30" },
    CHALLENGING: { label: "Probing Technical Depth", color: "bg-amber-500/20 text-amber-300 border-amber-500/30" },
    ENCOURAGING: { label: "Affirming Competency", color: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" },
    INTERRUPTING: { label: "Refocusing Discussion", color: "bg-rose-500/20 text-rose-300 border-rose-500/30" },
    WAITING: { label: "Waiting for Input", color: "bg-slate-500/20 text-slate-300 border-slate-500/30" },
    TRANSITIONING: { label: "Transitioning Stage", color: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30" },
    CODING: { label: "Reviewing Code Structure", color: "bg-blue-500/20 text-blue-300 border-blue-500/30" },
    REVIEWING: { label: "Inspecting Implementation", color: "bg-teal-500/20 text-teal-300 border-teal-500/30" },
    CLOSING: { label: "Debrief & Wrap-up", color: "bg-slate-500/20 text-slate-300 border-slate-500/30" },
  };

  const badge = badgeMap[state] || badgeMap.LISTENING;

  return (
    <div
      className={`relative w-full h-full min-h-[440px] rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl flex items-center justify-center ${className}`}
    >
      {/* 1. Ambient blurred background fill to match wide video conference viewport */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photoSrc}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-30 scale-110 pointer-events-none select-none"
      />

      {/* 2. Authentic Full-Composition Photograph — Complete Head, Shoulders & Upper Body visible */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="relative z-10 w-full h-full flex items-center justify-center p-2">
        <img
          src={photoSrc}
          alt={displayName}
          className="max-w-full max-h-full aspect-square object-contain rounded-2xl shadow-2xl select-none pointer-events-none transition-all duration-500"
        />
      </div>

      {/* 3. Professional Executive Lighting Vignette (Dark borders, clear face) */}
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/40 z-15" />

      {/* 3. Top-Left Executive Persona HUD Badge */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-3 backdrop-blur-md bg-slate-950/85 border border-slate-800/80 px-4 py-2.5 rounded-2xl shadow-xl">
        <div className="relative">
          <div className="w-10 h-10 rounded-full overflow-hidden border border-slate-700 bg-slate-900 shadow-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoSrc}
              alt={displayName}
              className="w-full h-full object-cover object-top"
            />
          </div>
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-slate-950 ${
              isAiSpeaking ? "bg-emerald-400 animate-pulse" : "bg-sky-400"
            }`}
          />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-white tracking-tight">
              {displayName}
            </span>
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <p className="text-[10px] text-slate-400 font-medium">{displayTitle}</p>
        </div>
      </div>

      {/* 4. Top-Right Status Badge & Optional Persona Switcher */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
        <div
          className={`px-3 py-1.5 rounded-xl border text-[11px] font-semibold backdrop-blur-md flex items-center gap-2 shadow-lg ${badge.color}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isAiSpeaking ? "bg-emerald-400 animate-ping" : "bg-current"
            }`}
          />
          <span>{badge.label}</span>
        </div>

        {onPersonaToggle && (
          <button
            onClick={onPersonaToggle}
            type="button"
            className="px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-slate-200 backdrop-blur-md transition-all hover:scale-105 shadow-md flex items-center gap-1.5"
            title="Switch between Male & Female Executive Personas"
          >
            <RefreshCw className="w-3 h-3 text-indigo-400" />
            <span>{isMale ? "Switch to Elena" : "Switch to Marcus"}</span>
          </button>
        )}
      </div>

      {/* Active Live Question / Spoken Subtitle Banner */}
      {currentQuestionText && (
        <div className="absolute bottom-6 left-4 right-4 z-20 flex justify-center pointer-events-none">
          <div className="max-w-2xl px-5 py-2.5 rounded-2xl bg-slate-950/90 backdrop-blur-md border border-slate-700/80 shadow-2xl text-center animate-in fade-in slide-in-from-bottom-2">
            <p className="text-xs text-slate-100 font-medium leading-relaxed">
              &ldquo;{currentQuestionText}&rdquo;
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
