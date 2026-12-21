"use client";

import React, { useState, useEffect, useRef } from "react";
import { WhiteboardNode, WhiteboardEdge, WhiteboardGraph } from "@/types";
import type { SystemDesignProblemSpec } from "@/lib/services/interviewRoundService";
import {
  Server,
  Database,
  Layers,
  HardDrive,
  Share2,
  Zap,
  AlertTriangle,
  Plus,
  Trash2,
  Send,
  Download,
  RotateCcw,
  Save,
  Link2,
  Globe,
  Lock,
  Search,
  Cpu,
  Sparkles,
  Box,
  ChevronDown,
  X,
  Radio,
  Smartphone,
  SlidersHorizontal,
} from "lucide-react";

interface SystemDesignCanvasProps {
  onArchitectureSubmitted?: (graph: WhiteboardGraph) => void;
  onSimulationTriggered?: (scenario: "10x_traffic" | "regional_outage") => void;
  onGraphChange?: (graph: WhiteboardGraph) => void;
  onRequestNewProblem?: () => void;
  isGenerating?: boolean;
  generationError?: string | null;
  problem?: SystemDesignProblemSpec | null;
  initialGraph?: WhiteboardGraph | null;
  storageScopeId?: string;
  className?: string;
}

interface ComponentPreset {
  type: WhiteboardNode["type"];
  label: string;
  category: "Compute" | "Databases" | "Caching" | "Ingress & Network" | "Queues & Events" | "Security & Observability";
}

const ALL_COMPONENTS: ComponentPreset[] = [
  // Compute & Microservices
  { type: "service", label: "Core Order Service", category: "Compute" },
  { type: "service", label: "Microservice Worker", category: "Compute" },
  { type: "serverless", label: "Serverless Lambda", category: "Compute" },
  { type: "service", label: "Auth / IAM Service", category: "Compute" },
  { type: "worker", label: "Kubernetes Cluster", category: "Compute" },
  { type: "gateway", label: "GraphQL Gateway", category: "Compute" },

  // Databases & Storage
  { type: "database", label: "PostgreSQL (Primary + Replicas)", category: "Databases" },
  { type: "database", label: "MySQL (Primary/Replica)", category: "Databases" },
  { type: "database", label: "MongoDB (Document DB)", category: "Databases" },
  { type: "database", label: "DynamoDB (Global NoSQL)", category: "Databases" },
  { type: "database", label: "Cassandra (Columnar Store)", category: "Databases" },
  { type: "search", label: "Elasticsearch (Search/Logs)", category: "Databases" },
  { type: "storage", label: "S3 Object Store (Blobs)", category: "Databases" },

  // Caching
  { type: "cache", label: "Redis Cluster (Cache-Aside)", category: "Caching" },
  { type: "cache", label: "Memcached In-Memory", category: "Caching" },
  { type: "cdn", label: "Edge Cache Tier", category: "Caching" },

  // Ingress & Networking
  { type: "client", label: "Client Apps (iOS / Web)", category: "Ingress & Network" },
  { type: "load_balancer", label: "ALB (Round Robin)", category: "Ingress & Network" },
  { type: "load_balancer", label: "Nginx Reverse Proxy", category: "Ingress & Network" },
  { type: "gateway", label: "API Gateway (Auth/RateLimit)", category: "Ingress & Network" },
  { type: "cdn", label: "Cloudflare / CloudFront CDN", category: "Ingress & Network" },
  { type: "dns", label: "Route 53 DNS", category: "Ingress & Network" },
  { type: "gateway", label: "WebSocket Realtime Gateway", category: "Ingress & Network" },

  // Queues & Streaming
  { type: "queue", label: "Kafka Event Bus", category: "Queues & Events" },
  { type: "queue", label: "RabbitMQ Message Broker", category: "Queues & Events" },
  { type: "queue", label: "AWS SQS Distributed Queue", category: "Queues & Events" },
  { type: "queue", label: "EventBridge / PubSub", category: "Queues & Events" },

  // Security & Observability
  { type: "security", label: "WAF / DDoS Shield", category: "Security & Observability" },
  { type: "security", label: "Vault Secret Manager", category: "Security & Observability" },
  { type: "security", label: "Prometheus / Grafana Monitor", category: "Security & Observability" },
];

const DEFAULT_NODES: WhiteboardNode[] = [];
const DEFAULT_EDGES: WhiteboardEdge[] = [];

const EXAMPLE_NODES: WhiteboardNode[] = [
  { id: "1", type: "client", label: "Client Apps (iOS / Web)", x: 40, y: 150 },
  { id: "2", type: "load_balancer", label: "ALB (Round Robin)", x: 230, y: 150 },
  { id: "3", type: "gateway", label: "API Gateway (Auth/RateLimit)", x: 420, y: 150 },
  { id: "4", type: "service", label: "Core Order Service", x: 620, y: 80 },
  { id: "5", type: "cache", label: "Redis Cluster (Cache-Aside)", x: 830, y: 30 },
  { id: "6", type: "database", label: "PostgreSQL (Primary + Replicas)", x: 830, y: 170 },
  { id: "7", type: "queue", label: "Kafka Event Bus", x: 620, y: 260 },
];

const EXAMPLE_EDGES: WhiteboardEdge[] = [
  { id: "e1", source: "1", target: "2", protocol: "https", label: "HTTPS / TLS 1.3" },
  { id: "e2", source: "2", target: "3", protocol: "https", label: "Internal VPC" },
  { id: "e3", source: "3", target: "4", protocol: "grpc", label: "gRPC" },
  { id: "e4", source: "4", target: "5", protocol: "tcp", label: "p99 < 2ms" },
  { id: "e5", source: "4", target: "6", protocol: "sql", label: "ACID Transactions" },
  { id: "e6", source: "4", target: "7", protocol: "pubsub", label: "Async Events" },
];

const STORAGE_KEY = "veyra_whiteboard_architecture_v1";

export const SystemDesignCanvas: React.FC<SystemDesignCanvasProps> = ({
  onArchitectureSubmitted,
  onSimulationTriggered,
  onGraphChange,
  onRequestNewProblem,
  isGenerating = false,
  generationError = null,
  problem = null,
  initialGraph = null,
  storageScopeId,
  className = "",
}) => {
  const scopedStorageKey = storageScopeId
    ? `${STORAGE_KEY}_${storageScopeId}`
    : STORAGE_KEY;
  const [nodes, setNodes] = useState<WhiteboardNode[]>(
    initialGraph?.nodes && Array.isArray(initialGraph.nodes) && initialGraph.nodes.length > 0
      ? initialGraph.nodes
      : DEFAULT_NODES
  );
  const [edges, setEdges] = useState<WhiteboardEdge[]>(
    initialGraph?.edges && Array.isArray(initialGraph.edges) && initialGraph.edges.length > 0
      ? initialGraph.edges
      : DEFAULT_EDGES
  );
  const [isPromptCollapsed, setIsPromptCollapsed] = useState<boolean>(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [activeSimulation, setActiveSimulation] = useState<string | null>(null);
  const [simulationAlert, setSimulationAlert] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [customLabel, setCustomLabel] = useState("");
  const [customType, setCustomType] = useState<WhiteboardNode["type"]>("service");
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  // Dragging state
  const draggingNodeRef = useRef<{ id: string; startX: number; startY: number; nodeStartX: number; nodeStartY: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Restore saved diagram on mount (DB initialGraph takes precedence, else scoped localStorage)
  useEffect(() => {
    if (initialGraph?.nodes && Array.isArray(initialGraph.nodes) && initialGraph.nodes.length > 0) {
      return;
    }
    try {
      const saved = localStorage.getItem(scopedStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.nodes && Array.isArray(parsed.nodes)) {
          setNodes(parsed.nodes);
        }
        if (parsed.edges && Array.isArray(parsed.edges)) {
          setEdges(parsed.edges);
        }
      }
    } catch {}
  }, [initialGraph, scopedStorageKey]);

  // Persist locally + notify parent whenever architecture changes
  const didMountRef = useRef(false);
  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    try {
      localStorage.setItem(scopedStorageKey, JSON.stringify({ nodes, edges }));
    } catch {}
    onGraphChange?.({ nodes, edges });
  }, [nodes, edges, scopedStorageKey, onGraphChange]);

  // Save to localStorage
  const handleSaveDiagram = () => {
    try {
      localStorage.setItem(scopedStorageKey, JSON.stringify({ nodes, edges }));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error("Failed to save diagram:", err);
    }
  };

  const handleLoadExample = () => {
    setNodes(EXAMPLE_NODES);
    setEdges(EXAMPLE_EDGES);
    setSelectedNodeId(null);
    setConnectSourceId(null);
  };

  const handleResetDiagram = () => {
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setConnectSourceId(null);
    setActiveSimulation(null);
    setSimulationAlert(null);
    try {
      localStorage.removeItem(scopedStorageKey);
    } catch {}
  };

  // Node Drag Handlers (Supports both Mouse and Touch)
  const handlePointerDownOnNode = (e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    setSelectedNodeId(id);

    // If in connecting mode, connect to target
    if (connectSourceId && connectSourceId !== id) {
      const exists = edges.some(edge => (edge.source === connectSourceId && edge.target === id) || (edge.source === id && edge.target === connectSourceId));
      if (!exists) {
        const newEdge: WhiteboardEdge = {
          id: `edge_${Date.now()}`,
          source: connectSourceId,
          target: id,
          protocol: "https",
          label: "Connection",
        };
        setEdges(prev => [...prev, newEdge]);
      }
      setConnectSourceId(null);
      return;
    }

    const node = nodes.find(n => n.id === id);
    if (!node) return;

    draggingNodeRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      nodeStartX: node.x,
      nodeStartY: node.y,
    };

    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingNodeRef.current) return;
    const { id, startX, startY, nodeStartX, nodeStartY } = draggingNodeRef.current;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    setNodes(prev =>
      prev.map(n =>
        n.id === id
          ? {
              ...n,
              x: Math.max(10, Math.round(nodeStartX + dx)),
              y: Math.max(10, Math.round(nodeStartY + dy)),
            }
          : n
      )
    );
  };

  const handlePointerUp = () => {
    if (draggingNodeRef.current) {
      draggingNodeRef.current = null;
    }
  };

  const handleAddPreset = (preset: ComponentPreset) => {
    const newNode: WhiteboardNode = {
      id: String(Date.now()),
      type: preset.type,
      label: preset.label,
      x: 350 + Math.floor(Math.random() * 120),
      y: 100 + Math.floor(Math.random() * 120),
    };
    setNodes(prev => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
    setIsCatalogOpen(false);
  };

  const handleAddCustomNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLabel.trim()) return;

    const newNode: WhiteboardNode = {
      id: String(Date.now()),
      type: customType,
      label: customLabel.trim(),
      x: 350 + Math.floor(Math.random() * 100),
      y: 100 + Math.floor(Math.random() * 100),
    };
    setNodes(prev => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
    setCustomLabel("");
    setIsCustomModalOpen(false);
  };

  const handleDeleteSelected = () => {
    if (!selectedNodeId) return;
    setNodes(prev => prev.filter(n => n.id !== selectedNodeId));
    setEdges(prev => prev.filter(e => e.source !== selectedNodeId && e.target !== selectedNodeId));
    setSelectedNodeId(null);
    setConnectSourceId(null);
  };

  const handleUpdateLabel = (id: string, newLabel: string) => {
    setNodes(prev => prev.map(n => n.id === id ? { ...n, label: newLabel } : n));
  };

  const handleSimulate10x = () => {
    setActiveSimulation("10x_traffic");
    setSimulationAlert("[LOAD SURGE] Simulation: Traffic surged to 500k RPS. Redis memory saturation: 92%. Connection pool limits protecting primary DB.");
    if (onSimulationTriggered) {
      onSimulationTriggered("10x_traffic");
    }
  };

  const handleSimulateOutage = () => {
    setActiveSimulation("regional_outage");
    setSimulationAlert("[FAILOVER EVENT] Primary availability zone severed. Read-Replica auto-promoted to primary. Network isolated cleanly.");
    if (onSimulationTriggered) {
      onSimulationTriggered("regional_outage");
    }
  };

  const handleSubmitArchitecture = () => {
    if (onArchitectureSubmitted) {
      onArchitectureSubmitted({ nodes, edges });
    }
  };

  const handleExportJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ nodes, edges }, null, 2));
    const a = document.createElement("a");
    a.href = dataStr;
    a.download = `Veyra_System_Design_${Date.now()}.json`;
    a.click();
  };

  const getNodeIcon = (type: WhiteboardNode["type"]) => {
    switch (type) {
      case "database": return <Database className="w-4 h-4 text-emerald-400" />;
      case "cache": return <Zap className="w-4 h-4 text-amber-400" />;
      case "service": return <Server className="w-4 h-4 text-indigo-400" />;
      case "worker": return <Cpu className="w-4 h-4 text-indigo-300" />;
      case "serverless": return <Zap className="w-4 h-4 text-purple-400" />;
      case "queue": return <Layers className="w-4 h-4 text-cyan-400" />;
      case "storage": return <HardDrive className="w-4 h-4 text-purple-400" />;
      case "load_balancer": return <Share2 className="w-4 h-4 text-sky-400" />;
      case "gateway": return <Radio className="w-4 h-4 text-blue-400" />;
      case "client": return <Smartphone className="w-4 h-4 text-blue-300" />;
      case "cdn": return <Globe className="w-4 h-4 text-teal-400" />;
      case "dns": return <Globe className="w-4 h-4 text-amber-300" />;
      case "security": return <Lock className="w-4 h-4 text-rose-400" />;
      case "search": return <Search className="w-4 h-4 text-lime-400" />;
      case "custom": return <Sparkles className="w-4 h-4 text-fuchsia-400" />;
      default: return <Box className="w-4 h-4 text-slate-400" />;
    }
  };

  // Group components by category
  const categories = Array.from(new Set(ALL_COMPONENTS.map(c => c.category)));

  return (
    <div className={`flex flex-col h-full w-full min-h-0 bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl relative ${className}`}>
      {/* System Design Problem & Scale Targets Brief */}
      {problem && (
        <div className="bg-slate-900/90 border-b border-slate-800 px-3 sm:px-4 py-2 text-xs z-20 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px] font-bold uppercase tracking-wider shrink-0">
                <Layers className="w-2.5 h-2.5" />
                {problem.difficulty || "SENIOR"}
              </span>
              <h4 className="font-bold text-slate-100 truncate text-xs sm:text-sm">
                {problem.title}
              </h4>
              {problem.generatedByModel && (
                <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-300 shrink-0">
                  AI · {problem.generatedByModel}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onRequestNewProblem && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={onRequestNewProblem}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 hover:text-white border border-slate-700 text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isGenerating ? "Generating..." : "New Problem"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsPromptCollapsed((prev) => !prev)}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
              >
                {isPromptCollapsed ? "Show Brief" : "Hide Brief"}
              </button>
            </div>
          </div>
          {generationError && (
            <div className="mt-1.5 px-2.5 py-1 rounded-lg bg-rose-950/70 border border-rose-500/40 text-[11px] text-rose-200">
              {generationError}
            </div>
          )}
          {!isPromptCollapsed && (
            <div className="mt-1.5 space-y-1.5 max-h-36 overflow-y-auto pr-1 select-text">
              <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                {problem.prompt}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {problem.scaleTargets.slice(0, 4).map((t, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] text-emerald-300 font-mono break-words"
                  >
                    {t}
                  </span>
                ))}
                {problem.requirements.slice(0, 3).map((req, idx) => (
                  <span
                    key={`r_${idx}`}
                    className="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[10px] text-slate-300 break-words"
                  >
                    {req}
                  </span>
                ))}
                {(problem.nonFunctionalRequirements || []).slice(0, 2).map((nfr, idx) => (
                  <span
                    key={`nfr_${idx}`}
                    className="px-2 py-0.5 rounded-md bg-indigo-950/40 border border-indigo-500/25 text-[10px] text-indigo-200 break-words"
                  >
                    {nfr}
                  </span>
                ))}
              </div>
              {(problem.latencyExpectations || problem.storageRequirements || problem.availabilityRequirements || problem.securityConsiderations) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[10px] text-slate-300">
                  {problem.latencyExpectations && (
                    <div className="rounded bg-slate-950/70 border border-slate-800/80 px-2 py-1 break-words">
                      <span className="font-semibold text-slate-400">Latency:</span> {problem.latencyExpectations}
                    </div>
                  )}
                  {problem.availabilityRequirements && (
                    <div className="rounded bg-slate-950/70 border border-slate-800/80 px-2 py-1 break-words">
                      <span className="font-semibold text-slate-400">Availability:</span> {problem.availabilityRequirements}
                    </div>
                  )}
                  {problem.storageRequirements && (
                    <div className="rounded bg-slate-950/70 border border-slate-800/80 px-2 py-1 break-words">
                      <span className="font-semibold text-slate-400">Storage:</span> {problem.storageRequirements}
                    </div>
                  )}
                  {problem.securityConsiderations && (
                    <div className="rounded bg-slate-950/70 border border-slate-800/80 px-2 py-1 break-words">
                      <span className="font-semibold text-slate-400">Security:</span> {problem.securityConsiderations}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mobile-First Compact Bar (< md) */}
      <div className="flex md:hidden items-center justify-between px-3 py-2 bg-slate-900 border-b border-slate-800 text-xs gap-2 z-20 shrink-0">
        <button
          type="button"
          onClick={() => {
            setIsMobileToolsOpen(false);
            setIsCatalogOpen(!isCatalogOpen);
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/30 transition-all active:scale-95 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Node</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setIsCatalogOpen(false);
              setIsMobileToolsOpen(!isMobileToolsOpen);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
              isMobileToolsOpen
                ? "bg-indigo-950 border-indigo-500 text-indigo-300"
                : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
            <span>Tools</span>
          </button>

          <button
            type="button"
            onClick={handleSubmitArchitecture}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-900/30 transition-all active:scale-95 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit</span>
          </button>
        </div>
      </div>

      {/* Desktop Controls Bar (md+) */}
      <div className="hidden md:flex flex-wrap items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800 text-xs gap-2 z-20">
        {/* Quick Add Buttons + Component Catalog Opener */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-semibold text-slate-300 mr-1">Quick Add:</span>
          <button
            onClick={() => handleAddPreset({ type: "service", label: "Microservice Worker", category: "Compute" })}
            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3 h-3 text-indigo-400" /> Service
          </button>
          <button
            onClick={() => handleAddPreset({ type: "database", label: "PostgreSQL (Primary + Replicas)", category: "Databases" })}
            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3 h-3 text-emerald-400" /> Database
          </button>
          <button
            onClick={() => handleAddPreset({ type: "cache", label: "Redis Cluster (Cache-Aside)", category: "Caching" })}
            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3 h-3 text-amber-400" /> Cache
          </button>
          <button
            onClick={() => handleAddPreset({ type: "queue", label: "Kafka Event Bus", category: "Queues & Events" })}
            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3 h-3 text-cyan-400" /> Queue
          </button>
          <button
            onClick={() => handleAddPreset({ type: "load_balancer", label: "ALB (Round Robin)", category: "Ingress & Network" })}
            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3 h-3 text-sky-400" /> Load Balancer
          </button>

          {/* All Components Catalog Toggle */}
          <button
            onClick={() => setIsCatalogOpen(!isCatalogOpen)}
            className={`px-2.5 py-1 rounded text-[11px] font-bold flex items-center gap-1.5 transition-all border ${
              isCatalogOpen
                ? "bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-600/30"
                : "bg-slate-800 border-slate-700 text-indigo-300 hover:bg-slate-700"
            }`}
          >
            <Box className="w-3.5 h-3.5 text-indigo-400" />
            <span>All Elements (25+)</span>
            <ChevronDown className={`w-3 h-3 transition-transform ${isCatalogOpen ? "rotate-180" : ""}`} />
          </button>

          {/* Custom Node Prompt */}
          <button
            onClick={() => {
              setIsCatalogOpen(false);
              setIsCustomModalOpen(true);
            }}
            className="px-2.5 py-1 bg-purple-950/70 hover:bg-purple-900 border border-purple-800/80 text-purple-200 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-purple-400" />
            <span>+ Custom</span>
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {selectedNodeId && (
            <>
              <button
                onClick={() => setConnectSourceId(selectedNodeId === connectSourceId ? null : selectedNodeId)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold flex items-center gap-1 border transition-colors ${
                  connectSourceId === selectedNodeId
                    ? "bg-indigo-600 border-indigo-400 text-white"
                    : "bg-slate-800 border-slate-700 text-indigo-300 hover:bg-slate-700"
                }`}
                title="Click another node to draw a connection"
              >
                <Link2 className="w-3 h-3" />
                <span>{connectSourceId === selectedNodeId ? "Click target node..." : "Connect"}</span>
              </button>

              <button
                onClick={handleDeleteSelected}
                className="px-2 py-1 bg-rose-950/80 text-rose-300 hover:bg-rose-900 rounded text-[11px] flex items-center gap-1 border border-rose-800/80 cursor-pointer"
                title="Delete selected element"
              >
                <Trash2 className="w-3 h-3" /> Remove
              </button>
            </>
          )}

          <button
            onClick={handleSaveDiagram}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] font-medium flex items-center gap-1 transition-colors border border-slate-700"
          >
            <Save className="w-3 h-3 text-emerald-400" />
            <span>{saveSuccess ? "Saved!" : "Save"}</span>
          </button>

          <button
            onClick={handleLoadExample}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px] font-medium flex items-center gap-1 border border-slate-700 transition-colors cursor-pointer"
            title="Load sample architecture template"
          >
            <Sparkles className="w-3 h-3 text-indigo-400" />
            <span>Example</span>
          </button>

          <button
            onClick={handleResetDiagram}
            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
            title="Clear canvas"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Clear</span>
          </button>

          <button
            onClick={handleExportJSON}
            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded text-[11px] flex items-center gap-1"
            title="Export architecture as JSON"
          >
            <Download className="w-3 h-3" />
          </button>

          <button
            onClick={handleSimulate10x}
            className={`px-2.5 py-1 border rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
              activeSimulation === "10x_traffic"
                ? "bg-amber-600 text-white border-amber-500 animate-pulse"
                : "bg-amber-600/30 hover:bg-amber-600/50 text-amber-300 border-amber-600/60"
            }`}
          >
            <Zap className="w-3 h-3 text-amber-400" /> 10x Load
          </button>

          <button
            onClick={handleSimulateOutage}
            className={`px-2.5 py-1 border rounded text-[11px] font-medium flex items-center gap-1 transition-colors ${
              activeSimulation === "regional_outage"
                ? "bg-rose-600 text-white border-rose-500 animate-pulse"
                : "bg-rose-600/30 hover:bg-rose-600/50 text-rose-300 border-rose-600/60"
            }`}
          >
            <AlertTriangle className="w-3 h-3 text-rose-400" /> Outage Failover
          </button>

          <button
            onClick={handleSubmitArchitecture}
            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shadow-sm cursor-pointer"
          >
            <Send className="w-3 h-3" /> Submit
          </button>
        </div>
      </div>

      {/* Mobile Tools Drawer Sheet (< md) */}
      {isMobileToolsOpen && (
        <div className="md:hidden bg-slate-900 border-b border-slate-800 p-3 space-y-2.5 animate-in slide-in-from-top-2 duration-150 z-20">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <span>Canvas Actions &amp; Stress Tests</span>
            <button
              onClick={() => setIsMobileToolsOpen(false)}
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              onClick={() => {
                handleSaveDiagram();
                setIsMobileToolsOpen(false);
              }}
              className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-2"
            >
              <Save className="w-3.5 h-3.5 text-emerald-400" />
              <span>{saveSuccess ? "Saved!" : "Save Diagram"}</span>
            </button>

            <button
              onClick={() => {
                handleLoadExample();
                setIsMobileToolsOpen(false);
              }}
              className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              <span>Load Template</span>
            </button>

            <button
              onClick={() => {
                handleResetDiagram();
                setIsMobileToolsOpen(false);
              }}
              className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-rose-300 flex items-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5 text-rose-400" />
              <span>Clear Canvas</span>
            </button>

            <button
              onClick={() => {
                handleExportJSON();
                setIsMobileToolsOpen(false);
              }}
              className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5 text-sky-400" />
              <span>Export JSON</span>
            </button>

            <button
              onClick={() => {
                setIsCustomModalOpen(true);
                setIsMobileToolsOpen(false);
              }}
              className="p-2 rounded-xl bg-purple-950/70 border border-purple-800 text-purple-200 flex items-center gap-2 col-span-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
              <span>+ Add Custom Component</span>
            </button>

            <button
              onClick={() => {
                handleSimulate10x();
                setIsMobileToolsOpen(false);
              }}
              className="p-2 rounded-xl bg-amber-950/60 border border-amber-600/60 text-amber-300 flex items-center gap-2"
            >
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>10x Load Surge</span>
            </button>

            <button
              onClick={() => {
                handleSimulateOutage();
                setIsMobileToolsOpen(false);
              }}
              className="p-2 rounded-xl bg-rose-950/60 border border-rose-600/60 text-rose-300 flex items-center gap-2"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>Failover Test</span>
            </button>
          </div>
        </div>
      )}

      {/* Floating Selection Action Pill (Mobile & Desktop contextual dock) */}
      {selectedNodeId && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-indigo-500/50 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150">
          <button
            type="button"
            onClick={() => setConnectSourceId(selectedNodeId === connectSourceId ? null : selectedNodeId)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              connectSourceId === selectedNodeId
                ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/40"
                : "bg-slate-800 text-indigo-300 hover:text-white"
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{connectSourceId === selectedNodeId ? "Tap target node..." : "Connect"}</span>
          </button>

          <button
            type="button"
            onClick={handleDeleteSelected}
            className="px-3 py-1.5 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-800/80 text-rose-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedNodeId(null);
              setConnectSourceId(null);
            }}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Deselect"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Complete Component Catalog Modal/Dropdown */}
      {isCatalogOpen && (
        <div className="absolute top-12 sm:top-14 left-2 right-2 sm:left-4 sm:right-auto z-30 w-auto sm:max-w-2xl bg-slate-900/95 backdrop-blur-xl border border-slate-700 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-3 animate-in fade-in zoom-in-95 max-h-[75vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Box className="w-4 h-4 text-indigo-400" />
                <span>Architecture Component Palette</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Click any component to instantly add it to your whiteboard canvas.
              </p>
            </div>
            <button
              onClick={() => { setIsCatalogOpen(false); setCatalogSearch(""); }}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search components (e.g. Postgres, Kafka, Redis, API Gateway)..."
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-4">
            {categories.map((cat) => {
              const filtered = ALL_COMPONENTS.filter(
                (c) =>
                  c.category === cat &&
                  (!catalogSearch.trim() ||
                    c.label.toLowerCase().includes(catalogSearch.toLowerCase()) ||
                    c.type.toLowerCase().includes(catalogSearch.toLowerCase()))
              );
              if (filtered.length === 0) return null;
              return (
                <div key={cat} className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{cat}</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {filtered.map((comp) => (
                      <button
                        key={comp.label}
                        onClick={() => { handleAddPreset(comp); setCatalogSearch(""); }}
                        className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-indigo-950/50 border border-slate-800 hover:border-indigo-600 text-left transition-all group flex items-start gap-2 cursor-pointer"
                      >
                        <div className="p-1 rounded bg-slate-900 border border-slate-800 group-hover:border-indigo-500/50">
                          {getNodeIcon(comp.type)}
                        </div>
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-semibold text-slate-200 group-hover:text-white truncate">
                            {comp.label}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {comp.type}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Component Creation Modal */}
      {isCustomModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-purple-400" />
                <span>Add Custom Architecture Component</span>
              </h3>
              <button
                onClick={() => setIsCustomModalOpen(false)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCustomNode} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">Component Name / Service Role</label>
                <input
                  type="text"
                  placeholder="e.g. Stripe Payment Webhook, Vector DB (Milvus), Flink Stream Engine"
                  value={customLabel}
                  onChange={(e) => setCustomLabel(e.target.value)}
                  autoFocus
                  required
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300">Component Classification</label>
                <select
                  value={customType}
                  onChange={(e) => setCustomType(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="service">Microservice / Backend Worker</option>
                  <option value="database">Database / Persistent Store</option>
                  <option value="cache">Cache / In-Memory Store</option>
                  <option value="queue">Queue / Event Streaming</option>
                  <option value="load_balancer">Load Balancer / Proxy</option>
                  <option value="gateway">API Gateway / Ingress</option>
                  <option value="storage">Object / Blob Storage</option>
                  <option value="cdn">CDN / Edge Network</option>
                  <option value="security">Security / WAF / Secrets</option>
                  <option value="search">Search Engine / Index</option>
                  <option value="serverless">Serverless Function</option>
                  <option value="custom">Generic Custom Component</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCustomModalOpen(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!customLabel.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                >
                  Add Component to Canvas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Simulation Alert Banner */}
      {simulationAlert && (
        <div className={`px-4 py-2 text-xs font-semibold flex items-center justify-between ${activeSimulation === "10x_traffic" ? "bg-amber-950/80 border-b border-amber-800 text-amber-200" : "bg-rose-950/80 border-b border-rose-800 text-rose-200"}`}>
          <span>{simulationAlert}</span>
          <button onClick={() => { setSimulationAlert(null); setActiveSimulation(null); }} className="text-slate-400 hover:text-slate-200 font-bold ml-4">✕</button>
        </div>
      )}

      {/* Connection Mode Active Prompt */}
      {connectSourceId && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-full bg-indigo-950/95 border border-indigo-500 text-indigo-200 text-xs font-semibold backdrop-blur-md shadow-2xl flex items-center gap-2 animate-pulse">
          <Link2 className="w-3.5 h-3.5 text-indigo-400" />
          <span>Tap target component to complete connection</span>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setConnectSourceId(null); }}
            className="ml-1 text-[11px] underline text-indigo-300 hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Floating Zoom Controls */}
      <div className="absolute bottom-4 right-4 z-20 flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800 shadow-xl backdrop-blur-md text-xs">
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setZoomLevel(z => Math.max(0.6, Math.round((z - 0.15) * 100) / 100)); }}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors font-bold"
          title="Zoom Out"
        >
          -
        </button>
        <span className="font-mono text-[11px] text-slate-400 px-1 min-w-[36px] text-center">
          {Math.round(zoomLevel * 100)}%
        </span>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setZoomLevel(z => Math.min(1.6, Math.round((z + 0.15) * 100) / 100)); }}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors font-bold"
          title="Zoom In"
        >
          +
        </button>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setZoomLevel(1); }}
          className="px-1.5 py-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 text-[10px] font-mono transition-colors"
          title="Reset Zoom"
        >
          Fit
        </button>
      </div>

      {/* Interactive System Design Diagram Canvas */}
      <div
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={() => { setSelectedNodeId(null); setConnectSourceId(null); setIsCatalogOpen(false); }}
        className="relative flex-1 min-h-[220px] bg-slate-950 p-6 overflow-auto bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] select-none touch-none"
      >
        <div
          style={{
            transform: `scale(${zoomLevel})`,
            transformOrigin: "top left",
            minWidth: "1200px",
            minHeight: "800px",
            position: "relative",
          }}
        >
        {/* Clean Canvas Empty State */}
        {nodes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 space-y-3 z-0 pointer-events-none">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-indigo-400">
              <Layers className="w-6 h-6 stroke-[1.5]" />
            </div>
            <div className="text-center space-y-1">
              <p className="text-xs font-bold text-slate-300">Clean Whiteboard Canvas</p>
              <p className="text-[11px] text-slate-500 max-w-sm px-4">
                Add services, databases, queues, and caches from the toolbar to design your distributed system, or load the example template.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-1 pointer-events-auto">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setIsCatalogOpen(true); }}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                + Add Component
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleLoadExample(); }}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                Load Example Template
              </button>
            </div>
          </div>
        )}
        {/* Render Connected Edges (SVG overlay) */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-0">
          {edges.map((edge) => {
            const src = nodes.find(n => n.id === edge.source);
            const tgt = nodes.find(n => n.id === edge.target);
            if (!src || !tgt) return null;

            const x1 = src.x + 95;
            const y1 = src.y + 35;
            const x2 = tgt.x + 95;
            const y2 = tgt.y + 35;

            return (
              <g key={edge.id}>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={activeSimulation === "10x_traffic" ? "#f59e0b" : "#475569"}
                  strokeWidth="2"
                  strokeDasharray={edge.protocol === "pubsub" ? "4 4" : undefined}
                />
                <circle cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r="3" fill="#60a5fa" />
              </g>
            );
          })}
        </svg>

        {/* Render Architecture Nodes */}
        {nodes.map((node) => {
          const isSelected = selectedNodeId === node.id;
          const isConnectSource = connectSourceId === node.id;
          const isSimTarget =
            (activeSimulation === "10x_traffic" && (node.type === "cache" || node.type === "database")) ||
            (activeSimulation === "regional_outage" && node.type === "database");

          return (
            <div
              key={node.id}
              onPointerDown={(e) => handlePointerDownOnNode(e, node.id)}
              style={{
                position: "absolute",
                left: `${node.x}px`,
                top: `${node.y}px`,
                width: "190px",
                touchAction: "none",
              }}
              className={`z-10 p-3 rounded-2xl cursor-grab active:cursor-grabbing transition-shadow border shadow-xl ${
                isConnectSource
                  ? "bg-indigo-900 border-indigo-400 ring-2 ring-indigo-400 animate-pulse"
                  : isSimTarget
                  ? "bg-amber-950/90 border-amber-500 ring-2 ring-amber-500/50"
                  : isSelected
                  ? "bg-slate-800 border-indigo-500 ring-2 ring-indigo-500/40 shadow-indigo-500/10"
                  : "bg-slate-900/90 hover:bg-slate-800/90 border-slate-700/80"
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5">
                  {getNodeIcon(node.type)}
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                    {node.type.replace("_", " ")}
                  </span>
                </div>
                {isSelected && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSelected();
                    }}
                    className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                    title="Delete node"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <input
                type="text"
                value={node.label}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => handleUpdateLabel(node.id, e.target.value)}
                className="w-full bg-transparent text-xs font-semibold text-slate-100 leading-snug border-b border-transparent hover:border-slate-600 focus:border-indigo-500 focus:outline-none"
                title="Click to edit component name"
              />
            </div>
          );
        })}
        </div>
      </div>
    </div>
  );
};
