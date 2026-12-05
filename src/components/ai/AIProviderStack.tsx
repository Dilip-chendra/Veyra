"use client";

import React from "react";
import { AIProviderRegistry, type AIWorkflowContext } from "@/lib/ai/providerRegistry";
import { AIProviderLogo } from "./AIProviderLogo";

interface AIProviderStackProps {
  context?: AIWorkflowContext;
  label?: string;
  size?: "xs" | "sm" | "md";
  maxItems?: number;
  className?: string;
}

export function AIProviderStack({
  context = "dashboard",
  label = "Veyrai AI Model Ecosystem",
  size = "sm",
  maxItems = 6,
  className = "",
}: AIProviderStackProps) {
  const providers = AIProviderRegistry.getProvidersForContext(context)
    .filter((p) => p.providerId !== "sarvam")
    .slice(0, maxItems);

  if (providers.length === 0) return null;

  return (
    <div className={`inline-flex items-center gap-2.5 flex-wrap ${className}`}>
      <div className="flex items-center">
        {providers.map((p, idx) => (
          <div
            key={p.providerId}
            title={`${p.displayName} — ${p.roleTag}`}
            style={{ zIndex: providers.length - idx }}
            className="relative -ml-2 first:ml-0 rounded-full ring-1 ring-white/15 bg-slate-950/90"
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
