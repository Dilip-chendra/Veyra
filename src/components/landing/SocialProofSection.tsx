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
  const [metrics, setMetrics] = useState<{ users: number; interviewsCompleted: number } | null>(null);
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    fetch("/api/system/public-metrics")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.users === "number") {
          setMetrics({
            users: data.users,
            interviewsCompleted: data.interviewsCompleted || 0,
          });
        }
      })
      .catch(() => {});
  }, []);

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

  const displayUsers = metrics?.users ? `${metrics.users.toLocaleString()}+` : "Active";
  const displayInterviews = metrics?.interviewsCompleted ? `${metrics.interviewsCompleted.toLocaleString()}+` : "Live";

  return (
    <section
      ref={sectionRef}
      aria-label="Platform Trust & Social Proof Metrics"
      className="relative z-20 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-3 pb-8 sm:pb-10 bg-transparent"
    >
      {/* Trendy Modern Social Proof Strip: Avatars + Uniform Cohesive Baseline */}
      <div
        className={`flex flex-wrap md:flex-nowrap items-center justify-center gap-y-3.5 gap-x-5 sm:gap-x-7 md:gap-x-8 lg:gap-x-10 text-xs sm:text-[13px] md:text-sm font-mono tracking-tight transition-all duration-700 ease-out ${
          isVisible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
        }`}
      >
        {/* Metric 1: Avatar Stack + Real Registered Members */}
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
              {displayUsers}
            </span>{" "}
            registered members
          </span>
        </div>

        {/* Delicate Hairline Divider (Desktop) */}
        <div
          className="hidden md:block w-px h-4.5 bg-gradient-to-b from-transparent via-white/25 to-transparent shrink-0"
          aria-hidden="true"
        />

        {/* Metric 2: Real AI Interviews Completed */}
        <div className="flex items-center gap-1.5 shrink-0 text-slate-400">
          <span>
            <span className="font-bold text-white tracking-normal">
              {displayInterviews}
            </span>{" "}
            AI interviews completed
          </span>
        </div>
      </div>
    </section>
  );
}
