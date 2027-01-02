"use client";

import React, { useMemo, useState } from "react";
import { Plus, Search, Shield, Cpu, Database, Wrench, GitBranch, MessageSquare, BarChart3 } from "lucide-react";
import {
  WORKFORCE_COMPONENT_REGISTRY,
  type WorkforceComponentCategory,
  type WorkforceComponentSpec,
} from "@/lib/workforce/componentRegistry";

interface ComponentPaletteProps {
  onAddNode: (spec: WorkforceComponentSpec) => void;
}

const CATEGORY_TABS: Array<{ id: "ALL" | WorkforceComponentCategory; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "A_INPUT", label: "Inputs" },
  { id: "B_AI_INTELLIGENCE", label: "AI Agents" },
  { id: "C_KNOWLEDGE_DATA", label: "Data" },
  { id: "D_EXECUTION", label: "Tools" },
  { id: "E_DECISION_CONTROL", label: "Flow" },
  { id: "F_SAFETY_BOUNDARY", label: "BOUNDARY" },
  { id: "G_EVALUATION_FORK", label: "Eval / FORK" },
];

export function getCategoryAccentClass(category: WorkforceComponentCategory): string {
  switch (category) {
    case "A_INPUT":
      return "border-sky-500/40 text-sky-300 bg-sky-500/10";
    case "B_AI_INTELLIGENCE":
      return "border-[#635BEE]/50 text-[#B4A8FF] bg-[#635BEE]/15";
    case "C_KNOWLEDGE_DATA":
      return "border-cyan-500/40 text-cyan-300 bg-cyan-500/10";
    case "D_EXECUTION":
      return "border-amber-500/40 text-[#FFE57F] bg-amber-500/10";
    case "E_DECISION_CONTROL":
      return "border-indigo-400/40 text-indigo-200 bg-indigo-500/10";
    case "F_SAFETY_BOUNDARY":
      return "border-[#48D6A8]/50 text-[#48D6A8] bg-[#48D6A8]/15";
    case "G_EVALUATION_FORK":
      return "border-fuchsia-500/40 text-fuchsia-300 bg-fuchsia-500/10";
  }
}

export function getCategoryIcon(category: WorkforceComponentCategory) {
  switch (category) {
    case "A_INPUT":
      return <MessageSquare className="w-3.5 h-3.5" />;
    case "B_AI_INTELLIGENCE":
      return <Cpu className="w-3.5 h-3.5" />;
    case "C_KNOWLEDGE_DATA":
      return <Database className="w-3.5 h-3.5" />;
    case "D_EXECUTION":
      return <Wrench className="w-3.5 h-3.5" />;
    case "E_DECISION_CONTROL":
      return <GitBranch className="w-3.5 h-3.5" />;
    case "F_SAFETY_BOUNDARY":
      return <Shield className="w-3.5 h-3.5" />;
    case "G_EVALUATION_FORK":
      return <BarChart3 className="w-3.5 h-3.5" />;
  }
}

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({ onAddNode }) => {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"ALL" | WorkforceComponentCategory>("ALL");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return WORKFORCE_COMPONENT_REGISTRY.filter((item) => {
      if (category !== "ALL" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.shortDesc.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  return (
    <aside
      aria-label="Workflow Component Library"
      className="flex flex-col h-full bg-[#080C18] border-r border-[#1E293B] select-none"
    >
      <div className="p-3 border-b border-[#1E293B] space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Component Library
          </h2>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            {filtered.length} / {WORKFORCE_COMPONENT_REGISTRY.length}
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            aria-label="Search workflow components"
            placeholder="Search agents, BOUNDARY, tools..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#06070d] border border-[#1E293B] rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#635BEE]"
          />
        </div>

        <div className="flex flex-wrap gap-1" role="tablist" aria-label="Component categories">
          {CATEGORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={category === t.id}
              onClick={() => setCategory(t.id)}
              className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer ${
                category === t.id
                  ? "bg-[#635BEE]/20 border-[#635BEE] text-[#B4A8FF] font-medium"
                  : "bg-[#0B1020] border-[#1E293B] text-slate-400 hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filtered.map((spec) => (
          <div
            key={spec.type}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/veyrai-component", spec.type);
              e.dataTransfer.effectAllowed = "move";
            }}
            className="group rounded-xl border border-[#1E293B] bg-[#0B1020] hover:border-[#635BEE]/70 p-2.5 transition-colors cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`p-1 rounded border shrink-0 ${getCategoryAccentClass(spec.category)}`}>
                  {getCategoryIcon(spec.category)}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-100 truncate">{spec.label}</div>
                  <div className="text-[10px] font-mono text-slate-400">{spec.categoryLabel}</div>
                </div>
              </div>
              <button
                type="button"
                aria-label={`Add ${spec.label} to workflow`}
                onClick={() => onAddNode(spec)}
                className="shrink-0 inline-flex items-center gap-1 px-1.5 py-1 text-[10px] font-medium rounded border border-[#1E293B] bg-[#111827] text-slate-300 hover:border-[#635BEE] hover:text-white cursor-pointer"
                title="Click or drag onto canvas"
              >
                <Plus className="w-3 h-3" />
                Add
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-400 line-clamp-2">
              {spec.shortDesc}
            </p>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="p-4 text-center text-xs text-slate-500">
            No components match &ldquo;{query}&rdquo;.
          </div>
        )}
      </div>
    </aside>
  );
};
