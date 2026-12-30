"use client";

import React from "react";
import Image from "next/image";

interface CompanyLogo {
  name: string;
  src: string;
  width: number;
  height: number;
  customClass?: string;
}

const COMPANY_LOGOS: CompanyLogo[] = [
  { name: "Google", src: "/logos/GOOG_BIG.svg", width: 1559, height: 514, customClass: "h-7 sm:h-8 lg:h-9" },
  { name: "Microsoft", src: "/logos/MSFT_BIG.svg", width: 1538, height: 328, customClass: "h-7 sm:h-8 lg:h-9" },
  { name: "Amazon", src: "/logos/AMZN_BIG.svg", width: 1600, height: 482, customClass: "h-7 sm:h-8 lg:h-9" },
  { name: "Meta", src: "/logos/META_BIG.svg", width: 1549, height: 312, customClass: "h-6 sm:h-7 lg:h-8" },
  { name: "Apple", src: "/logos/AAPL.svg", width: 1263, height: 1500, customClass: "h-8 sm:h-9 lg:h-10" },
  { name: "Netflix", src: "/logos/NFLX_BIG.svg", width: 1524, height: 412, customClass: "h-7 sm:h-8 lg:h-9" },
  { name: "NVIDIA", src: "/logos/NVDA_BIG.svg", width: 1947, height: 370, customClass: "h-6 sm:h-7 lg:h-8" },
  { name: "Uber", src: "/logos/UBER.svg", width: 1627, height: 565, customClass: "h-7 sm:h-8 lg:h-9" },
  { name: "Adobe", src: "/logos/ADBE_BIG.svg", width: 1542, height: 374, customClass: "h-6 sm:h-7 lg:h-8" },
  { name: "Atlassian", src: "/logos/TEAM_BIG.svg", width: 1531, height: 191, customClass: "h-5 sm:h-6 lg:h-7" },
];

export function CompanyLogoSlider() {
  return (
    <section
      aria-label="Target Interview Companies"
      className="relative z-20 w-full py-14 sm:py-20 overflow-hidden bg-transparent"
    >
      {/* Top 1 MNC Editorial Heading Section */}
      <div className="max-w-4xl mx-auto px-4 text-center mb-10 sm:mb-14 space-y-3.5">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-300 border border-indigo-500/30 bg-indigo-500/10 shadow-[0_0_24px_rgba(99,102,241,0.25)]">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
          <span>Prepare For Your Next Opportunity</span>
        </div>

        <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight uppercase leading-tight">
          GET READY FOR INTERVIEWS AT{" "}
          <span className="font-serif italic font-normal tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
            LEADING TECH
          </span>{" "}
          COMPANIES.
        </h2>

        <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto font-normal leading-relaxed">
          Calibrate against real architectural challenges, failure domain inquiries, and live coding loops designed around tier-1 technology standards.
        </p>
      </div>

      {/* Infinite Scrolling Marquee Track Container with Full Vivid Colors */}
      <div data-nosnippet className="relative w-full group overflow-hidden">
        {/* Left & Right Edge Gradient Fade Masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-24 sm:w-44 lg:w-56 bg-gradient-to-r from-[#06070d] to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-24 sm:w-44 lg:w-56 bg-gradient-to-l from-[#06070d] to-transparent z-10"
        />

        {/* Scrolling Flex Track: Set 1 (Accessible) + Set 2 (Aria-Hidden) */}
        <div className="marquee-track-left flex items-center gap-12 sm:gap-16 md:gap-20 py-4 cursor-pointer">
          
          {/* Primary Set — Full Vivid Color Logos */}
          <div className="flex items-center gap-12 sm:gap-16 md:gap-20 shrink-0">
            {COMPANY_LOGOS.map((company) => (
              <div
                key={`primary-${company.name}`}
                className="flex items-center justify-center shrink-0 px-3 transition-transform duration-300 hover:scale-110"
                title={`Prepare for interviews at ${company.name}`}
              >
                <Image
                  src={company.src}
                  alt={`${company.name} logo`}
                  width={company.width}
                  height={company.height}
                  loading="lazy"
                  unoptimized
                  className={`w-auto max-w-[130px] sm:max-w-[160px] object-contain drop-shadow-[0_2px_14px_rgba(0,0,0,0.6)] opacity-95 hover:opacity-100 transition-opacity ${
                    company.customClass || "h-7 sm:h-8"
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Secondary Duplicate Set (Aria-Hidden to prevent screen reader duplication) */}
          <div
            aria-hidden="true"
            className="flex items-center gap-12 sm:gap-16 md:gap-20 shrink-0"
          >
            {COMPANY_LOGOS.map((company) => (
              <div
                key={`duplicate-${company.name}`}
                className="flex items-center justify-center shrink-0 px-3 transition-transform duration-300 hover:scale-110"
              >
                <Image
                  src={company.src}
                  alt=""
                  width={company.width}
                  height={company.height}
                  loading="lazy"
                  unoptimized
                  className={`w-auto max-w-[130px] sm:max-w-[160px] object-contain drop-shadow-[0_2px_14px_rgba(0,0,0,0.6)] opacity-95 hover:opacity-100 transition-opacity ${
                    company.customClass || "h-7 sm:h-8"
                  }`}
                />
              </div>
            ))}
          </div>

        </div>
      </div>

      {/* Modern, Clean Bottom Caption (No Clunky Monospace, No Asterisk) */}
      <div className="max-w-3xl mx-auto px-4 mt-8 sm:mt-10 text-center">
        <p className="text-xs sm:text-[13px] text-slate-400 font-sans tracking-normal leading-relaxed">
          Company trademarks belong to their respective owners and illustrate target interview curricula. Veyrai is an independent practice platform and is not affiliated with, sponsored, or endorsed by these companies.
        </p>
      </div>
    </section>
  );
}
