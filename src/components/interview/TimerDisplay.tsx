"use client";

import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";

interface TimerDisplayProps {
  initialMinutes: number;
  isActive?: boolean;
  startedAt?: number | null;
  onTimeExpired?: () => void;
  className?: string;
  isPaused?: boolean;
  pausedDurationMs?: number;
}

export const TimerDisplay: React.FC<TimerDisplayProps> = ({
  initialMinutes,
  isActive = false,
  startedAt = null,
  onTimeExpired,
  className = "",
  isPaused = false,
  pausedDurationMs = 0,
}) => {
  const totalSeconds = initialMinutes * 60;

  const calculateRemaining = (): number => {
    if (!isActive || !startedAt) {
      return totalSeconds;
    }
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAt - pausedDurationMs) / 1000));
    return Math.max(0, totalSeconds - elapsedSeconds);
  };

  const [secondsRemaining, setSecondsRemaining] = useState<number>(calculateRemaining);

  useEffect(() => {
    // When the interview has not started yet, do not start countdown
    if (!isActive) {
      setSecondsRemaining(totalSeconds);
      return;
    }

    if (isPaused) {
      // Freeze display when paused
      return;
    }

    // Immediately synchronize with authoritative start timestamp
    setSecondsRemaining(calculateRemaining());

    const timer = setInterval(() => {
      const remaining = calculateRemaining();
      setSecondsRemaining(remaining);

      if (remaining <= 0) {
        clearInterval(timer);
        if (onTimeExpired) onTimeExpired();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isActive, isPaused, pausedDurationMs, startedAt, initialMinutes, onTimeExpired]);

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const isLow = isActive && secondsRemaining < 300; // less than 5 minutes

  return (
    <div
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-xs font-semibold border ${
        isLow
          ? "bg-rose-950/60 border-rose-800 text-rose-300 animate-pulse"
          : "bg-slate-900 border-slate-800 text-slate-200"
      } ${className}`}
      title={isActive ? "Interview Time Remaining" : "Configured Interview Duration (Starts upon clicking Begin)"}
    >
      <Clock className={`w-3.5 h-3.5 ${isLow ? "text-rose-400" : "text-indigo-400"}`} />
      <span>
        {String(minutes).padStart(2, "0")}:{String(seconds).padStart(2, "0")}
      </span>
      {!isActive && (
        <span className="text-[9px] text-slate-400 uppercase tracking-wider font-sans font-medium hidden sm:inline ml-0.5">
          (Ready)
        </span>
      )}
    </div>
  );
};
