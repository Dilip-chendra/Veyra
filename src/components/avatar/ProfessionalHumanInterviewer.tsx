"use client";

import React, { useState } from "react";
import { BehaviorState, Emotion, GazeTarget, GestureType } from "@/types";
import { ShieldCheck, Volume2, Activity, RefreshCw, Eye, EyeOff, ChevronDown, ChevronUp, Mic, X } from "lucide-react";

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
  subtitleRole?: "interviewer" | "candidate";
  hideOverlaySubtitle?: boolean;
  className?: string;
  onPersonaToggle?: () => void;
  onReplayAudio?: () => void;
}

/**
 * ProfessionalHumanInterviewer — Veyrai v1 Executive Interviewer Presentation.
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
  subtitleRole = "interviewer",
  hideOverlaySubtitle = false,
  className = "",
  onPersonaToggle,
  onReplayAudio,
}) => {
  const isMale = gender === "male";
  const photoSrc = isMale
    ? "/avatars/interviewer_male.jpg"
    : "/avatars/interviewer_female.jpg";

  const displayName = isMale ? "Marcus Vance" : "Elena Rostova";
  const displayTitle = isMale
    ? "Senior Engineering Director"
    : "VP of Engineering & Principal Technical Architect";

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
  const [isSubtitleVisible, setIsSubtitleVisible] = useState(true);
  const [isPersonaExpanded, setIsPersonaExpanded] = useState(false);

  return (
    <div
      className={`relative w-full h-full min-h-0 rounded-3xl overflow-hidden bg-slate-950 border border-slate-800 shadow-2xl flex items-center justify-center ${className}`}
    >
      {/* 1. Ambient blurred background fill to match wide video conference viewport */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photoSrc}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover blur-2xl opacity-30 scale-110 pointer-events-none select-none z-0"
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
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/40 z-20" />

      {/* 4. Unified Responsive Top HUD Bar (Single flex container prevents elements from ever colliding or overlapping) */}
      <div className="absolute top-2.5 sm:top-4 left-2.5 sm:left-4 right-2.5 sm:right-4 z-30 flex items-start justify-between gap-2 pointer-events-none">
        {/* Persona Identity: Circular Avatar Button on Mobile, Compact Pill on Desktop (Toggles Full Card on Click) */}
        <div className="relative pointer-events-auto">
          {isPersonaExpanded && (
            <div
              className="fixed inset-0 z-30 cursor-default"
              onClick={() => setIsPersonaExpanded(false)}
            />
          )}

          <button
            type="button"
            onClick={() => setIsPersonaExpanded(!isPersonaExpanded)}
            className="group relative flex items-center gap-2 sm:px-2.5 sm:py-1.5 sm:rounded-full sm:bg-slate-950/85 sm:backdrop-blur-md sm:border sm:border-slate-800/90 hover:border-indigo-500/60 transition-all active:scale-95 cursor-pointer focus:outline-none"
            title={`Interviewer: ${displayName} (${displayTitle}) — Click to view details or switch persona`}
          >
            <div className="relative shrink-0">
              <div className="w-9 h-9 sm:w-8 sm:h-8 rounded-full overflow-hidden border-2 border-slate-700/80 group-hover:border-indigo-500 bg-slate-950 shadow-xl transition-colors">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoSrc}
                  alt={displayName}
                  className="w-full h-full object-cover object-top select-none pointer-events-none"
                />
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-slate-950 ${
                  isAiSpeaking ? "bg-emerald-400 animate-pulse" : "bg-sky-400"
                }`}
              />
            </div>

            {/* Desktop / Tablet name badge: hidden on mobile screens so ONLY the circle photo shows */}
            <div className="hidden sm:flex items-center gap-1.5 pr-1 min-w-0">
              <span className="text-xs font-bold text-white tracking-tight truncate max-w-[140px]">
                {displayName}
              </span>
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            </div>
          </button>

          {/* Expanded Persona Card (Appears on click for Elena and Marcus) */}
          {isPersonaExpanded && (
            <div className="absolute top-12 left-0 z-40 w-72 max-w-[85vw] p-3.5 rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-slate-800 shadow-2xl space-y-3 animate-in fade-in zoom-in-95">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoSrc}
                      alt={displayName}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white tracking-tight truncate">
                        {displayName}
                      </span>
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    </div>
                    <p className="text-[10px] text-slate-400 font-medium truncate">
                      {displayTitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPersonaExpanded(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                  title="Close interviewer details"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Persona Switcher Action for both Elena and Marcus */}
              {onPersonaToggle && (
                <div className="pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => {
                      onPersonaToggle();
                      setIsPersonaExpanded(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-900 hover:bg-indigo-950/60 border border-slate-800 hover:border-indigo-600/50 text-slate-200 hover:text-white text-xs font-semibold transition-all cursor-pointer group/btn"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-6 h-6 rounded-full overflow-hidden border border-slate-700 bg-slate-950 shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={isMale ? "/avatars/interviewer_female.jpg" : "/avatars/interviewer_male.jpg"}
                          alt=""
                          className="w-full h-full object-cover object-top"
                        />
                      </div>
                      <span className="truncate">
                        Switch to {isMale ? "Elena Rostova" : "Marcus Vance"}
                      </span>
                    </div>
                    <RefreshCw className="w-3 h-3 text-indigo-400 group-hover/btn:rotate-180 transition-transform duration-300 shrink-0" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Status Badge */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          <div
            className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-xl border text-[10px] sm:text-[11px] font-semibold backdrop-blur-md flex items-center gap-1.5 shadow-lg ${badge.color}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                isAiSpeaking ? "bg-emerald-400 animate-ping" : "bg-current"
              }`}
            />
            <span className="whitespace-nowrap">{badge.label}</span>
          </div>
        </div>
      </div>

      {/* 5. Active Live Subtitle Banner (Rendered inside video frame only when not docked in dedicated external panel) */}
      {!hideOverlaySubtitle && currentQuestionText && (
        <div className="absolute bottom-3 sm:bottom-5 left-2.5 sm:left-4 right-2.5 sm:right-4 z-40 flex justify-center pointer-events-none">
          {isSubtitleVisible ? (
            <div
              className={`max-w-2xl w-full max-h-[38vh] sm:max-h-[32vh] overflow-y-auto px-4 sm:px-6 py-2.5 sm:py-3.5 rounded-2xl bg-slate-950/95 backdrop-blur-xl border shadow-2xl text-center pointer-events-auto animate-in fade-in slide-in-from-bottom-2 relative group ${
                subtitleRole === "candidate"
                  ? "border-emerald-500/50"
                  : "border-indigo-500/40"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div
                  className={`flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider font-bold mx-auto ${
                    subtitleRole === "candidate" ? "text-emerald-400" : "text-indigo-400"
                  }`}
                >
                  {subtitleRole === "candidate" ? (
                    <>
                      <Mic className="w-3 h-3 text-emerald-400 shrink-0 animate-pulse" />
                      <span>Candidate Response</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3 h-3 text-indigo-400 shrink-0" />
                      <span>Interviewer Question</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setIsSubtitleVisible(false)}
                  className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
                  title="Hide subtitle card"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-slate-100 font-medium leading-relaxed">
                &ldquo;{currentQuestionText}&rdquo;
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsSubtitleVisible(true)}
              className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-950/90 border border-slate-700/80 hover:border-indigo-500/60 text-slate-300 hover:text-white text-[11px] font-medium shadow-xl backdrop-blur-md transition-all cursor-pointer"
              title={subtitleRole === "candidate" ? "Show candidate answer text" : "Show interviewer question text"}
            >
              {subtitleRole === "candidate" ? (
                <>
                  <Mic className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Show Candidate Answer</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Show Question Text</span>
                </>
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
