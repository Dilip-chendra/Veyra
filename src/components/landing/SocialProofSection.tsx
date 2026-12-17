"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { PUBLIC_TRACTION_MILESTONES } from "@/lib/config/publicTractionMilestones";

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
      {/* Trendy Modern Social Proof Strip: Avatars + Uniform Cohesive Baseline */}
      <div
        className={`flex flex-wrap lg:flex-nowrap items-center justify-center gap-y-3.5 gap-x-5 sm:gap-x-7 lg:gap-x-8 text-xs sm:text-[13px] md:text-sm font-mono tracking-tight transition-all duration-700 ease-out ${
          isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
        }`}
      >
        {/* Metric 1: Verified Cumulative Registrations Floor */}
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
                  loading="eager"
                  className="w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 rounded-full object-cover ring-2 ring-[#06070d] shadow-sm"
                  priority={idx < 3}
                />
              </div>
            ))}
          </div>

          <span className="text-slate-400">
            Trusted by{" "}
            <span className="font-bold text-white tracking-normal">
              {PUBLIC_TRACTION_MILESTONES.verified.registrations.display}
            </span>{" "}
            {PUBLIC_TRACTION_MILESTONES.verified.registrations.label}
          </span>
        </div>

        {/* Delicate Hairline Divider (Desktop) */}
        <div
          className="hidden md:block w-px h-4.5 bg-gradient-to-b from-transparent via-white/25 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Metric 2: Verified Cumulative AI Interviews Floor */}
        <div className="flex items-center gap-1.5 shrink-0 text-slate-400">
          <span>
            <span className="font-bold text-white tracking-normal">
              {PUBLIC_TRACTION_MILESTONES.verified.interviews.display}
            </span>{" "}
            {PUBLIC_TRACTION_MILESTONES.verified.interviews.label}
          </span>
        </div>

        {/* Hairline Divider */}
        <div
          className="hidden lg:block w-px h-4.5 bg-gradient-to-b from-transparent via-white/25 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Growth Target Milestone (Clearly Labeled Target — Separate from Achieved Totals) */}
        <div className="flex items-center gap-2 shrink-0 text-slate-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
          <span>{PUBLIC_TRACTION_MILESTONES.targets.description}</span>
        </div>
      </div>
    </section>
  );
}
