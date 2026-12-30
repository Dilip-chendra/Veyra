"use client";

import React from "react";
import { AIProviderRegistry } from "@/lib/ai/providerRegistry";
import { AIProviderLogo } from "./AIProviderLogo";

interface AIProviderStackProps {
  label?: string;
  size?: "xs" | "sm" | "md";
  className?: string;
}

export function AIProviderStack({
  label = "Veyrai AI Model Ecosystem",
  size = "sm",
  className = "",
}: AIProviderStackProps) {
  const providers = AIProviderRegistry.getAllProviders();

  if (providers.length === 0) return null;

  return (
    <div className={`inline-flex items-center justify-center gap-2.5 flex-wrap ${className}`}>
      <div data-nosnippet className="flex flex-wrap justify-center items-center">
        {providers.map((p, idx) => (
          <div
            key={p.providerId}
            title={`${p.displayName} — ${p.publicDisplayStatus === "PLANNED" ? "Planned integration" : p.roleTag}`}
            style={{ zIndex: providers.length - idx }}
            className="relative -ml-1.5 first:ml-0 rounded-full ring-2 ring-[#070b14] bg-slate-950 shrink-0"
          >
            <AIProviderLogo provider={p} size={size} shape="circle" />
          </div>
        ))}
      </div>
      {label && (
        <span className="text-[11px] font-medium text-slate-300 leading-tight">
          {label}
        </span>
      )}
    </div>
  );
}
