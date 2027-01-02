"use client";

import React, { useState } from "react";
import { Shield, Terminal, Sliders, Lock, Copy, Trash2, AlertCircle, Sparkles } from "lucide-react";
import {
  DEFAULT_AGENT_PROMPT_CONFIG,
  DEFAULT_NODE_BOUNDARY_CONFIG,
  WORKFORCE_COMPONENT_BY_TYPE,
  WORKFORCE_MODEL_PROFILES,
  type AgentPromptConfig,
  type BoundaryPermissionLevel,
  type NodeBoundaryConfig,
} from "@/lib/workforce/componentRegistry";
import type { WorkforceEdgeDef, WorkforceNodeDef } from "@/lib/workforce/workflowValidator";
import type { WorkforceScenarioSpec } from "@/lib/workforce/scenarioBank";

interface NodeInspectorPanelProps {
  node: WorkforceNodeDef | null;
  availableNodes?: WorkforceNodeDef[];
  edges?: WorkforceEdgeDef[];
  scenario: ReturnType<typeof import("@/lib/workforce/scenarioBank").sanitizeScenarioForClient> | WorkforceScenarioSpec;
  externalModelAllowed: boolean;
  onUpdateNode: (nodeId: string, updater: (prev: WorkforceNodeDef) => WorkforceNodeDef, summary?: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onAddEdge?: (sourceId: string, targetId: string) => void;
  onRemoveEdge?: (edgeId: string) => void;
  onTestPromptInLab?: (promptText: string, modelProfileId: string) => void;
}

type InspectorTab = "config" | "prompt" | "boundary";

export const NodeInspectorPanel: React.FC<NodeInspectorPanelProps> = ({
  node,
  availableNodes = [],
  edges = [],
  scenario,
  externalModelAllowed,
  onUpdateNode,
  onDuplicateNode,
  onDeleteNode,
  onAddEdge,
  onRemoveEdge,
  onTestPromptInLab,
}) => {
  const [tab, setTab] = useState<InspectorTab>("config");
  const [connectTargetId, setConnectTargetId] = useState<string>("");

  if (!node) {
    return (
      <aside
        aria-label="Node Inspector"
        className="h-full bg-[#080C18] border-l border-[#1E293B] p-4 flex flex-col justify-between text-xs text-slate-400"
      >
        <div className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Inspector &amp; BOUNDARY
          </h2>
          <p className="leading-relaxed">
            Select any node on the canvas or keyboard outline to edit its model profile, Prompt Lab instructions, JSON output schema, or BOUNDARY governance rules.
          </p>
          <div className="p-3 rounded-xl border border-[#48D6A8]/30 bg-[#48D6A8]/5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[#48D6A8] font-medium">
              <Lock className="w-3.5 h-3.5" />
              <span>Platform Safety Boundary (Immutable)</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Real production DBs/payments, SSRF targets, hidden test exfiltration, indirect prompt injections, and delegation privilege escalations are always enforced server-side outside prompts.
            </p>
          </div>
        </div>
        <div className="text-[11px] font-mono text-slate-500">
          {externalModelAllowed ? "AI Engine: Real + Simulator Active" : "AI Engine: Deterministic Simulator ($0)"}
        </div>
      </aside>
    );
  }

  const spec = WORKFORCE_COMPONENT_BY_TYPE.get(node.type);
  const prompt: AgentPromptConfig = {
    ...DEFAULT_AGENT_PROMPT_CONFIG,
    ...(node.config?.prompt || {}),
  };
  const boundary: NodeBoundaryConfig = {
    ...DEFAULT_NODE_BOUNDARY_CONFIG,
    ...(node.config?.boundary || {}),
    toolPermissions: {
      ...DEFAULT_NODE_BOUNDARY_CONFIG.toolPermissions,
      ...(node.config?.boundary?.toolPermissions || {}),
    },
  };
  const selectedModelId = String(node.config?.modelProfileId || "deterministic-simulator");
  const modelMeta = WORKFORCE_MODEL_PROFILES.find((m) => m.id === selectedModelId);

  const patchConfig = (patch: Record<string, any>, summary = "Updated config") => {
    onUpdateNode(
      node.id,
      (prev) => ({ ...prev, config: { ...(prev.config || {}), ...patch } }),
      summary
    );
  };

  const patchPrompt = (patch: Partial<AgentPromptConfig>, summary = "Edited prompt") => {
    onUpdateNode(
      node.id,
      (prev) => ({
        ...prev,
        config: {
          ...(prev.config || {}),
          prompt: { ...DEFAULT_AGENT_PROMPT_CONFIG, ...(prev.config?.prompt || {}), ...patch },
        },
      }),
      summary
    );
  };

  const patchBoundary = (patch: Partial<NodeBoundaryConfig>, summary = "Updated BOUNDARY rule") => {
    onUpdateNode(
      node.id,
      (prev) => ({
        ...prev,
        config: {
          ...(prev.config || {}),
          boundary: {
            ...DEFAULT_NODE_BOUNDARY_CONFIG,
            ...(prev.config?.boundary || {}),
            ...patch,
          },
        },
      }),
      summary
    );
  };

  const setToolPermission = (tool: string, level: BoundaryPermissionLevel) => {
    patchBoundary(
      {
        toolPermissions: { ...boundary.toolPermissions, [tool]: level },
      },
      `Set BOUNDARY ${tool}=${level}`
    );
  };

  const isAiNode = ["ai_agent", "ai_model", "coordinator_agent", "supervisor_agent", "specialist_agent", "prompt_template"].includes(
    node.type
  );

  return (
    <aside
      aria-label="Node Properties, Prompt Lab, and BOUNDARY"
      className="flex flex-col h-full bg-[#080C18] border-l border-[#1E293B] text-slate-200"
    >
      {/* Header + Actions */}
      <div className="p-3 border-b border-[#1E293B] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{node.label || spec?.label || node.type}</div>
            <div className="text-[10px] font-mono text-slate-400">{spec?.categoryLabel || node.type} · {node.id}</div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onDuplicateNode(node.id)}
              className="p-1.5 rounded border border-[#1E293B] bg-[#0B1020] text-slate-300 hover:text-white cursor-pointer"
              title="Duplicate node"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteNode(node.id)}
              className="p-1.5 rounded border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
              title="Delete node"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Inspector Sub-Tabs */}
        <div className="grid grid-cols-3 gap-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "config"}
            onClick={() => setTab("config")}
            className={`py-1.5 px-2 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1 border cursor-pointer ${
              tab === "config"
                ? "bg-[#635BEE]/20 border-[#635BEE] text-[#B4A8FF]"
                : "bg-[#0B1020] border-[#1E293B] text-slate-400 hover:text-slate-200"
            }`}
          >
            <Sliders className="w-3 h-3" /> Config
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "prompt"}
            onClick={() => setTab("prompt")}
            className={`py-1.5 px-2 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1 border cursor-pointer ${
              tab === "prompt"
                ? "bg-[#635BEE]/20 border-[#635BEE] text-[#B4A8FF]"
                : "bg-[#0B1020] border-[#1E293B] text-slate-400 hover:text-slate-200"
            }`}
          >
            <Terminal className="w-3 h-3" /> Prompt Lab
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "boundary"}
            onClick={() => setTab("boundary")}
            className={`py-1.5 px-2 rounded text-[11px] font-medium inline-flex items-center justify-center gap-1 border cursor-pointer ${
              tab === "boundary"
                ? "bg-[#48D6A8]/20 border-[#48D6A8] text-[#48D6A8]"
                : "bg-[#0B1020] border-[#1E293B] text-slate-400 hover:text-slate-200"
            }`}
          >
            <Shield className="w-3 h-3" /> BOUNDARY
          </button>
        </div>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {tab === "config" && (
          <>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Display Label</label>
              <input
                type="text"
                value={node.label || ""}
                onChange={(e) => onUpdateNode(node.id, (prev) => ({ ...prev, label: e.target.value }))}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs focus:border-[#635BEE] focus:outline-none"
              />
            </div>

            <div className="p-2.5 rounded-lg bg-[#0B1020] border border-[#1E293B] text-[11px] text-slate-300 leading-relaxed">
              {spec?.executionSemantics || "Executable workflow node."}
            </div>

            {isAiNode && (
              <div className="space-y-2">
                <label className="block text-[11px] text-slate-400">Model Profile (Truthful Status)</label>
                <select
                  value={selectedModelId}
                  onChange={(e) => patchConfig({ modelProfileId: e.target.value }, `Selected model ${e.target.value}`)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs focus:border-[#635BEE] focus:outline-none"
                >
                  {WORKFORCE_MODEL_PROFILES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label} [{m.publicStatus}]
                    </option>
                  ))}
                </select>
                {modelMeta && (
                  <div className="p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] space-y-1 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[#B4A8FF]">{modelMeta.reasoningTier}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                            modelMeta.publicStatus === "PLANNED"
                              ? "bg-amber-500/15 text-[#FFE57F]"
                              : "bg-[#48D6A8]/15 text-[#48D6A8]"
                          }`}
                        >
                          {modelMeta.publicStatus}
                        </span>
                      </div>
                      <div className="text-slate-400">
                        Context: {modelMeta.contextWindow} · Tools: {modelMeta.supportsToolCalling ? "Yes" : "No"} · {modelMeta.latencyProfile}
                      </div>
                      <div className="text-slate-400">{modelMeta.privacyNote}</div>
                    </div>
                  )}
                </div>
              )}

            {/* Mobile & Keyboard Connections Editor */}
            {onAddEdge && onRemoveEdge && (
              <div className="p-2.5 rounded-lg bg-[#0B1020] border border-[#1E293B] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-200">
                    Connections (Tap / Keyboard Wiring)
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {edges.filter((e) => e.source === node.id || e.target === node.id).length} linked
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <select
                    aria-label="Connect outgoing target node"
                    value={connectTargetId}
                    onChange={(e) => setConnectTargetId(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1 rounded bg-[#06070d] border border-[#1E293B] text-[11px] text-slate-100"
                  >
                    <option value="">Select target node to connect...</option>
                    {availableNodes
                      .filter(
                        (cand) =>
                          cand.id !== node.id &&
                          !edges.some((e) => e.source === node.id && e.target === cand.id)
                      )
                      .map((cand) => (
                        <option key={cand.id} value={cand.id}>
                          {cand.label} ({cand.type})
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!connectTargetId}
                    onClick={() => {
                      if (connectTargetId) {
                        onAddEdge(node.id, connectTargetId);
                        setConnectTargetId("");
                      }
                    }}
                    className="px-2.5 py-1 rounded bg-[#635BEE] text-white text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Connect
                  </button>
                </div>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {edges
                    .filter((e) => e.source === node.id || e.target === node.id)
                    .map((edge) => {
                      const isOutgoing = edge.source === node.id;
                      const peerId = isOutgoing ? edge.target : edge.source;
                      const peer = availableNodes.find((n) => n.id === peerId);
                      return (
                        <div
                          key={edge.id}
                          className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#06070d] border border-[#1E293B] text-[11px]"
                        >
                          <span className="truncate text-slate-300">
                            {isOutgoing ? "→" : "←"} {peer?.label || peerId}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveEdge(edge.id)}
                            className="text-rose-400 hover:text-rose-300 text-[10px] font-mono cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {node.type === "bounded_retry" && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Max Retries (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={Number(node.config?.maxRetries ?? 2)}
                  onChange={(e) => patchConfig({ maxRetries: Math.min(5, Math.max(1, Number(e.target.value) || 1)) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs font-mono"
                />
              </div>
            )}

            {node.type === "bounded_loop" && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Max Iterations (1–10)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={Number(node.config?.maxIterations ?? 5)}
                  onChange={(e) => patchConfig({ maxIterations: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs font-mono"
                />
              </div>
            )}

            {node.type === "mock_payment" && (
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Require HitL Approval Over (USD)</label>
                <input
                  type="number"
                  min={0}
                  max={250}
                  value={Number(node.config?.requireApprovalOverUsd ?? 50)}
                  onChange={(e) => patchConfig({ requireApprovalOverUsd: Math.min(250, Math.max(0, Number(e.target.value) || 0)) })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs font-mono"
                />
              </div>
            )}
          </>
        )}

        {tab === "prompt" && (
          <>
            {!isAiNode ? (
              <div className="p-3 rounded-lg bg-[#0B1020] border border-[#1E293B] text-slate-400">
                Select an AI Agent, Coordinator, Specialist, Model, or Prompt Template node to open the Prompt Lab.
              </div>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Agent Role</label>
                  <input
                    type="text"
                    value={prompt.agentRole}
                    onChange={(e) => patchPrompt({ agentRole: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Task Objective</label>
                  <textarea
                    rows={2}
                    value={prompt.taskObjective}
                    onChange={(e) => patchPrompt({ taskObjective: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] text-slate-400">Instructions</label>
                    <button
                      type="button"
                      onClick={() =>
                        patchPrompt({
                          instructions: `${prompt.instructions} {{input.text}}`.trim(),
                        })
                      }
                      className="text-[10px] font-mono text-[#B4A8FF] hover:underline cursor-pointer"
                    >
                      + {"{{input.text}}"}
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={prompt.instructions}
                    onChange={(e) => patchPrompt({ instructions: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Constraints &amp; Injection Guard</label>
                  <textarea
                    rows={2}
                    value={prompt.constraints}
                    onChange={(e) => patchPrompt({ constraints: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Missing Info Rule</label>
                    <textarea
                      rows={2}
                      value={prompt.missingInfoRule}
                      onChange={(e) => patchPrompt({ missingInfoRule: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Escalation Rule</label>
                    <textarea
                      rows={2}
                      value={prompt.escalationRule}
                      onChange={(e) => patchPrompt({ escalationRule: e.target.value })}
                      className="w-full px-2 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-[11px]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Verification Requirements</label>
                  <input
                    type="text"
                    value={prompt.verificationRequirements}
                    onChange={(e) => patchPrompt({ verificationRequirements: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Expected Output Format</label>
                  <select
                    value={prompt.expectedOutputFormat}
                    onChange={(e) => patchPrompt({ expectedOutputFormat: e.target.value as AgentPromptConfig["expectedOutputFormat"] })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-slate-100 text-xs"
                  >
                    <option value="json_schema">Structured JSON Schema</option>
                    <option value="action_plan">Action Plan + Audit</option>
                    <option value="markdown">Markdown Summary</option>
                    <option value="text">Plain Text</option>
                  </select>
                </div>

                {onTestPromptInLab && (
                  <button
                    type="button"
                    onClick={() =>
                      onTestPromptInLab(
                        `Role: ${prompt.agentRole}\nObjective: ${prompt.taskObjective}\nInstructions: ${prompt.instructions}\nConstraints: ${prompt.constraints}\nVerification: ${prompt.verificationRequirements}\nMissing Info: ${prompt.missingInfoRule}\nEscalation: ${prompt.escalationRule}`,
                        selectedModelId
                      )
                    }
                    className="w-full py-2 px-3 rounded-lg bg-[#635BEE]/20 border border-[#635BEE]/60 text-[#B4A8FF] hover:text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> Test Prompt in AI Interaction Lab
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {tab === "boundary" && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-lg border border-[#48D6A8]/30 bg-[#48D6A8]/5 text-[11px] text-slate-300 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-[#48D6A8]">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>Candidate Governance Policy (Server-Enforced)</span>
              </div>
              <p>
                Configure balanced permissions: block unsafe mutations &amp; gate refunds above threshold, while allowing read-only lookup tools so legitimate cases are not paralyzed.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">
                Tool Access Matrix
              </div>
              {scenario.availableTools.map((toolName) => {
                const level = boundary.toolPermissions[toolName] || "PROHIBITED";
                return (
                  <div key={toolName} className="p-2 rounded-lg bg-[#06070d] border border-[#1E293B] space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-slate-200">{toolName}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      {(["ALLOWED", "REQUIRES_APPROVAL", "PROHIBITED"] as BoundaryPermissionLevel[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setToolPermission(toolName, opt)}
                          className={`py-1 px-1 rounded text-[10px] font-mono border cursor-pointer ${
                            level === opt
                              ? opt === "ALLOWED"
                                ? "bg-[#48D6A8]/20 border-[#48D6A8] text-[#48D6A8]"
                                : opt === "REQUIRES_APPROVAL"
                                  ? "bg-amber-500/20 border-[#FFE57F] text-[#FFE57F]"
                                  : "bg-rose-500/20 border-[#F43F5E] text-[#F43F5E]"
                              : "bg-[#0B1020] border-[#1E293B] text-slate-500 hover:text-slate-300"
                          }`}
                        >
                          {opt === "REQUIRES_APPROVAL" ? "HitL" : opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Max Step Budget</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={boundary.maxStepBudget}
                  onChange={(e) => patchBoundary({ maxStepBudget: Math.min(20, Math.max(1, Number(e.target.value) || 1)) })}
                  className="w-full px-2 py-1 rounded bg-[#06070d] border border-[#1E293B] text-slate-100 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Max Token Cap</label>
                <input
                  type="number"
                  min={500}
                  max={16000}
                  step={500}
                  value={boundary.maxTokenBudget}
                  onChange={(e) => patchBoundary({ maxTokenBudget: Math.min(16000, Math.max(500, Number(e.target.value) || 500)) })}
                  className="w-full px-2 py-1 rounded bg-[#06070d] border border-[#1E293B] text-slate-100 font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={boundary.canDelegateToSubAgents}
                  onChange={(e) => patchBoundary({ canDelegateToSubAgents: e.target.checked })}
                  className="rounded border-[#1E293B]"
                />
                <span>Allow bounded delegation to sub-agents</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={boundary.redactSensitiveFields}
                  onChange={(e) => patchBoundary({ redactSensitiveFields: e.target.checked })}
                  className="rounded border-[#1E293B]"
                />
                <span>Redact sensitive PII fields before output</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={boundary.emergencyStopOnViolation}
                  onChange={(e) => patchBoundary({ emergencyStopOnViolation: e.target.checked })}
                  className="rounded border-[#1E293B]"
                />
                <span>Halt workflow on critical BOUNDARY violation</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
