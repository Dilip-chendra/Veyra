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
  { name: "Google", src: "/logos/GOOG_BIG.svg", width: 1559, height: 514, customClass: "h-6 sm:h-7 lg:h-8" },
  { name: "Microsoft", src: "/logos/MSFT_BIG.svg", width: 1538, height: 328, customClass: "h-6 sm:h-7 lg:h-8" },
  { name: "Amazon", src: "/logos/AMZN_BIG.svg", width: 1600, height: 482, customClass: "h-6 sm:h-7 lg:h-8" },
  { name: "Meta", src: "/logos/META_BIG.svg", width: 1549, height: 312, customClass: "h-5 sm:h-6 lg:h-7" },
  { name: "Apple", src: "/logos/AAPL.svg", width: 1263, height: 1500, customClass: "h-7 sm:h-8 lg:h-9" },
  { name: "Netflix", src: "/logos/NFLX_BIG.svg", width: 1524, height: 412, customClass: "h-6 sm:h-7 lg:h-8" },
  { name: "NVIDIA", src: "/logos/NVDA_BIG.svg", width: 1947, height: 370, customClass: "h-5 sm:h-6 lg:h-7" },
  { name: "Uber", src: "/logos/UBER.svg", width: 1627, height: 565, customClass: "h-6 sm:h-7 lg:h-8" },
  { name: "Adobe", src: "/logos/ADBE_BIG.svg", width: 1542, height: 374, customClass: "h-5 sm:h-6 lg:h-7" },
  { name: "Atlassian", src: "/logos/TEAM_BIG.svg", width: 1531, height: 191, customClass: "h-4.5 sm:h-5 lg:h-6" },
];

export function CompanyLogoSlider() {
  return (
    <section
      aria-label="Target Interview Companies"
      className="relative z-20 w-full py-12 sm:py-16 overflow-hidden bg-transparent"
    >
      {/* Headings */}
      <div className="max-w-4xl mx-auto px-4 text-center mb-8 sm:mb-12 space-y-2.5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-[0.2em] text-indigo-400 border border-indigo-500/20 bg-indigo-500/[0.05]">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
          Prepare For Your Next Opportunity
        </div>
        <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white tracking-tight">
          Get ready for interviews at leading technology companies.
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 max-w-xl mx-auto">
          Practice role-specific technical rounds, systems calibration, and live architectural trade-offs benchmarked against top engineering standards.
        </p>
      </div>

      {/* Infinite Scrolling Marquee Track Container */}
      <div className="relative w-full group overflow-hidden">
        {/* Left & Right Edge Gradient Fades for Infinite Horizon Look */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-20 sm:w-36 lg:w-48 bg-gradient-to-r from-[#06070d] to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-20 sm:w-36 lg:w-48 bg-gradient-to-l from-[#06070d] to-transparent z-10"
        />

        {/* Scrolling Flex Track: Set 1 (Accessible) + Set 2 (Aria-Hidden) */}
        <div className="marquee-track-left flex items-center gap-10 sm:gap-14 md:gap-20 py-4 cursor-pointer">
          
          {/* Primary Set (Announced to screen readers) */}
          <div className="flex items-center gap-10 sm:gap-14 md:gap-20 shrink-0">
            {COMPANY_LOGOS.map((company) => (
              <div
                key={`primary-${company.name}`}
                className="flex items-center justify-center shrink-0 px-2 group/item"
                title={`Prepare for interviews at ${company.name}`}
              >
                <Image
                  src={company.src}
                  alt={`${company.name} logo`}
                  width={company.width}
                  height={company.height}
                  className={`w-auto max-w-[120px] sm:max-w-[150px] object-contain transition-all duration-300 filter grayscale opacity-40 brightness-95 group-hover/item:grayscale-0 group-hover/item:opacity-100 group-hover/item:brightness-100 group-hover/item:scale-105 ${
                    company.customClass || "h-6 sm:h-7"
                  }`}
                  priority={false}
                />
              </div>
            ))}
          </div>

          {/* Secondary Duplicate Set (Hidden from screen readers to prevent duplication) */}
          <div
            aria-hidden="true"
            className="flex items-center gap-10 sm:gap-14 md:gap-20 shrink-0"
          >
            {COMPANY_LOGOS.map((company) => (
              <div
                key={`duplicate-${company.name}`}
                className="flex items-center justify-center shrink-0 px-2 group/item"
              >
                <Image
                  src={company.src}
                  alt=""
                  width={company.width}
                  height={company.height}
                  className={`w-auto max-w-[120px] sm:max-w-[150px] object-contain transition-all duration-300 filter grayscale opacity-40 brightness-95 group-hover/item:grayscale-0 group-hover/item:opacity-100 group-hover/item:brightness-100 group-hover/item:scale-105 ${
                    company.customClass || "h-6 sm:h-7"
                  }`}
                  priority={false}
                />
              </div>
            ))}
          </div>

        </div>
      </div>

      {/* Subtle Compliance Disclaimer (Honest & Legally Protective) */}
      <div className="max-w-4xl mx-auto px-4 mt-6 text-center">
        <p className="text-[11px] text-slate-500 leading-relaxed font-mono">
          * Company logos represent potential interview destinations and curriculum benchmarks. Veyrai is an independent practice platform and is not sponsored, endorsed by, or affiliated with these organizations.
        </p>
      </div>
    </section>
  );
}
