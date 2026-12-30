"use client";

import React, { useState } from "react";
import {
  AIProviderRegistry,
  type AIProviderSpec,
  type AIWorkflowContext,
} from "@/lib/ai/providerRegistry";
import { AIProviderLogo } from "./AIProviderLogo";

interface AIModelToolbarProps {
  context?: AIWorkflowContext;
  title?: string;
  includePlanned?: boolean;
  brandingOnly?: boolean;
  interactive?: boolean;
  selectedProviderId?: string | null;
  onSelectProvider?: (provider: AIProviderSpec) => void;
  showCaption?: boolean;
  className?: string;
}

/**
 * Compact horizontal AI ecosystem strip modeled on a multi-provider model bar:
 * small rounded logo tiles, consistent spacing, hover details, and clean active/inactive state.
 */
export function AIModelToolbar({
  context,
  title = "Integrated AI Technologies",
  includePlanned = false,
  brandingOnly = false,
  interactive = true,
  selectedProviderId,
  onSelectProvider,
  showCaption = true,
  className = "",
}: AIModelToolbarProps) {
  const providers = brandingOnly ? AIProviderRegistry.getAllProviders() : context
    ? AIProviderRegistry.getProvidersForContext(context, { includePlanned })
    : includePlanned
    ? AIProviderRegistry.getAllProviders()
    : AIProviderRegistry.getActiveProviders();

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [internalSelected, setInternalSelected] = useState<string | null>(null);

  const effectiveSelectedId =
    selectedProviderId !== undefined ? selectedProviderId : internalSelected;

  const inspectedProvider =
    providers.find((p) => p.providerId === hoveredId) ||
    providers.find((p) => p.providerId === effectiveSelectedId) ||
    null;

  if (providers.length === 0) return null;

  return (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-slate-950/75 backdrop-blur-md px-3.5 py-2.5 flex flex-col gap-2 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {title && (
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-slate-400 font-semibold shrink-0">
            {title}
          </span>
        )}

        <div data-nosnippet className="flex items-center flex-wrap gap-1.5 sm:gap-2">
          {providers.map((provider) => {
            const isSelected = effectiveSelectedId === provider.providerId;
            const isHovered = hoveredId === provider.providerId;
            const isActive = provider.isIntegrated && provider.publicDisplayStatus === "ACTIVE";

            return (
              <button
                key={provider.providerId}
                type="button"
                disabled={!interactive}
                onMouseEnter={() => setHoveredId(provider.providerId)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => {
                  if (!interactive) return;
                  setInternalSelected(
                    internalSelected === provider.providerId ? null : provider.providerId
                  );
                  onSelectProvider?.(provider);
                }}
                title={`${provider.displayName} (${isActive ? "Active" : "Planned"}) — ${provider.roleTag}`}
                className={`relative group inline-flex items-center gap-1.5 px-2 py-1 rounded-xl border transition-all duration-200 ${
                  interactive ? "cursor-pointer" : "cursor-default"
                } ${
                  isSelected
                    ? "bg-indigo-500/20 border-indigo-400/60 shadow-[0_0_14px_rgba(99,102,241,0.28)]"
                    : isHovered
                    ? "bg-white/[0.07] border-white/25"
                    : isActive
                    ? "bg-white/[0.03] border-white/[0.08]"
                    : "bg-slate-900/40 border-white/[0.04] opacity-60"
                }`}
              >
                <AIProviderLogo provider={provider} size="xs" shape="rounded" />
                {provider.providerId !== "sarvam" && (
                  <span className="text-[11px] font-medium text-slate-200 group-hover:text-white hidden sm:inline whitespace-nowrap">
                    {provider.shortName}
                  </span>
                )}
                <span
                  aria-label={isActive ? "Active integration" : "Planned integration"}
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isActive ? "bg-emerald-400" : "bg-amber-400/70"
                  }`}
                />
              </button>
            );
          })}
        </div>
      </div>

      {showCaption && inspectedProvider && (
        <div className="pt-1.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-white">{inspectedProvider.displayName}</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${
                inspectedProvider.isIntegrated
                  ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
              }`}
            >
              {inspectedProvider.isIntegrated ? "Integrated" : "Planned / Experimental"}
            </span>
            <span className="text-slate-400 truncate">{inspectedProvider.shortDescription}</span>
          </div>
          {inspectedProvider.enabledModels.length > 0 && (
            <span className="font-mono text-[10px] text-indigo-300 shrink-0">
              {inspectedProvider.enabledModels.slice(0, 3).join(" · ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
