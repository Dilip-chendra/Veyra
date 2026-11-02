"use client";

import React, { useEffect, useRef, useState } from "react";
import { Users, Bot, Star } from "lucide-react";

export function SocialProofSection() {
  const [isVisible, setIsVisible] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Platform Trust & Social Proof Metrics"
      className="relative z-20 w-full max-w-5xl mx-auto px-4 sm:px-6 -mt-6 sm:-mt-4 mb-10 sm:mb-14"
    >
      {/* Subtle Ambient Radial Backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-12 -inset-y-3 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-amber-500/10 blur-2xl opacity-60 rounded-3xl"
      />

      {/* Main Glassmorphic Metric Bar */}
      <div
        className={`relative rounded-2xl sm:rounded-3xl border border-white/10 bg-[#0b0d17]/80 backdrop-blur-xl p-5 sm:p-6 lg:p-7 shadow-2xl shadow-black/60 transition-all duration-700 ease-out ${
          isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
        }`}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-0 items-center">
          
          {/* Metric 1: Registered Members */}
          <div className="flex items-center justify-center md:justify-start gap-4 px-3 sm:px-6">
            <div className="p-2.5 sm:p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 shrink-0">
              <Users className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white font-mono">
                  1,000+
                </span>
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="Active Community" />
              </div>
              <p className="text-xs sm:text-[13px] font-medium text-slate-400 mt-0.5">
                Registered Members
              </p>
            </div>
          </div>

          {/* Vertical Divider (Desktop) / Horizontal Divider (Mobile) */}
          <div className="hidden md:block w-px h-12 bg-gradient-to-b from-transparent via-white/15 to-transparent mx-auto" />

          {/* Metric 2: Completed Interviews */}
          <div className="flex items-center justify-center gap-4 px-3 sm:px-6 pt-4 md:pt-0 border-t md:border-t-0 border-white/5">
            <div className="p-2.5 sm:p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 shrink-0">
              <Bot className="w-5 h-5 sm:w-6 sm:h-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white font-mono">
                  800+
                </span>
              </div>
              <p className="text-xs sm:text-[13px] font-medium text-slate-400 mt-0.5">
                AI Interviews Completed
              </p>
            </div>
          </div>

          {/* Vertical Divider (Desktop) / Horizontal Divider (Mobile) */}
          <div className="hidden md:block w-px h-12 bg-gradient-to-b from-transparent via-white/15 to-transparent mx-auto" />

          {/* Metric 3: User Rating with 4.5 Stars */}
          <div className="flex items-center justify-center md:justify-end gap-4 px-3 sm:px-6 pt-4 md:pt-0 border-t md:border-t-0 border-white/5">
            <div className="flex flex-col items-center md:items-start">
              {/* Star Rating Graphic: 4.5 Stars Filled */}
              <div
                className="flex items-center gap-1 mb-1.5"
                role="img"
                aria-label="4.5 out of 5 stars rating"
              >
                {/* 4 Full Golden Stars */}
                {[1, 2, 3, 4].map((starIndex) => (
                  <Star
                    key={starIndex}
                    className="w-4 h-4 sm:w-4.5 sm:h-4.5 fill-amber-400 text-amber-400"
                    aria-hidden="true"
                  />
                ))}

                {/* 5th Star: Half Golden, Half Muted */}
                <svg
                  className="w-4 h-4 sm:w-4.5 sm:h-4.5"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="socialProofHalfStar" x1="0" x2="100%" y1="0" y2="0">
                      <stop offset="50%" stopColor="#fbbf24" />
                      <stop offset="50%" stopColor="#334155" />
                    </linearGradient>
                  </defs>
                  <polygon
                    points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
                    fill="url(#socialProofHalfStar)"
                    stroke="#fbbf24"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="flex items-baseline gap-2">
                <span className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white font-mono">
                  4.5<span className="text-slate-400 text-base font-normal">/5</span>
                </span>
                <span className="text-xs sm:text-[13px] font-medium text-slate-400">
                  User Rating
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
