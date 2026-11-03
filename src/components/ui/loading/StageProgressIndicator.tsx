"use client";

import React from "react";
import { CheckCircle2, Loader2, Circle } from "lucide-react";

export interface StageItem {
  id: string;
  label: string;
  description?: string;
}

export interface StageProgressIndicatorProps {
  stages: StageItem[];
  activeStageIndex: number;
  className?: string;
  title?: string;
}

export function StageProgressIndicator({
  stages,
  activeStageIndex,
  className = "",
  title,
}: StageProgressIndicatorProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl bg-[#090b14]/90 border border-white/10 p-5 space-y-4 shadow-xl ${className}`}
    >
      {title && (
        <div className="flex items-center justify-between pb-2 border-b border-white/5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">{title}</h4>
          <span className="text-[11px] font-mono text-indigo-400">
            Stage {Math.min(activeStageIndex + 1, stages.length)} of {stages.length}
          </span>
        </div>
      )}

      <div className="space-y-3">
        {stages.map((stage, idx) => {
          const isCompleted = idx < activeStageIndex;
          const isActive = idx === activeStageIndex;
          const isPending = idx > activeStageIndex;

          return (
            <div
              key={stage.id}
              className={`flex items-start gap-3 transition-opacity duration-200 ${
                isPending ? "opacity-40" : "opacity-100"
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isCompleted ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                ) : isActive ? (
                  <Loader2 className="w-4 h-4 text-indigo-400 animate-spin" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-600" />
                )}
              </div>

              <div className="space-y-0.5 flex-1 min-w-0">
                <p
                  className={`text-xs font-semibold ${
                    isActive ? "text-white" : isCompleted ? "text-slate-300" : "text-slate-500"
                  }`}
                >
                  {stage.label}
                </p>
                {stage.description && isActive && (
                  <p className="text-[11px] text-indigo-300/80 animate-in fade-in duration-150">
                    {stage.description}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
