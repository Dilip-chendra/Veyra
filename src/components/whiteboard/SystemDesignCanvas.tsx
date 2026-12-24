"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { WhiteboardNode, WhiteboardEdge, WhiteboardGraph } from "@/types";
import type { SystemDesignProblemSpec } from "@/lib/services/interviewRoundService";
import {
  analyzeSystemDesignTopology,
  type TopologyAnalysisResult,
} from "@/lib/services/systemDesignTopologyService";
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
  Undo2,
  Redo2,
  Settings2,
} from "lucide-react";

export interface SystemDesignContextUpdatePayload {
  graph: WhiteboardGraph;
  action: "edit" | "simulate_10x" | "simulate_outage" | "submit" | "reset";
  analysis: TopologyAnalysisResult;
}

interface SystemDesignCanvasProps {
  onArchitectureSubmitted?: (graph: WhiteboardGraph) => void;
  onSimulationTriggered?: (scenario: "10x_traffic" | "regional_outage") => void;
  onGraphChange?: (graph: WhiteboardGraph) => void;
  onCanvasContextUpdate?: (ctx: SystemDesignContextUpdatePayload) => void;
  onRequestNewProblem?: () => void;
  isGenerating?: boolean;
  generationError?: string | null;
  problem?: SystemDesignProblemSpec | null;
  initialGraph?: WhiteboardGraph | null;
  storageScopeId?: string;
  supervisedMode?: boolean;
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
  onCanvasContextUpdate,
  onRequestNewProblem,
  isGenerating = false,
  generationError = null,
  problem = null,
  initialGraph = null,
  storageScopeId,
  supervisedMode = false,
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
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState<boolean>(false);
  const [confirmingClear, setConfirmingClear] = useState<boolean>(false);
  const [submittedNotice, setSubmittedNotice] = useState<boolean>(false);
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [activeSimulation, setActiveSimulation] = useState<string | null>(null);
  const [simulationAlert, setSimulationAlert] = useState<string | null>(null);
  const [simulationHighlightIds, setSimulationHighlightIds] = useState<{ nodes: string[]; edges: string[] }>({
    nodes: [],
    edges: [],
  });
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [customLabel, setCustomLabel] = useState("");
  const [customType, setCustomType] = useState<WhiteboardNode["type"]>("service");
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [isMobileToolsOpen, setIsMobileToolsOpen] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState("");
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [historyState, setHistoryState] = useState<{ canUndo: boolean; canRedo: boolean }>({
    canUndo: false,
    canRedo: false,
  });

  // Dragging, panning & history state
  const draggingNodeRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    nodeStartX: number;
    nodeStartY: number;
    moved: boolean;
  } | null>(null);
  const panningRef = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const seqRef = useRef<number>(1);
  const undoStackRef = useRef<WhiteboardGraph[]>([]);
  const redoStackRef = useRef<WhiteboardGraph[]>([]);

  const pushHistorySnapshot = useCallback((curNodes: WhiteboardNode[], curEdges: WhiteboardEdge[]) => {
    undoStackRef.current = [...undoStackRef.current.slice(-24), { nodes: curNodes, edges: curEdges }];
    redoStackRef.current = [];
    setHistoryState({ canUndo: true, canRedo: false });
  }, []);

  const handleUndo = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push({ nodes, edges });
    setNodes(prev.nodes);
    setEdges(prev.edges);
    setHistoryState({
      canUndo: undoStackRef.current.length > 0,
      canRedo: redoStackRef.current.length > 0,
    });
  }, [nodes, edges]);

  const handleRedo = useCallback(() => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push({ nodes, edges });
    setNodes(next.nodes);
    setEdges(next.edges);
    setHistoryState({
      canUndo: undoStackRef.current.length > 0,
      canRedo: redoStackRef.current.length > 0,
    });
  }, [nodes, edges]);

  // Restore saved diagram once per session key (DB initialGraph takes precedence, else scoped localStorage)
  const didRestoreScopeRef = useRef<string | null>(null);
  useEffect(() => {
    if (didRestoreScopeRef.current === scopedStorageKey) {
      return;
    }
    didRestoreScopeRef.current = scopedStorageKey;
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
    const simMode =
      activeSimulation === "10x_traffic"
        ? "10x_load"
        : activeSimulation === "regional_outage"
          ? "outage_failover"
          : "baseline";
    try {
      localStorage.setItem(scopedStorageKey, JSON.stringify({ nodes, edges }));
    } catch {}
    onGraphChange?.({ nodes, edges, lastSimulation: simMode });
    if (onCanvasContextUpdate) {
      const analysis = analyzeSystemDesignTopology(nodes, edges, simMode);
      onCanvasContextUpdate({
        graph: { nodes, edges, lastSimulation: simMode },
        action: "edit",
        analysis,
      });
    }
  }, [nodes, edges, scopedStorageKey, onGraphChange, onCanvasContextUpdate, activeSimulation]);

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
    if (supervisedMode) return;
    pushHistorySnapshot(nodes, edges);
    setNodes(EXAMPLE_NODES);
    setEdges(EXAMPLE_EDGES);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectSourceId(null);
  };

  const handleResetDiagram = () => {
    pushHistorySnapshot(nodes, edges);
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setConnectSourceId(null);
    setActiveSimulation(null);
    setSimulationAlert(null);
    setSimulationHighlightIds({ nodes: [], edges: [] });
    setConfirmingClear(false);
    setSubmittedNotice(false);
    try {
      localStorage.removeItem(scopedStorageKey);
    } catch {}
    if (onCanvasContextUpdate) {
      const emptyAnalysis = analyzeSystemDesignTopology([], [], "baseline");
      onCanvasContextUpdate({
        graph: { nodes: [], edges: [], lastSimulation: "baseline" },
        action: "reset",
        analysis: emptyAnalysis,
      });
    }
  };

  // Compute visible viewport-centered placement avoiding overlaps with existing nodes
  const computeVisibleSpawnCoords = useCallback(
    (existingNodes: WhiteboardNode[]): { x: number; y: number } => {
      const el = canvasRef.current;
      const zoom = zoomLevel || 1;
      const vw = el?.clientWidth || 640;
      const vh = el?.clientHeight || 280;
      const sl = el?.scrollLeft || 0;
      const st = el?.scrollTop || 0;

      // Center of currently visible scroll viewport in unscaled canvas coordinates
      const baseX = Math.max(24, Math.round((sl + vw / 2) / zoom - 95));
      const baseY = Math.max(20, Math.round((st + Math.min(vh, 360) / 2) / zoom - 44));

      const overlaps = (cx: number, cy: number) =>
        existingNodes.some((n) => Math.abs(n.x - cx) < 170 && Math.abs(n.y - cy) < 88);

      if (!overlaps(baseX, baseY)) {
        return { x: baseX, y: baseY };
      }

      // Spiral outward in small viewport-friendly steps
      const offsets = [
        [205, 0], [-205, 0], [0, 96], [205, 96], [-205, 96], [0, -96],
        [410, 0], [205, -96], [0, 192], [205, 192], [410, 96],
      ];
      for (const [dx, dy] of offsets) {
        const cx = Math.max(20, baseX + dx);
        const cy = Math.max(20, baseY + dy);
        if (!overlaps(cx, cy)) return { x: cx, y: cy };
      }

      return {
        x: baseX + ((existingNodes.length % 4) * 32),
        y: baseY + ((existingNodes.length % 4) * 28),
      };
    },
    [zoomLevel]
  );

  const handleFitToScreen = useCallback(() => {
    const el = canvasRef.current;
    if (!el) return;
    if (nodes.length === 0) {
      setZoomLevel(1);
      el.scrollTo({ left: 0, top: 0, behavior: "smooth" });
      return;
    }
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y));
    const maxX = Math.max(...nodes.map((n) => n.x + 190));
    const maxY = Math.max(...nodes.map((n) => n.y + 84));
    const contentW = Math.max(220, maxX - minX + 64);
    const contentH = Math.max(140, maxY - minY + 64);
    const scaleX = el.clientWidth / contentW;
    const scaleY = el.clientHeight / contentH;
    const nextZoom = Math.min(1.15, Math.max(0.55, Math.round(Math.min(scaleX, scaleY) * 100) / 100));
    setZoomLevel(nextZoom);
    requestAnimationFrame(() => {
      if (!canvasRef.current) return;
      canvasRef.current.scrollTo({
        left: Math.max(0, Math.round((minX - 24) * nextZoom)),
        top: Math.max(0, Math.round((minY - 24) * nextZoom)),
        behavior: "smooth",
      });
    });
  }, [nodes]);

  // Node Drag & Edge Connect Handlers (Supports Mouse, Pen and Touch)
  const handlePointerDownOnNode = (e: React.PointerEvent, id: string) => {
    e.stopPropagation();
    setSelectedEdgeId(null);
    setSelectedNodeId(id);

    // If in connecting mode, connect to target
    if (connectSourceId && connectSourceId !== id) {
      const exists = edges.some(
        (edge) =>
          (edge.source === connectSourceId && edge.target === id) ||
          (edge.source === id && edge.target === connectSourceId)
      );
      if (!exists) {
        pushHistorySnapshot(nodes, edges);
        const edgeId = `edge_${Date.now()}_${seqRef.current++}`;
        const newEdge: WhiteboardEdge = {
          id: edgeId,
          source: connectSourceId,
          target: id,
          protocol: "https",
          label: "HTTPS / RPC",
        };
        setEdges((prev) => [...prev, newEdge]);
      }
      setConnectSourceId(null);
      return;
    }

    const node = nodes.find((n) => n.id === id);
    if (!node) return;

    draggingNodeRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      nodeStartX: node.x,
      nodeStartY: node.y,
      moved: false,
    };

    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handlePointerDownOnCanvas = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canvasRef.current) return;
    if (e.target === e.currentTarget || (e.target as HTMLElement)?.dataset?.canvasBg === "true") {
      panningRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: canvasRef.current.scrollLeft,
        scrollTop: canvasRef.current.scrollTop,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (panningRef.current && canvasRef.current) {
      const dx = e.clientX - panningRef.current.startX;
      const dy = e.clientY - panningRef.current.startY;
      canvasRef.current.scrollLeft = panningRef.current.scrollLeft - dx;
      canvasRef.current.scrollTop = panningRef.current.scrollTop - dy;
      return;
    }
    if (!draggingNodeRef.current) return;
    const { id, startX, startY, nodeStartX, nodeStartY, moved } = draggingNodeRef.current;
    const zoom = zoomLevel || 1;
    const dx = (e.clientX - startX) / zoom;
    const dy = (e.clientY - startY) / zoom;
    if (!moved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) {
      draggingNodeRef.current.moved = true;
      pushHistorySnapshot(nodes, edges);
    }

    setNodes((prev) =>
      prev.map((n) =>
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
    draggingNodeRef.current = null;
    panningRef.current = null;
  };

  const handleAddPreset = (preset: ComponentPreset) => {
    pushHistorySnapshot(nodes, edges);
    const newId = `node_${Date.now()}_${seqRef.current++}`;
    setNodes((prev) => {
      const pos = computeVisibleSpawnCoords(prev);
      return [
        ...prev,
        {
          id: newId,
          type: preset.type,
          label: preset.label,
          x: pos.x,
          y: pos.y,
          config: { replicas: preset.type === "client" ? 1 : 2 },
        },
      ];
    });
    setSelectedNodeId(newId);
    setSelectedEdgeId(null);
    setIsCatalogOpen(false);
    setSubmittedNotice(false);
  };

  const handleAddCustomNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLabel.trim()) return;

    pushHistorySnapshot(nodes, edges);
    const newId = `node_${Date.now()}_${seqRef.current++}`;
    const trimmedLabel = customLabel.trim();
    setNodes((prev) => {
      const pos = computeVisibleSpawnCoords(prev);
      return [
        ...prev,
        {
          id: newId,
          type: customType,
          label: trimmedLabel,
          x: pos.x,
          y: pos.y,
          config: { replicas: 1 },
        },
      ];
    });
    setSelectedNodeId(newId);
    setSelectedEdgeId(null);
    setCustomLabel("");
    setIsCustomModalOpen(false);
    setSubmittedNotice(false);
  };

  const handleDeleteSelected = () => {
    if (selectedEdgeId) {
      pushHistorySnapshot(nodes, edges);
      setEdges((prev) => prev.filter((e) => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
      return;
    }
    if (!selectedNodeId) return;
    pushHistorySnapshot(nodes, edges);
    setNodes((prev) => prev.filter((n) => n.id !== selectedNodeId));
    setEdges((prev) => prev.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
    setSelectedNodeId(null);
    setIsConfigOpen(false);
    setConnectSourceId(null);
  };

  const handleUpdateLabel = (id: string, newLabel: string) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, label: newLabel } : n)));
  };

  const handleUpdateNodeConfig = (id: string, patch: Record<string, any>) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, config: { ...(n.config || {}), ...patch } } : n))
    );
  };

  const handleSimulate10x = () => {
    setActiveSimulation("10x_traffic");
    const analysis = analyzeSystemDesignTopology(nodes, edges, "10x_load");
    const firstIssue = analysis.bottlenecks[0];
    const summaryPrefix = `[10x LOAD SIMULATION · Est. ceiling ~${analysis.estimatedCapacityRps.toLocaleString()} RPS]`;
    const alertText = firstIssue
      ? `${summaryPrefix} ${firstIssue.title}: ${firstIssue.detail}`
      : `${summaryPrefix} Topology (${analysis.nodeCount} components, ${analysis.edgeCount} flows) includes load balancing & caching protections.`;
    setSimulationAlert(alertText);
    setSimulationHighlightIds({
      nodes: Array.from(new Set(analysis.bottlenecks.flatMap((b) => b.affectedNodeIds))),
      edges: Array.from(new Set(analysis.bottlenecks.flatMap((b) => b.affectedEdgeIds))),
    });
    if (onCanvasContextUpdate) {
      onCanvasContextUpdate({
        graph: { nodes, edges, lastSimulation: "10x_load" },
        action: "simulate_10x",
        analysis,
      });
    }
    if (onSimulationTriggered) {
      onSimulationTriggered("10x_traffic");
    }
  };

  const handleSimulateOutage = () => {
    setActiveSimulation("regional_outage");
    const analysis = analyzeSystemDesignTopology(nodes, edges, "outage_failover");
    const firstIssue = analysis.bottlenecks[0];
    const summaryPrefix = `[OUTAGE FAILOVER SIMULATION]`;
    const alertText = firstIssue
      ? `${summaryPrefix} ${firstIssue.title}: ${firstIssue.detail}`
      : `${summaryPrefix} Graph (${analysis.nodeCount} nodes) shows redundant DB/compute posture with zero obvious single-node chokes.`;
    setSimulationAlert(alertText);
    setSimulationHighlightIds({
      nodes: Array.from(new Set(analysis.bottlenecks.flatMap((b) => b.affectedNodeIds))),
      edges: Array.from(new Set(analysis.bottlenecks.flatMap((b) => b.affectedEdgeIds))),
    });
    if (onCanvasContextUpdate) {
      onCanvasContextUpdate({
        graph: { nodes, edges, lastSimulation: "outage_failover" },
        action: "simulate_outage",
        analysis,
      });
    }
    if (onSimulationTriggered) {
      onSimulationTriggered("regional_outage");
    }
  };

  const handleSubmitArchitecture = () => {
    const simMode =
      activeSimulation === "10x_traffic"
        ? "10x_load"
        : activeSimulation === "regional_outage"
          ? "outage_failover"
          : "baseline";
    const graphPayload: WhiteboardGraph = { nodes, edges, lastSimulation: simMode };
    setSubmittedNotice(true);
    if (onCanvasContextUpdate) {
      const analysis = analyzeSystemDesignTopology(nodes, edges, simMode);
      onCanvasContextUpdate({
        graph: graphPayload,
        action: "submit",
        analysis,
      });
    }
    if (onArchitectureSubmitted) {
      onArchitectureSubmitted(graphPayload);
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
            <div className="mt-1.5 space-y-1.5 max-h-24 sm:max-h-28 overflow-y-auto pr-1 select-text">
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
          {selectedNodeId && nodes.some((n) => n.id === selectedNodeId) && (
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
            type="button"
            onClick={handleUndo}
            disabled={!historyState.canUndo}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300 rounded text-[11px] border border-slate-700 transition-colors cursor-pointer"
            title="Undo last diagram change"
          >
            <Undo2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={handleRedo}
            disabled={!historyState.canRedo}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300 rounded text-[11px] border border-slate-700 transition-colors cursor-pointer"
            title="Redo diagram change"
          >
            <Redo2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={handleSaveDiagram}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px] font-medium flex items-center gap-1 transition-colors border border-slate-700 cursor-pointer"
          >
            <Save className="w-3 h-3 text-emerald-400" />
            <span>{saveSuccess ? "Saved!" : "Save"}</span>
          </button>

          {!supervisedMode && (
            <button
              type="button"
              onClick={handleLoadExample}
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded text-[11px] font-medium flex items-center gap-1 border border-slate-700 transition-colors cursor-pointer"
              title="Load sample architecture template"
            >
              <Sparkles className="w-3 h-3 text-indigo-400" />
              <span>Example</span>
            </button>
          )}

          {confirmingClear ? (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-rose-950/80 border border-rose-500/50 text-[10px]">
              <button
                type="button"
                onClick={handleResetDiagram}
                className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmingClear(false)}
                className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => (nodes.length > 0 ? setConfirmingClear(true) : handleResetDiagram())}
              className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 rounded text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
              title="Clear canvas"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}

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
            type="button"
            onClick={handleSubmitArchitecture}
            className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shadow-sm cursor-pointer"
          >
            <Send className="w-3 h-3" /> {submittedNotice ? "Submitted" : "Submit"}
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

            {!supervisedMode && (
              <button
                type="button"
                onClick={() => {
                  handleLoadExample();
                  setIsMobileToolsOpen(false);
                }}
                className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 flex items-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>Load Template</span>
              </button>
            )}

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

      {/* Floating Zoom & Fit Controls */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800 shadow-xl backdrop-blur-md text-xs">
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setZoomLevel((z) => Math.max(0.55, Math.round((z - 0.15) * 100) / 100)); }}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors font-bold cursor-pointer"
          title="Zoom Out"
        >
          -
        </button>
        <span className="font-mono text-[11px] text-slate-400 px-1 min-w-[36px] text-center">
          {Math.round(zoomLevel * 100)}%
        </span>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setZoomLevel((z) => Math.min(1.6, Math.round((z + 0.15) * 100) / 100)); }}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors font-bold cursor-pointer"
          title="Zoom In"
        >
          +
        </button>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); handleFitToScreen(); }}
          className="px-1.5 py-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 text-[10px] font-mono transition-colors cursor-pointer"
          title="Fit architecture diagram into view"
        >
          Fit
        </button>
      </div>

      {/* Selected Node Configuration / Connection Editor Drawer (single unified bar, non-overlapping with Fit control) */}
      {(() => {
        const selNode = selectedNodeId ? nodes.find((n) => n.id === selectedNodeId) || null : null;
        const selEdge = selectedEdgeId ? edges.find((ed) => ed.id === selectedEdgeId) || null : null;
        if (!selNode && !selEdge) return null;
        return (
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex absolute bottom-3 left-3 z-20 items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-2xl bg-slate-900/95 border border-slate-700/90 backdrop-blur-md shadow-2xl text-[11px] sm:text-xs max-w-[calc(100%-156px)] flex-wrap"
        >
          {selNode && (
              <>
                <button
                  type="button"
                  onClick={() => setConnectSourceId(selectedNodeId === connectSourceId ? null : selectedNodeId)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                    connectSourceId === selectedNodeId
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-800 hover:bg-slate-700 text-indigo-300"
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{connectSourceId === selectedNodeId ? "Tap Target..." : "Connect"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfigOpen((v) => !v)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  title="Edit component capacity & replicas"
                >
                  <Settings2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Replicas: {selNode.config?.replicas || 1}</span>
                </button>
                {isConfigOpen && (
                  <div className="flex items-center gap-2 bg-slate-950/90 border border-slate-800 rounded-xl px-2 py-1 text-[11px]">
                    <label className="flex items-center gap-1 text-slate-400">
                      <span>Replicas</span>
                      <input
                        type="number"
                        min={1}
                        max={64}
                        value={selNode.config?.replicas ?? 1}
                        onChange={(e) =>
                          handleUpdateNodeConfig(selNode.id, {
                            replicas: Math.max(1, Number(e.target.value || 1)),
                          })
                        }
                        className="w-12 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white text-center"
                      />
                    </label>
                    <label className="flex items-center gap-1 text-slate-400">
                      <span>RPS</span>
                      <input
                        type="number"
                        min={100}
                        step={500}
                        placeholder="auto"
                        value={selNode.config?.capacityRps ?? ""}
                        onChange={(e) =>
                          handleUpdateNodeConfig(selNode.id, {
                            capacityRps: e.target.value ? Number(e.target.value) : undefined,
                          })
                        }
                        className="w-16 bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-white text-center"
                      />
                    </label>
                  </div>
                )}
              </>
          )}

          {selEdge && (
              <div className="flex items-center gap-1.5 text-[11px]">
                <select
                  value={selEdge.protocol}
                  onChange={(e) =>
                    setEdges((prev) =>
                      prev.map((ed) =>
                        ed.id === selEdge.id ? { ...ed, protocol: e.target.value as any } : ed
                      )
                    )
                  }
                  className="bg-slate-800 border border-slate-700 rounded px-1.5 py-1 text-slate-200"
                >
                  <option value="https">HTTPS</option>
                  <option value="grpc">gRPC</option>
                  <option value="sql">SQL</option>
                  <option value="pubsub">Pub/Sub</option>
                  <option value="tcp">TCP</option>
                </select>
                <input
                  type="text"
                  value={selEdge.label || ""}
                  placeholder="Edge label"
                  onChange={(e) =>
                    setEdges((prev) =>
                      prev.map((ed) => (ed.id === selEdge.id ? { ...ed, label: e.target.value } : ed))
                    )
                  }
                  className="w-28 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-slate-200"
                />
              </div>
          )}

          <button
            type="button"
            onClick={handleDeleteSelected}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/90 hover:bg-rose-900 border border-rose-800 text-rose-200 font-semibold transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove</span>
          </button>
          <button
            type="button"
            onClick={() => { setSelectedNodeId(null); setSelectedEdgeId(null); setConnectSourceId(null); setIsConfigOpen(false); }}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
            title="Deselect"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        );
      })()}

      {/* Interactive System Design Diagram Canvas */}
      <div
        ref={canvasRef}
        data-canvas-bg="true"
        onPointerDown={handlePointerDownOnCanvas}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onClick={() => { setSelectedNodeId(null); setSelectedEdgeId(null); setIsConfigOpen(false); setConnectSourceId(null); setIsCatalogOpen(false); }}
        className="relative flex-1 min-h-[220px] bg-slate-950 overflow-auto bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] select-none touch-none cursor-grab active:cursor-grabbing"
      >
        {/* Sticky Empty State centered within visible viewport */}
        {nodes.length === 0 && (
          <div className="sticky left-0 top-0 h-full w-full flex flex-col items-center justify-center text-slate-500 space-y-2.5 z-10 pointer-events-none px-4 py-4">
            <div className="w-10 h-10 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-indigo-400">
              <Layers className="w-5 h-5 stroke-[1.5]" />
            </div>
            <div className="text-center space-y-1">
              <p className="text-xs font-bold text-slate-300">Clean Whiteboard Canvas</p>
              <p className="text-[11px] text-slate-500 max-w-sm">
                Add services, databases, queues, and caches from the toolbar to design your distributed system.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-0.5 pointer-events-auto">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setIsCatalogOpen(true); }}
                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/20 cursor-pointer"
              >
                + Add Component
              </button>
              {!supervisedMode && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleLoadExample(); }}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                >
                  Load Example Template
                </button>
              )}
            </div>
          </div>
        )}
        <div
          data-canvas-bg="true"
          style={{
            transform: `scale(${zoomLevel})`,
            transformOrigin: "top left",
            minWidth: "1600px",
            minHeight: "1000px",
            position: nodes.length === 0 ? "absolute" : "relative",
            inset: nodes.length === 0 ? 0 : undefined,
          }}
        >
        {/* Render Connected Edges (interactive SVG overlay with protocol & label badges) */}
        <svg className="absolute inset-0 w-full h-full z-0" style={{ pointerEvents: "none" }}>
          {edges.map((edge) => {
            const src = nodes.find((n) => n.id === edge.source);
            const tgt = nodes.find((n) => n.id === edge.target);
            if (!src || !tgt) return null;

            const x1 = src.x + 95;
            const y1 = src.y + 38;
            const x2 = tgt.x + 95;
            const y2 = tgt.y + 38;
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            const isEdgeSelected = selectedEdgeId === edge.id;
            const isEdgeAlert = simulationHighlightIds.edges.includes(edge.id);

            return (
              <g
                key={edge.id}
                style={{ pointerEvents: "visibleStroke", cursor: "pointer" }}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNodeId(null);
                  setSelectedEdgeId(edge.id);
                }}
              >
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="transparent"
                  strokeWidth="12"
                />
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={
                    isEdgeSelected
                      ? "#818cf8"
                      : isEdgeAlert
                        ? "#f59e0b"
                        : "#475569"
                  }
                  strokeWidth={isEdgeSelected ? "3" : "2"}
                  strokeDasharray={edge.protocol === "pubsub" ? "5 4" : undefined}
                />
                <circle cx={mx} cy={my} r={isEdgeSelected ? "5" : "3.5"} fill={isEdgeSelected ? "#a5b4fc" : "#60a5fa"} />
                {edge.label && (
                  <text
                    x={mx}
                    y={my - 7}
                    textAnchor="middle"
                    fill={isEdgeSelected ? "#c7d2fe" : "#94a3b8"}
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {edge.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Render Architecture Nodes */}
        {nodes.map((node) => {
          const isSelected = selectedNodeId === node.id;
          const isConnectSource = connectSourceId === node.id;
          const isSimTarget =
            Boolean(activeSimulation) &&
            (simulationHighlightIds.nodes.includes(node.id) ||
              (simulationHighlightIds.nodes.length === 0 &&
                ((activeSimulation === "10x_traffic" && (node.type === "cache" || node.type === "database")) ||
                  (activeSimulation === "regional_outage" && node.type === "database"))));

          return (
            <div
              key={node.id}
              data-canvas-node="true"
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
                <div className="flex items-center gap-1.5 min-w-0">
                  {getNodeIcon(node.type)}
                  <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider truncate">
                    {node.type.replace("_", " ")}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {(node.config?.replicas ?? 1) > 1 && (
                    <span className="px-1 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-[9px] font-mono text-indigo-300">
                      x{node.config?.replicas}
                    </span>
                  )}
                  {isSelected && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSelected();
                      }}
                      className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                      title="Delete node"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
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
