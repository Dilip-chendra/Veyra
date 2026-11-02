"use client";

import React, { useEffect, useRef, useState } from "react";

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
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="Platform Trust & Social Proof Metrics"
      className="relative z-20 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-2 pb-6 sm:pb-8 bg-transparent"
    >
      {/* Seamless Single-Row Trust Strip — Floating directly on landing page background */}
      <div
        className={`flex flex-wrap md:flex-nowrap items-center justify-center gap-6 sm:gap-10 md:gap-12 lg:gap-16 py-2 transition-all duration-700 ease-out ${
          isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
        }`}
      >
        {/* Metric 1: Registered Members */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white font-mono">
            1,000+
          </span>
          <span className="text-xs sm:text-sm font-medium text-slate-300">
            Registered Members
          </span>
        </div>

        {/* Delicate Hairline Divider */}
        <div
          className="hidden md:block w-px h-6 bg-gradient-to-b from-transparent via-white/20 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Metric 2: AI Interviews Completed */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white font-mono">
            800+
          </span>
          <span className="text-xs sm:text-sm font-medium text-slate-300">
            AI Interviews Completed
          </span>
        </div>

        {/* Delicate Hairline Divider */}
        <div
          className="hidden md:block w-px h-6 bg-gradient-to-b from-transparent via-white/20 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Metric 3: Rating with 4.5 Stars */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* 4.5 Golden Stars (4 full + 1 half) */}
          <div
            className="flex items-center gap-1 text-amber-400"
            role="img"
            aria-label="4.5 out of 5 stars"
          >
            {[1, 2, 3, 4].map((i) => (
              <svg
                key={i}
                className="w-4 h-4 sm:w-4.5 sm:h-4.5 fill-amber-400 text-amber-400"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
            ))}
            {/* 5th Star: Half Golden Amber, Half Muted Slate */}
            <svg
              className="w-4 h-4 sm:w-4.5 sm:h-4.5"
              viewBox="0 0 20 20"
            >
              <defs>
                <linearGradient id="singleRowHalfStar" x1="0" x2="100%" y1="0" y2="0">
                  <stop offset="50%" stopColor="#fbbf24" />
                  <stop offset="50%" stopColor="#334155" />
                </linearGradient>
              </defs>
              <path
                fill="url(#singleRowHalfStar)"
                stroke="#fbbf24"
                strokeWidth="0.5"
                d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
              />
            </svg>
          </div>

          <span className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white font-mono">
            4.5<span className="text-slate-400 text-sm font-normal">/5</span>
          </span>
          <span className="text-xs sm:text-sm font-medium text-slate-300">
            User Rating
          </span>
        </div>
      </div>
    </section>
  );
}
