"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";

interface MemberAvatar {
  src: string;
  alt: string;
}

const MEMBER_AVATARS: MemberAvatar[] = [
  { src: "/avatars/users/user-1.jpg", alt: "Veyrai Member - Machine Learning Engineer" },
  { src: "/avatars/users/user-2.jpg", alt: "Veyrai Member - Senior Backend Engineer" },
  { src: "/avatars/users/user-3.jpg", alt: "Veyrai Member - Full Stack Developer" },
  { src: "/avatars/users/user-4.jpg", alt: "Veyrai Member - Distributed Systems Architect" },
  { src: "/avatars/users/user-5.jpg", alt: "Veyrai Member - Engineering Lead" },
  { src: "/avatars/users/user-6.jpg", alt: "Veyrai Member - Cloud Infrastructure Engineer" },
];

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
      className="relative z-20 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-8 sm:pb-10 bg-transparent"
    >
      {/* Trendy Modern Social Proof Strip (Image 3 Style: Avatars + Uniform Cohesive Baseline) */}
      <div
        className={`flex flex-wrap md:flex-nowrap items-center justify-center gap-y-3.5 gap-x-5 sm:gap-x-7 md:gap-x-8 lg:gap-x-10 text-xs sm:text-[13px] md:text-sm font-mono tracking-tight transition-all duration-700 ease-out ${
          isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
        }`}
      >
        {/* Metric 1: Avatar Stack + Trusted by 1,000+ registered members */}
        <div className="flex items-center gap-3 shrink-0">
          {/* Overlapping User Avatars Cluster */}
          <div className="flex -space-x-2.5 sm:-space-x-3 overflow-hidden shrink-0 py-0.5">
            {MEMBER_AVATARS.map((avatar, idx) => (
              <div
                key={idx}
                className="relative transition-transform duration-200 hover:scale-120 hover:z-20 cursor-pointer"
                title={avatar.alt}
              >
                <Image
                  src={avatar.src}
                  alt={avatar.alt}
                  width={36}
                  height={36}
                  className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 rounded-full object-cover ring-2 ring-[#06070d] shadow-sm"
                  priority={idx < 3}
                />
              </div>
            ))}
          </div>

          <span className="text-slate-400">
            Trusted by{" "}
            <span className="font-bold text-white tracking-normal">
              1,000+
            </span>{" "}
            registered members
          </span>
        </div>

        {/* Delicate Hairline Divider (Desktop) */}
        <div
          className="hidden md:block w-px h-4.5 bg-gradient-to-b from-transparent via-white/25 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Metric 2: AI Interviews Completed */}
        <div className="flex items-center gap-1.5 shrink-0 text-slate-400">
          <span>
            <span className="font-bold text-white tracking-normal">
              800+
            </span>{" "}
            AI interviews completed
          </span>
        </div>

        {/* Delicate Hairline Divider (Desktop) */}
        <div
          className="hidden md:block w-px h-4.5 bg-gradient-to-b from-transparent via-white/25 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Metric 3: User Rating with 4.5 Stars (Uniform font size, no big/small mismatch) */}
        <div className="flex items-center gap-2 shrink-0 text-slate-400">
          {/* 4.5 Golden Stars (4 full + 1 half) */}
          <div
            className="flex items-center gap-0.5 text-amber-400 shrink-0"
            role="img"
            aria-label="4.5 out of 5 stars"
          >
            {[1, 2, 3, 4].map((i) => (
              <svg
                key={i}
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-amber-400 text-amber-400"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
              </svg>
            ))}
            {/* 5th Star: Half Golden Amber, Half Muted Slate */}
            <svg
              className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0"
              viewBox="0 0 20 20"
            >
              <defs>
                <linearGradient id="trendingHalfStar" x1="0" x2="100%" y1="0" y2="0">
                  <stop offset="50%" stopColor="#fbbf24" />
                  <stop offset="50%" stopColor="#334155" />
                </linearGradient>
              </defs>
              <path
                fill="url(#trendingHalfStar)"
                stroke="#fbbf24"
                strokeWidth="0.5"
                d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"
              />
            </svg>
          </div>

          <span>
            <span className="font-bold text-white tracking-normal">
              4.5/5
            </span>{" "}
            user rating
          </span>
        </div>
      </div>
    </section>
  );
}
