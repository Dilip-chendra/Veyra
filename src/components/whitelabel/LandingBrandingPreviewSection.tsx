"use client";

import React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

const InteractiveBrandingStudio = dynamic(
  () =>
    import("./InteractiveBrandingStudio").then((mod) => mod.InteractiveBrandingStudio),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[460px] border-t border-b border-white/10 animate-pulse flex items-center justify-center text-xs font-mono uppercase tracking-widest text-slate-500">
        Loading Brand Studio...
      </div>
    ),
  }
);

export const LandingBrandingPreviewSection: React.FC = () => {
  return (
    <section
      id="branding-studio-preview"
      className="relative z-10 py-24 sm:py-32 px-4 sm:px-6 lg:px-10 bg-[#06070d] border-t border-white/[0.06]"
    >
      <div className="max-w-7xl mx-auto space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="text-[11px] font-mono uppercase tracking-[0.25em] text-indigo-400">
              INTERACTIVE BRAND STUDIO
            </div>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-[-0.03em] leading-[0.98] text-white">
              PREVIEW VEYRAI UNDER{" "}
              <span className="font-serif italic font-normal text-transparent bg-clip-text bg-gradient-to-r from-[#FFE57F] via-amber-300 to-amber-100">
                YOUR OWN IDENTITY.
              </span>
            </h2>
            <p className="text-sm sm:text-base text-slate-400 font-light max-w-2xl">
              Test your organization name, mark, palette, and AI interviewer persona right inside the browser before requesting a dedicated rollout.
            </p>
          </div>
          <Link
            href="/white-label/demo"
            className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-200 hover:text-white underline underline-offset-8 decoration-amber-300/40 shrink-0"
          >
            <span>Open Full-Screen Studio</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <InteractiveBrandingStudio compact />
      </div>
    </section>
  );
};
