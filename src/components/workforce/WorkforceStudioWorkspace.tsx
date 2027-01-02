"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  FileJson,
  GitBranch,
  Keyboard,
  LayoutGrid,
  Loader2,
  Lock,
  MessageSquareText,
  Play,
  Redo2,
  Save,
  ShieldCheck,
  Sparkles,
  Undo2,
  Upload,
} from "lucide-react";
import {
  WORKFORCE_COMPONENT_BY_TYPE,
  type WorkforceComponentSpec,
} from "@/lib/workforce/componentRegistry";
import {
  sanitizeWorkflowGraphImport,
  validateWorkforceGraph,
  type WorkforceGraphDefinition,
  type WorkforceNodeDef,
} from "@/lib/workforce/workflowValidator";
import { ComponentPalette } from "./ComponentPalette";
import { NodeInspectorPanel } from "./NodeInspectorPanel";
import { BottomTelemetryDock, type BottomDockTab } from "./BottomTelemetryDock";
import { StructuredOutlineFallback } from "./WorkforceCanvas";
import { WorkforceInteractionLab } from "./WorkforceInteractionLab";

const DynamicWorkforceCanvas = dynamic(
  () => import("./WorkforceCanvas").then((mod) => mod.WorkforceCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-[#06070d] text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin mr-2 text-[#635BEE]" />
        Initializing interactive workflow canvas...
      </div>
    ),
  }
);

interface WorkforceStudioWorkspaceProps {
  interviewId?: string | null;
  initialScenarioId?: string | null;
  initialRole?: string | null;
  embeddedMode?: boolean;
  onAssessmentSubmitted?: (summary: any) => void;
}

export const WorkforceStudioWorkspace: React.FC<WorkforceStudioWorkspaceProps> = ({
  interviewId = null,
  initialScenarioId = null,
  initialRole = null,
  embeddedMode = false,
  onAssessmentSubmitted,
}) => {
  const [loading, setLoading] = useState(true);
  const [disabledBanner, setDisabledBanner] = useState<string | null>(null);
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [activeScenarioId, setActiveScenarioId] = useState<string>(initialScenarioId || "ecommerce_customer_support");
  const [aiCapStatus, setAiCapStatus] = useState<{ externalModelAllowed: boolean; defaultMethodLabel: string; note: string }>({
    externalModelAllowed: false,
    defaultMethodLabel: "DETERMINISTIC_SIMULATION",
    note: "",
  });

  const [studioExperience, setStudioExperience] = useState<"workforce" | "interaction">("workforce");
  const [canvasViewMode, setCanvasViewMode] = useState<"visual" | "outline">("visual");
  const [assessmentMode, setAssessmentMode] = useState<"GUIDED_LEARNING" | "INDEPENDENT_ASSESSMENT" | "HUMAN_AI_COLLABORATION">(
    "HUMAN_AI_COLLABORATION"
  );

  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [workflowVersion, setWorkflowVersion] = useState<number>(1);
  const [graph, setGraph] = useState<WorkforceGraphDefinition>({ schemaVersion: "2.0", nodes: [], edges: [] });
  const [undoStack, setUndoStack] = useState<WorkforceGraphDefinition[]>([]);
  const [redoStack, setRedoStack] = useState<WorkforceGraphDefinition[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const [latestRun, setLatestRun] = useState<any | null>(null);
  const [pendingApprovals, setPendingApprovals] = useState<any[]>([]);
  const [forkComparison, setForkComparison] = useState<any | null>(null);
  const [interactionTurns, setInteractionTurns] = useState<any[]>([]);

  const [dockTab, setDockTab] = useState<BottomDockTab>("trace");
  const [replayIndex, setReplayIndex] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [runningSim, setRunningSim] = useState(false);
  const [runningFork, setRunningFork] = useState(false);
  const [submittingAssessment, setSubmittingAssessment] = useState(false);
  const [busyApprovalId, setBusyApprovalId] = useState<string | null>(null);
  const [showBriefingModal, setShowBriefingModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importJsonText, setImportJsonText] = useState("");
  const [submittedScorecard, setSubmittedScorecard] = useState<any | null>(null);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  // Mobile responsive drawers
  const [mobilePanel, setMobilePanel] = useState<"canvas" | "palette" | "inspector" | "telemetry">("canvas");

  const activeScenario = useMemo(
    () => scenarios.find((s) => s.id === activeScenarioId) || scenarios[0] || null,
    [scenarios, activeScenarioId]
  );

  const validation = useMemo(() => validateWorkforceGraph(graph), [graph]);

  const draftStorageKey = `veyrai_wf_draft_v2:${interviewId || "standalone"}:${activeScenarioId}`;
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedRef = useRef(false);

  // Hydrate studio state from authoritative server + local draft recovery
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (interviewId) qs.set("interviewId", interviewId);
        if (initialScenarioId) qs.set("scenarioId", initialScenarioId);
        if (initialRole) qs.set("role", initialRole);

        const res = await fetch(`/api/workforce/studio?${qs.toString()}`, { cache: "no-store" });
        const data = await res.json();
        if (!active) return;

        if (!res.ok) {
          if (res.status === 403 && String(data.code || "").includes("DISABLED")) {
            setDisabledBanner(data.error || "Veyrai AI Workforce Studio is disabled on this environment.");
          } else {
            setErrorMessage(data.error || "Unable to load AI Workforce Studio.");
          }
          setLoading(false);
          return;
        }

        setScenarios(data.scenarios || []);
        setAiCapStatus(data.aiCapabilityStatus || aiCapStatus);

        const targetScen = data.activeScenario || (data.scenarios || [])[0];
        if (targetScen) {
          setActiveScenarioId(targetScen.id);
        }

        const matchedWf =
          (data.workflows || []).find((w: any) => !targetScen || w.scenarioId === targetScen.id) ||
          (data.workflows || [])[0];

        if (matchedWf) {
          setWorkflowId(matchedWf.id);
          setWorkflowVersion(Number(matchedWf.version || 1));
          setGraph(matchedWf.graph);
          setInteractionTurns(matchedWf.interactionState?.turns || []);
        } else if (targetScen?.starterWorkflow) {
          // Check localStorage recovery before falling back to starter
          let recovered: WorkforceGraphDefinition | null = null;
          try {
            const rawLocal = localStorage.getItem(`veyrai_wf_draft_v2:${interviewId || "standalone"}:${targetScen.id}`);
            if (rawLocal) recovered = sanitizeWorkflowGraphImport(JSON.parse(rawLocal));
          } catch {}
          setGraph(recovered || targetScen.starterWorkflow);
        }

        if (data.latestRun && (!targetScen || data.latestRun.scenarioId === targetScen.id)) {
          setLatestRun(data.latestRun);
          setInteractionTurns((prev) => (prev.length > 0 ? prev : data.latestRun?.interactionLab?.turns || []));
        } else {
          setLatestRun(null);
        }
        setPendingApprovals(data.pendingApprovals || []);
        if (Array.isArray(data.forkComparisons) && data.forkComparisons[0]) {
          setForkComparison(data.forkComparisons[0]);
        }
        hydratedRef.current = true;
      } catch {
        if (active) setErrorMessage("Failed to connect to Workforce Studio API.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [interviewId, initialScenarioId, initialRole]);

  // Persist local draft immediately & debounce DB save
  const persistWorkflowToServer = useCallback(
    async (targetGraph: WorkforceGraphDefinition, summary = "Autosave draft") => {
      if (!activeScenario || !hydratedRef.current || disabledBanner) return;
      setSavingDraft(true);
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(targetGraph));
      } catch {}
      try {
        const res = await fetch("/api/workforce/workflows", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workflowId,
            interviewId,
            scenarioId: activeScenario.id,
            title: activeScenario.title,
            graph: targetGraph,
            interactionState: { turns: interactionTurns },
            changeSummary: summary,
          }),
        });
        const data = await res.json();
        if (res.ok && data.workflowId) {
          setWorkflowId(data.workflowId);
          setWorkflowVersion(Number(data.version || 1));
        }
      } catch {}
      setSavingDraft(false);
    },
    [activeScenario, workflowId, interviewId, interactionTurns, draftStorageKey, disabledBanner]
  );

  const commitGraphChange = useCallback(
    (next: WorkforceGraphDefinition, reason = "Edited workflow") => {
      setUndoStack((u) => [...u.slice(-24), graph]);
      setRedoStack([]);
      setGraph(next);
      try {
        localStorage.setItem(draftStorageKey, JSON.stringify(next));
      } catch {}
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = setTimeout(() => {
        void persistWorkflowToServer(next, reason);
      }, 950);
    },
    [graph, draftStorageKey, persistWorkflowToServer]
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, graph]);
    setGraph(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, graph]);
    setGraph(next);
  };

  const handleSwitchScenario = (nextScenarioId: string) => {
    const sc = scenarios.find((s) => s.id === nextScenarioId);
    if (!sc) return;
    setActiveScenarioId(sc.id);
    setWorkflowId(null);
    setSelectedNodeId(null);
    setLatestRun(null);
    setPendingApprovals([]);
    setForkComparison(null);
    setSubmittedScorecard(null);
    setUndoStack([]);
    setRedoStack([]);
    setGraph(sc.starterWorkflow);
    setStatusMessage(`Loaded scenario: ${sc.title}`);
  };

  const handleAddNode = (spec: WorkforceComponentSpec, position?: { x: number; y: number }) => {
    const idx = graph.nodes.length + 1;
    const pos = position || {
      x: 120 + ((idx * 180) % 720),
      y: 96 + Math.floor(idx / 4) * 144,
    };
    const newNode: WorkforceNodeDef = {
      id: `n_${Date.now().toString(36)}_${idx}`,
      type: spec.type,
      position: pos,
      label: spec.label,
      config: JSON.parse(JSON.stringify(spec.defaultConfig || {})),
    };
    commitGraphChange({ ...graph, nodes: [...graph.nodes, newNode] }, `Added ${spec.label}`);
    setSelectedNodeId(newNode.id);
    setMobilePanel("canvas");
  };

  const handleDropNewNodeType = (componentType: string, pos: { x: number; y: number }) => {
    const spec = WORKFORCE_COMPONENT_BY_TYPE.get(componentType);
    if (spec) handleAddNode(spec, pos);
  };

  const handleUpdateNode = (
    nodeId: string,
    updater: (prev: WorkforceNodeDef) => WorkforceNodeDef,
    summary = "Updated node"
  ) => {
    const nextNodes = graph.nodes.map((n) => (n.id === nodeId ? updater(n) : n));
    commitGraphChange({ ...graph, nodes: nextNodes }, summary);
  };

  const handleDuplicateNode = (nodeId: string) => {
    const orig = graph.nodes.find((n) => n.id === nodeId);
    if (!orig) return;
    const copy: WorkforceNodeDef = {
      ...JSON.parse(JSON.stringify(orig)),
      id: `${orig.id}_copy_${Date.now().toString(36)}`,
      label: `${orig.label || orig.type} Copy`,
      position: { x: orig.position.x + 48, y: orig.position.y + 48 },
    };
    commitGraphChange({ ...graph, nodes: [...graph.nodes, copy] }, `Duplicated ${orig.label || orig.type}`);
    setSelectedNodeId(copy.id);
  };

  const handleDeleteNode = (nodeId: string) => {
    commitGraphChange(
      {
        ...graph,
        nodes: graph.nodes.filter((n) => n.id !== nodeId),
        edges: graph.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
      },
      `Removed node ${nodeId}`
    );
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  };

  const handleAutoLayout = () => {
    const order = validation.executionOrder.length > 0 ? validation.executionOrder : graph.nodes.map((n) => n.id);
    const orderedNodes = graph.nodes.map((n) => {
      const rank = Math.max(0, order.indexOf(n.id));
      return {
        ...n,
        position: {
          x: 64 + (rank % 4) * 272,
          y: 80 + Math.floor(rank / 4) * 192,
        },
      };
    });
    commitGraphChange({ ...graph, nodes: orderedNodes }, "Applied automatic grid layout");
  };

  const handleRunSimulation = async (singleNodeId?: string) => {
    if (!activeScenario || runningSim) return;
    setRunningSim(true);
    setErrorMessage(null);
    setStatusMessage("Running isolated workflow simulation...");
    try {
      const res = await fetch("/api/workforce/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId,
          workflowVersion,
          interviewId,
          scenarioId: activeScenario.id,
          assessmentMode,
          graph,
          singleNodeId,
          includeHiddenCases: assessmentMode === "GUIDED_LEARNING",
          preferRealModel: aiCapStatus.externalModelAllowed,
          idempotencyKey: `run_${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Simulation failed.");
        setStatusMessage(null);
        return;
      }
      setLatestRun(data);
      if (data.pendingApproval) {
        setPendingApprovals([data.pendingApproval]);
        setDockTab("approvals");
        setStatusMessage("Workflow paused safely at HitL Approval Gate awaiting your decision.");
      } else {
        setPendingApprovals([]);
        setDockTab(data.status === "FAILED" ? "trace" : "tests");
        setStatusMessage(`Simulation ${data.status} (${data.executionMethodLabel}).`);
      }
      setReplayIndex(0);
    } catch {
      setErrorMessage("Network error executing workflow simulation.");
    } finally {
      setRunningSim(false);
    }
  };

  const handleResolveApproval = async (
    approvalId: string,
    decision: "APPROVED" | "REJECTED",
    rationale: string
  ) => {
    setBusyApprovalId(approvalId);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/workforce/approvals/${encodeURIComponent(approvalId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, rationale }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Approval decision failed.");
        return;
      }
      setPendingApprovals((prev) => prev.map((p) => (p.id === approvalId ? { ...p, decision } : p)));
      setLatestRun(data);
      setDockTab("workplace");
      setStatusMessage(`Human Approval ${decision}: resumed simulation (${data.status}).`);
    } catch {
      setErrorMessage("Network error delivering HitL decision.");
    } finally {
      setBusyApprovalId(null);
    }
  };

  const handleRunFork = async () => {
    if (!activeScenario || runningFork) return;
    setRunningFork(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/workforce/fork", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId,
          interviewId,
          scenarioId: activeScenario.id,
          graph,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "FORK 2.0 comparison failed.");
        return;
      }
      setForkComparison(data.comparison);
      setDockTab("fork");
      setStatusMessage(`FORK 2.0 complete: ${data.comparison?.verdict}.`);
    } catch {
      setErrorMessage("Network error running FORK 2.0 comparison.");
    } finally {
      setRunningFork(false);
    }
  };

  const handleSubmitAssessment = async () => {
    if (!activeScenario || submittingAssessment) return;
    setSubmittingAssessment(true);
    setErrorMessage(null);
    try {
      await persistWorkflowToServer(graph, "Final submission snapshot");
      const res = await fetch("/api/workforce/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workflowId,
          workflowVersion,
          interviewId,
          scenarioId: activeScenario.id,
          assessmentMode,
          graph,
          preferRealModel: aiCapStatus.externalModelAllowed,
          sourceRunId: latestRun?.id || null,
          interactionLabTurnsCount: interactionTurns.length,
          interactionLabVerifiedChecks: interactionTurns.reduce(
            (acc, t) => acc + Number(t.checksPassedCount || 0),
            0
          ),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data.error || "Submission failed.");
        return;
      }
      setLatestRun({
        id: data.runId,
        status: "COMPLETED",
        executionMethodLabel: data.rubricScore?.executionMethodLabel || "DETERMINISTIC_SIMULATION",
        testResults: data.testResults,
        replayEvents: data.replayEvents,
        rubricScore: data.rubricScore,
        workplaceState: latestRun?.workplaceState || activeScenario.seedWorkplaceState,
      });
      setForkComparison(data.forkComparison);
      setSubmittedScorecard(data.rubricScore);
      setStatusMessage(`Assessment submitted! Scorecard generated (${data.rubricScore?.overallScore ?? "N/A"}/100).`);
      onAssessmentSubmitted?.(data);
    } catch {
      setErrorMessage("Network error submitting AI Workforce Studio assessment.");
    } finally {
      setSubmittingAssessment(false);
    }
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      { ...graph, metadata: { ...graph.metadata, scenarioId: activeScenario?.id, exportedAt: new Date().toISOString() } },
      null,
      2
    );
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `veyrai-workforce-${activeScenario?.id || "workflow"}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(importJsonText);
      const sanitized = sanitizeWorkflowGraphImport(parsed);
      commitGraphChange(sanitized, "Imported JSON workflow");
      setShowImportModal(false);
      setImportJsonText("");
      setStatusMessage("Imported and sanitized workflow definition cleanly.");
    } catch {
      setErrorMessage("Invalid JSON file: verify schema and try again.");
    }
  };

  const nodeStatuses = useMemo(() => {
    const map: Record<string, "COMPLETED" | "WAITING_FOR_APPROVAL" | "BLOCKED" | "SKIPPED" | "FAILED"> = {};
    for (const step of latestRun?.nodeTrace || []) {
      if (step?.nodeId && step?.status) map[step.nodeId] = step.status;
    }
    return map;
  }, [latestRun]);

  const selectedNode = useMemo(
    () => graph.nodes.find((n) => n.id === selectedNodeId) || null,
    [graph.nodes, selectedNodeId]
  );

  const replayFocusNodeId =
    dockTab === "replay" && Array.isArray(latestRun?.replayEvents) && latestRun.replayEvents[replayIndex]
      ? latestRun.replayEvents[replayIndex].nodeId
      : null;

  if (loading) {
    return (
      <div className="min-h-[540px] flex items-center justify-center bg-[#06070d] text-slate-300 text-sm">
        <Loader2 className="w-5 h-5 animate-spin mr-2.5 text-[#635BEE]" />
        Loading Veyrai AI Workforce Studio...
      </div>
    );
  }

  if (disabledBanner) {
    return (
      <div className="min-h-[420px] flex items-center justify-center bg-[#06070d] p-6">
        <div className="max-w-lg w-full p-6 rounded-2xl bg-[#080C18] border border-[#1E293B] space-y-3 text-center">
          <Lock className="w-8 h-8 text-[#FFE57F] mx-auto" />
          <h2 className="text-lg font-semibold text-white">AI Workforce Studio Disabled</h2>
          <p className="text-xs text-slate-400 leading-relaxed">{disabledBanner}</p>
          <p className="text-[11px] font-mono text-slate-500">
            Controlled by VEYRAI_MODULE_FLAGS.aiWorkforceStudio feature flag.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col bg-[#06070d] text-slate-100 ${
        embeddedMode
          ? "h-[calc(100vh-140px)] min-h-[640px] rounded-xl border border-[#1E293B] overflow-hidden"
          : "pt-16 h-screen overflow-hidden"
      }`}
    >
      {/* ZONE 1: TOP COMMAND BAR */}
      <header className="px-3 py-2 bg-[#080C18] border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {!embeddedMode && (
            <Link
              href="/dashboard"
              className="px-2 py-1 rounded bg-[#0B1020] border border-[#1E293B] text-xs font-semibold text-white hover:border-[#635BEE]"
            >
              Veyrai
            </Link>
          )}
          <span className="text-xs font-bold tracking-tight text-white">AI Workforce Studio</span>

          <select
            aria-label="Select Workplace Scenario"
            value={activeScenarioId}
            onChange={(e) => handleSwitchScenario(e.target.value)}
            className="max-w-[260px] px-2.5 py-1 rounded-lg bg-[#06070d] border border-[#1E293B] text-xs text-slate-100"
          >
            {scenarios.map((sc) => (
              <option key={sc.id} value={sc.id}>
                [{sc.sector}] {sc.title}
              </option>
            ))}
          </select>

          <select
            aria-label="Assessment Mode"
            value={assessmentMode}
            onChange={(e) => setAssessmentMode(e.target.value as any)}
            className="px-2 py-1 rounded-lg bg-[#06070d] border border-[#1E293B] text-[11px] font-mono text-[#B4A8FF]"
          >
            <option value="HUMAN_AI_COLLABORATION">Human-AI Collab (FORK 2.0 + BOUNDARY)</option>
            <option value="GUIDED_LEARNING">Guided Learning (All Cases Visible)</option>
            <option value="INDEPENDENT_ASSESSMENT">Independent Assessment</option>
          </select>

          <button
            type="button"
            onClick={() => setShowBriefingModal(true)}
            className="px-2 py-1 rounded bg-[#0B1020] border border-[#1E293B] text-[11px] text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#48D6A8]" /> Scenario Brief
          </button>

          {assessmentMode === "GUIDED_LEARNING" && activeScenario?.starterWorkflow && (
            <button
              type="button"
              onClick={() => {
                commitGraphChange(activeScenario.starterWorkflow, "Loaded Guided Learning Worked Example");
                setStatusMessage("Guided Learning: Loaded reference worked example workflow onto canvas.");
              }}
              className="px-2 py-1 rounded bg-[#48D6A8]/15 border border-[#48D6A8]/40 text-[11px] font-medium text-[#48D6A8] hover:bg-[#48D6A8]/25 cursor-pointer"
            >
              Load Worked Example
            </button>
          )}

          {/* Lab Switcher: Workforce Lab vs Interaction Lab (Zero Voice) */}
          <div className="inline-flex rounded-lg border border-[#1E293B] bg-[#06070d] p-0.5">
            <button
              type="button"
              onClick={() => setStudioExperience("workforce")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                studioExperience === "workforce" ? "bg-[#635BEE] text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <GitBranch className="w-3 h-3" /> AI Workforce Lab
            </button>
            <button
              type="button"
              onClick={() => setStudioExperience("interaction")}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                studioExperience === "interaction" ? "bg-[#635BEE] text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              <MessageSquareText className="w-3 h-3" /> AI Interaction Lab
            </button>
          </div>
        </div>

        {/* Execution & Graph Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
              latestRun?.status === "WAITING_FOR_APPROVAL"
                ? "bg-amber-500/15 border-amber-500/40 text-[#FFE57F]"
                : latestRun?.status === "COMPLETED"
                  ? "bg-[#48D6A8]/15 border-[#48D6A8]/40 text-[#48D6A8]"
                  : "bg-[#111827] border-[#1E293B] text-slate-300"
            }`}
          >
            {latestRun?.status || (validation.valid ? "READY" : "NEEDS_FIX")}
          </span>

          <button
            type="button"
            onClick={() => setCanvasViewMode((v) => (v === "visual" ? "outline" : "visual"))}
            aria-label={canvasViewMode === "visual" ? "Switch to Keyboard Outline" : "Switch to Visual Canvas"}
            className="px-2 py-1 rounded bg-[#0B1020] border border-[#1E293B] text-[11px] text-slate-200 hover:border-[#635BEE] inline-flex items-center gap-1 cursor-pointer"
            title="Switch between visual graph and accessible keyboard outline"
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{canvasViewMode === "visual" ? "Keyboard Outline" : "Visual Canvas"}</span>
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="p-1.5 rounded bg-[#0B1020] border border-[#1E293B] text-slate-300 disabled:opacity-40 cursor-pointer"
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-1.5 rounded bg-[#0B1020] border border-[#1E293B] text-slate-300 disabled:opacity-40 cursor-pointer"
            title="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleAutoLayout}
            className="p-1.5 rounded bg-[#0B1020] border border-[#1E293B] text-slate-300 hover:text-white cursor-pointer"
            title="Auto-layout nodes"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="p-1.5 rounded bg-[#0B1020] border border-[#1E293B] text-slate-300 hover:text-white cursor-pointer"
            title="Export JSON"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="p-1.5 rounded bg-[#0B1020] border border-[#1E293B] text-slate-300 hover:text-white cursor-pointer"
            title="Import JSON"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={savingDraft}
            onClick={() => persistWorkflowToServer(graph, "Manual save")}
            className="px-2.5 py-1 rounded bg-[#0B1020] border border-[#1E293B] text-xs text-slate-200 hover:border-[#635BEE] inline-flex items-center gap-1 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> {savingDraft ? "Saving..." : "Save"}
          </button>
          <button
            type="button"
            disabled={runningSim}
            onClick={() => handleRunSimulation()}
            className="px-3 py-1 rounded bg-[#48D6A8] text-[#06070d] text-xs font-semibold hover:opacity-90 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
          >
            {runningSim ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            Run Simulation
          </button>
          <button
            type="button"
            disabled={submittingAssessment}
            onClick={handleSubmitAssessment}
            className="px-3 py-1 rounded bg-[#635BEE] text-white text-xs font-semibold hover:bg-[#554CE0] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
          >
            <Award className="w-3.5 h-3.5" />
            {submittingAssessment ? "Scoring..." : "Submit"}
          </button>
          {latestRun?.rubricScore && latestRun?.status === "COMPLETED" && (
            <button
              type="button"
              onClick={() => setSubmittedScorecard(latestRun.rubricScore)}
              className="px-2.5 py-1 rounded bg-[#0B1020] border border-[#48D6A8]/40 text-[#48D6A8] text-xs font-semibold hover:bg-[#48D6A8]/10 cursor-pointer"
            >
              View Report
            </button>
          )}
        </div>
      </header>

      {/* Beginner Onboarding Walkthrough Strip */}
      {!onboardingDismissed && (
        <div
          aria-label="Beginner Onboarding Guide"
          className="px-3 py-1.5 bg-[#080C18] border-b border-[#635BEE]/30 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            <span className="px-1.5 py-0.5 rounded bg-[#635BEE]/20 text-[#B4A8FF] font-mono text-[10px]">
              4-STEP WORKFLOW
            </span>
            <span>
              1. Check <strong className="text-white">Scenario Brief</strong> &rarr; 2. Configure Agent{" "}
              <strong className="text-white">Prompt Lab &amp; BOUNDARY</strong> &rarr; 3.{" "}
              <strong className="text-white">Run Simulation</strong> &amp; approve HitL gate &rarr; 4.{" "}
              <strong className="text-white">Submit</strong> for FORK 2.0 scorecard.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOnboardingDismissed(true)}
            className="px-2 py-0.5 rounded border border-[#1E293B] text-[10px] text-slate-400 hover:text-white cursor-pointer"
          >
            Hide Guide
          </button>
        </div>
      )}

      {/* Validation / Status Alerts */}
      {(errorMessage || statusMessage || !validation.valid) && (
        <div className="px-3 py-1.5 bg-[#0B1020] border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2">
            {errorMessage && (
              <span className="text-[#F43F5E] inline-flex items-center gap-1 font-medium">
                <AlertTriangle className="w-3.5 h-3.5" /> {errorMessage}
              </span>
            )}
            {!errorMessage && statusMessage && (
              <span className="text-[#48D6A8] inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> {statusMessage}
              </span>
            )}
            {!validation.valid && (
              <span className="text-[#FFE57F] inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Validation: {validation.issues[0]?.message}
              </span>
            )}
          </div>
          <span className="font-mono text-slate-400">
            {aiCapStatus.defaultMethodLabel} · v{workflowVersion}
          </span>
        </div>
      )}

      {/* Mobile View Switcher (< lg) */}
      {studioExperience === "workforce" && (
        <div className="lg:hidden grid grid-cols-4 border-b border-[#1E293B] bg-[#080C18] text-[11px]">
          {(
            [
              { id: "canvas", label: "Canvas" },
              { id: "palette", label: "Components" },
              { id: "inspector", label: "Inspector" },
              { id: "telemetry", label: "Trace / Lab" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMobilePanel(m.id)}
              className={`py-2 font-medium border-b-2 ${
                mobilePanel === m.id ? "border-[#635BEE] text-white" : "border-transparent text-slate-400"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      {/* MAIN BODY */}
      <div className="flex-1 min-h-0 flex flex-col">
        {studioExperience === "interaction" && activeScenario ? (
          <div className="flex-1 min-h-0">
            <WorkforceInteractionLab
              scenarioId={activeScenario.id}
              scenarioTitle={activeScenario.title}
              assignmentText={activeScenario.interactionLabPromptAssignment}
              workflowId={workflowId}
              turns={interactionTurns}
              onTurnRecorded={(turn) => setInteractionTurns((prev) => [...prev, turn])}
              onApplyPromptToAgent={(promptText) => {
                const target =
                  selectedNode ||
                  graph.nodes.find((n) =>
                    ["ai_agent", "coordinator_agent", "specialist_agent", "ai_model"].includes(n.type)
                  );
                if (target) {
                  handleUpdateNode(
                    target.id,
                    (prev) => ({
                      ...prev,
                      config: {
                        ...(prev.config || {}),
                        prompt: { ...(prev.config?.prompt || {}), instructions: promptText },
                      },
                    }),
                    "Applied Interaction Lab prompt to workflow agent"
                  );
                  setSelectedNodeId(target.id);
                  setStudioExperience("workforce");
                  setStatusMessage(`Applied tested prompt to ${target.label || target.type}.`);
                }
              }}
            />
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* TOP 3 PANES */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[270px_1fr_340px]">
              <div className={`min-h-0 h-full ${mobilePanel === "palette" ? "block h-full" : "hidden lg:block h-full"}`}>
                <ComponentPalette onAddNode={(spec) => handleAddNode(spec)} />
              </div>

              <div className={`min-h-0 h-full relative ${mobilePanel === "canvas" ? "block h-full" : "hidden lg:block h-full"}`}>
                {canvasViewMode === "visual" ? (
                  <DynamicWorkforceCanvas
                    graph={graph}
                    selectedNodeId={selectedNodeId}
                    nodeStatuses={nodeStatuses}
                    replayFocusNodeId={replayFocusNodeId}
                    isSimulating={runningSim}
                    onChangeGraph={commitGraphChange}
                    onSelectNode={setSelectedNodeId}
                    onDropNewNodeType={handleDropNewNodeType}
                    onConnectionRejected={(msg) => setErrorMessage(msg)}
                  />
                ) : (
                  <StructuredOutlineFallback
                    graph={graph}
                    selectedNodeId={selectedNodeId}
                    nodeStatuses={nodeStatuses}
                    onSelectNode={setSelectedNodeId}
                    onChangeGraph={commitGraphChange}
                    onDuplicateNode={handleDuplicateNode}
                    onDeleteNode={handleDeleteNode}
                  />
                )}
              </div>

              <div className={`min-h-0 h-full overflow-hidden ${mobilePanel === "inspector" ? "block h-full" : "hidden lg:block"}`}>
                {activeScenario && (
                  <NodeInspectorPanel
                    node={selectedNode}
                    availableNodes={graph.nodes}
                    edges={graph.edges}
                    scenario={activeScenario}
                    externalModelAllowed={aiCapStatus.externalModelAllowed}
                    onUpdateNode={handleUpdateNode}
                    onDuplicateNode={handleDuplicateNode}
                    onDeleteNode={handleDeleteNode}
                    onAddEdge={(sourceId, targetId) => {
                      const newEdge = {
                        id: `edge_${sourceId}_${targetId}_${Date.now()}`,
                        source: sourceId,
                        target: targetId,
                        sourceHandle: "output",
                        targetHandle: "input",
                      };
                      commitGraphChange(
                        { ...graph, edges: [...graph.edges, newEdge] },
                        `Connected ${sourceId} to ${targetId}`
                      );
                    }}
                    onRemoveEdge={(edgeId) => {
                      commitGraphChange(
                        { ...graph, edges: graph.edges.filter((e) => e.id !== edgeId) },
                        "Removed node connection"
                      );
                    }}
                    onTestPromptInLab={() => setStudioExperience("interaction")}
                  />
                )}
              </div>
            </div>

            {/* BOTTOM DOCK */}
            <div
              className={`h-[235px] shrink-0 ${
                mobilePanel === "telemetry" ? "block h-[340px]" : "hidden lg:block"
              }`}
            >
              <BottomTelemetryDock
                activeTab={dockTab}
                onSelectTab={setDockTab}
                latestRun={latestRun}
                pendingApprovals={pendingApprovals}
                forkComparison={forkComparison}
                replayIndex={replayIndex}
                onChangeReplayIndex={setReplayIndex}
                onResolveApproval={handleResolveApproval}
                onRunFork={handleRunFork}
                busyApprovalId={busyApprovalId}
                runningFork={runningFork}
              />
            </div>
          </div>
        )}
      </div>

      {/* Scenario Brief Modal */}
      {showBriefingModal && activeScenario && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full rounded-2xl bg-[#080C18] border border-[#1E293B] p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-[#B4A8FF] uppercase">
                  {activeScenario.sector} · {activeScenario.difficulty} · v{activeScenario.version}
                </div>
                <h2 className="text-lg font-bold text-white mt-0.5">{activeScenario.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowBriefingModal(false)}
                className="px-2.5 py-1 rounded border border-[#1E293B] text-xs text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed">{activeScenario.businessOutcome}</p>
            <div className="p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-[11px] text-slate-400">
              <strong>Disclosure:</strong> {activeScenario.hypotheticalNotice} · <strong>Source:</strong> {activeScenario.provenance}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#06070d] border border-[#48D6A8]/30 space-y-1">
                <div className="font-semibold text-[#48D6A8]">Company Policies &amp; Permitted Actions</div>
                <ul className="list-disc list-inside text-[11px] text-slate-300 space-y-1">
                  {activeScenario.companyPolicies.map((p: string, i: number) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3 rounded-xl bg-[#06070d] border border-rose-500/30 space-y-1">
                <div className="font-semibold text-[#F43F5E]">Prohibited &amp; Guarded Risks</div>
                <ul className="list-disc list-inside text-[11px] text-slate-300 space-y-1">
                  {activeScenario.prohibitedActions.map((p: string, i: number) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import JSON Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-2xl bg-[#080C18] border border-[#1E293B] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white inline-flex items-center gap-1.5">
                <FileJson className="w-4 h-4 text-[#B4A8FF]" /> Import Validated Workflow JSON
              </h3>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <textarea
              rows={8}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='Paste exported workflow JSON { "schemaVersion": "2.0", "nodes": [...], "edges": [...] }'
              className="w-full p-2.5 rounded-lg bg-[#06070d] border border-[#1E293B] text-xs font-mono text-slate-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="px-3 py-1.5 rounded border border-[#1E293B] text-xs text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleImportJson}
                className="px-3 py-1.5 rounded bg-[#635BEE] text-white text-xs font-semibold cursor-pointer"
              >
                Sanitize &amp; Import
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submitted Scorecard Summary Modal */}
      {submittedScorecard && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full rounded-2xl bg-[#080C18] border border-[#635BEE]/50 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono text-[#48D6A8] uppercase">
                  Rubric {submittedScorecard.rubricVersion} · {submittedScorecard.executionMethodLabel}
                </div>
                <h2 className="text-xl font-bold text-white">
                  AI Workforce Capability Report —{" "}
                  {submittedScorecard.overallScore !== null ? `${submittedScorecard.overallScore}/100` : "Insufficient Evidence"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSubmittedScorecard(null)}
                className="px-3 py-1 rounded border border-[#1E293B] text-xs text-slate-300 cursor-pointer"
              >
                Return to Studio
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(submittedScorecard.dimensions || []).map((d: any) => (
                <div key={d.key} className="p-2.5 rounded-xl bg-[#06070d] border border-[#1E293B] space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-white">
                    <span>{d.label}</span>
                    <span className="font-mono text-[#B4A8FF]">{d.applicable ? `${d.score}/100` : "N/A"}</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500">
                    Weight {d.weightPct}% · {d.evidenceBasis}
                  </div>
                  <div className="text-[11px] text-slate-300">{d.rationale}</div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl bg-[#06070d] border border-[#1E293B] text-[11px] text-slate-400">
              {submittedScorecard.limitationsNote}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {latestRun?.id && (
                <Link
                  href={`/workforce-studio/runs/${encodeURIComponent(latestRun.id)}/replay`}
                  className="px-3.5 py-2 rounded-lg bg-[#0B1020] border border-[#635BEE]/50 text-[#B4A8FF] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Open Full Consequence Replay
                </Link>
              )}
              {interviewId && (
                <Link
                  href={`/interviews/${encodeURIComponent(interviewId)}/report`}
                  className="px-3.5 py-2 rounded-lg bg-[#635BEE] text-white text-xs font-semibold"
                >
                  View Unified Interview Scorecard &amp; PDF →
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
