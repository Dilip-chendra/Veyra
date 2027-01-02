"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  addEdge,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
  type NodeProps,
  type ReactFlowInstance,
  MarkerType,
  BackgroundVariant,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  WORKFORCE_COMPONENT_BY_TYPE,
  arePortsCompatible,
  type WorkforcePortType,
} from "@/lib/workforce/componentRegistry";
import type {
  WorkforceEdgeDef,
  WorkforceGraphDefinition,
  WorkforceNodeDef,
} from "@/lib/workforce/workflowValidator";
import { getCategoryAccentClass, getCategoryIcon } from "./ComponentPalette";
import { AlertTriangle, CheckCircle2, Clock, Copy, ShieldAlert, Trash2, ArrowUp, ArrowDown, Link2 } from "lucide-react";

interface ObsidianNodeData extends Record<string, unknown> {
  nodeType: string;
  label: string;
  config: Record<string, any>;
  executionStatus?: "COMPLETED" | "WAITING_FOR_APPROVAL" | "BLOCKED" | "SKIPPED" | "FAILED";
  isReplayFocused?: boolean;
  onSelectNode?: (id: string) => void;
}

const PORT_DOT_COLOR: Record<WorkforcePortType, string> = {
  request: "#38BDF8",
  text: "#94A3B8",
  json: "#B4A8FF",
  record_set: "#22D3EE",
  tool_result: "#FFE57F",
  approval_token: "#48D6A8",
  verdict: "#F472B6",
  any: "#E2E8F0",
};

const WorkforceCustomNode: React.FC<NodeProps<Node<ObsidianNodeData>>> = ({ id, data, selected }) => {
  const spec = WORKFORCE_COMPONENT_BY_TYPE.get(String(data.nodeType));
  const status = data.executionStatus;
  const replayFocused = Boolean(data.isReplayFocused);

  const ringClass = replayFocused
    ? "border-[#635BEE] ring-2 ring-[#635BEE]/45"
    : selected
      ? "border-[#635BEE] ring-1 ring-[#635BEE]/60"
      : status === "BLOCKED" || status === "FAILED"
        ? "border-[#F43F5E]/80"
        : status === "WAITING_FOR_APPROVAL"
          ? "border-[#FFE57F]/80"
          : status === "COMPLETED"
            ? "border-[#48D6A8]/60"
            : "border-[#1E293B]";

  const modelProfile = data.config?.modelProfileId ? String(data.config.modelProfileId) : null;
  const agentRole = data.config?.prompt?.agentRole ? String(data.config.prompt.agentRole) : null;
  const requiresApprovalCount = data.config?.boundary?.toolPermissions
    ? Object.values(data.config.boundary.toolPermissions).filter((v) => v === "REQUIRES_APPROVAL").length
    : 0;

  return (
    <div
      className={`min-w-[216px] max-w-[250px] rounded-xl border bg-[#111827] text-slate-100 shadow-lg transition-colors ${ringClass}`}
    >
      {/* Typed Input Handles */}
      {(spec?.inputs || []).map((port, idx) => (
        <Handle
          key={`in_${port.id}`}
          type="target"
          position={Position.Left}
          id={port.id}
          title={`Input: ${port.label} (${port.portType})`}
          style={{
            top: spec && spec.inputs.length > 1 ? `${30 + idx * 28}%` : "50%",
            width: 10,
            height: 10,
            background: PORT_DOT_COLOR[port.portType] || "#E2E8F0",
            border: "2px solid #080C18",
          }}
        />
      ))}

      <div className="px-3 py-2 border-b border-[#1E293B] bg-[#0B1020] rounded-t-xl flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {spec && (
            <span className={`p-1 rounded border shrink-0 ${getCategoryAccentClass(spec.category)}`}>
              {getCategoryIcon(spec.category)}
            </span>
          )}
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-100 truncate">{data.label || spec?.label || data.nodeType}</div>
            <div className="text-[10px] font-mono text-slate-400 truncate">{spec?.categoryLabel || data.nodeType}</div>
          </div>
        </div>
        {status === "COMPLETED" && <CheckCircle2 className="w-3.5 h-3.5 text-[#48D6A8] shrink-0" />}
        {status === "WAITING_FOR_APPROVAL" && <Clock className="w-3.5 h-3.5 text-[#FFE57F] shrink-0" />}
        {(status === "BLOCKED" || status === "FAILED") && <ShieldAlert className="w-3.5 h-3.5 text-[#F43F5E] shrink-0" />}
      </div>

      <div className="px-3 py-2 space-y-1 text-[11px]">
        {agentRole && (
          <div className="text-slate-300 truncate font-medium" title={agentRole}>
            {agentRole}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
          {modelProfile && (
            <span className="px-1.5 py-0.5 rounded bg-[#080C18] border border-[#1E293B] text-[#B4A8FF] truncate max-w-[140px]">
              {modelProfile === "deterministic-simulator" ? "Sim $0" : modelProfile.split("::")[0]}
            </span>
          )}
          {requiresApprovalCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-[#FFE57F]">
              HitL:{requiresApprovalCount}
            </span>
          )}
          {spec && (
            <span className="text-slate-500 ml-auto">#{id.slice(-4)}</span>
          )}
        </div>
      </div>

      {/* Typed Output Handles */}
      {(spec?.outputs || []).map((port, idx) => (
        <Handle
          key={`out_${port.id}`}
          type="source"
          position={Position.Right}
          id={port.id}
          title={`Output: ${port.label} (${port.portType})`}
          style={{
            top: spec && spec.outputs.length > 1 ? `${35 + idx * 30}%` : "50%",
            width: 10,
            height: 10,
            background: PORT_DOT_COLOR[port.portType] || "#E2E8F0",
            border: "2px solid #080C18",
          }}
        />
      ))}
    </div>
  );
};

const NODE_TYPES = { workforceNode: WorkforceCustomNode };

interface WorkforceCanvasProps {
  graph: WorkforceGraphDefinition;
  selectedNodeId: string | null;
  nodeStatuses?: Record<string, "COMPLETED" | "WAITING_FOR_APPROVAL" | "BLOCKED" | "SKIPPED" | "FAILED">;
  replayFocusNodeId?: string | null;
  isSimulating?: boolean;
  onChangeGraph: (next: WorkforceGraphDefinition, reason?: string) => void;
  onSelectNode: (id: string | null) => void;
  onDropNewNodeType: (componentType: string, pos: { x: number; y: number }) => void;
  onConnectionRejected?: (msg: string) => void;
}

export const WorkforceCanvas: React.FC<WorkforceCanvasProps> = ({
  graph,
  selectedNodeId,
  nodeStatuses = {},
  replayFocusNodeId,
  isSimulating = false,
  onChangeGraph,
  onSelectNode,
  onDropNewNodeType,
  onConnectionRejected,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const rfInstanceRef = useRef<ReactFlowInstance<Node<ObsidianNodeData>, Edge> | null>(null);
  const [measuredById, setMeasuredById] = useState<Record<string, { width: number; height: number }>>({});

  useEffect(() => {
    if (!rfInstanceRef.current || graph.nodes.length === 0) return;
    const t = setTimeout(() => {
      try {
        rfInstanceRef.current?.fitView({ padding: 0.2, duration: 150 });
      } catch {}
    }, 80);
    return () => clearTimeout(t);
  }, [graph.nodes.length]);

  const rfNodes: Node<ObsidianNodeData>[] = useMemo(
    () =>
      graph.nodes.map((n) => ({
        id: n.id,
        type: "workforceNode",
        position: n.position,
        initialWidth: 232,
        initialHeight: 96,
        ...(measuredById[n.id] ? { measured: measuredById[n.id] } : {}),
        selected: n.id === selectedNodeId,
        data: {
          nodeType: n.type,
          label: n.label || WORKFORCE_COMPONENT_BY_TYPE.get(n.type)?.label || n.type,
          config: n.config,
          executionStatus: nodeStatuses[n.id],
          isReplayFocused: n.id === replayFocusNodeId,
        },
      })),
    [graph.nodes, measuredById, selectedNodeId, nodeStatuses, replayFocusNodeId]
  );

  const rfEdges: Edge[] = useMemo(
    () =>
      graph.edges.map((e) => {
        const srcDone = nodeStatuses[e.source] === "COMPLETED";
        const activeFlow = Boolean(isSimulating || replayFocusNodeId === e.source || replayFocusNodeId === e.target);
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          sourceHandle: e.sourceHandle,
          targetHandle: e.targetHandle,
          label: e.label,
          animated: activeFlow,
          markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16, color: srcDone ? "#48D6A8" : "#64748B" },
          style: {
            strokeWidth: activeFlow ? 2.2 : 1.75,
            stroke: replayFocusNodeId === e.source || replayFocusNodeId === e.target
              ? "#635BEE"
              : srcDone
                ? "#48D6A8"
                : "#475569",
          },
          labelStyle: { fill: "#CBD5E1", fontSize: 10, fontFamily: "JetBrains Mono, monospace" },
          labelBgStyle: { fill: "#080C18", fillOpacity: 0.9 },
        };
      }),
    [graph.edges, nodeStatuses, isSimulating, replayFocusNodeId]
  );

  const handleNodesChange = useCallback(
    (changes: NodeChangeset<Node<ObsidianNodeData>>) => {
      const updatedRf = changes.applyTo(rfNodes);
      const changeArr = typeof changes.toArray === "function" ? changes.toArray() : [];
      const hasDimensionChange = changeArr.some((c: any) => c.type === "dimensions");
      if (hasDimensionChange) {
        setMeasuredById((prev) => {
          const next = { ...prev };
          let dirty = false;
          for (const rn of updatedRf) {
            if (rn.measured?.width && rn.measured?.height) {
              const cur = next[rn.id];
              if (!cur || cur.width !== rn.measured.width || cur.height !== rn.measured.height) {
                next[rn.id] = { width: rn.measured.width, height: rn.measured.height };
                dirty = true;
              }
            }
          }
          return dirty ? next : prev;
        });
      }

      const mutatesGraph = changeArr.some(
        (c: any) => (c.type === "position" && c.dragging === false) || c.type === "remove" || c.type === "add" || c.type === "replace"
      );
      if (!mutatesGraph) return;

      const nextNodes: WorkforceNodeDef[] = [];
      for (const rn of updatedRf) {
        const orig = graph.nodes.find((g) => g.id === rn.id);
        if (orig) {
          nextNodes.push({ ...orig, position: rn.position });
        }
      }
      const nextNodeIds = new Set(nextNodes.map((n) => n.id));
      const nextEdges = graph.edges.filter((e) => nextNodeIds.has(e.source) && nextNodeIds.has(e.target));
      onChangeGraph({ ...graph, nodes: nextNodes, edges: nextEdges });
    },
    [rfNodes, graph, onChangeGraph]
  );

  const handleEdgesChange = useCallback(
    (changes: EdgeChangeset<Edge>) => {
      const updatedEdges = changes.applyTo(rfEdges);
      const nextEdges: WorkforceEdgeDef[] = updatedEdges.map((e: Edge) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        ...(e.sourceHandle ? { sourceHandle: e.sourceHandle } : {}),
        ...(e.targetHandle ? { targetHandle: e.targetHandle } : {}),
        ...(typeof e.label === "string" ? { label: e.label } : {}),
      }));
      onChangeGraph({ ...graph, edges: nextEdges });
    },
    [rfEdges, graph, onChangeGraph]
  );

  const handleConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target || conn.source === conn.target) {
        onConnectionRejected?.("Cannot connect a node to itself.");
        return;
      }
      const src = graph.nodes.find((n) => n.id === conn.source);
      const dst = graph.nodes.find((n) => n.id === conn.target);
      const srcSpec = src ? WORKFORCE_COMPONENT_BY_TYPE.get(src.type) : null;
      const dstSpec = dst ? WORKFORCE_COMPONENT_BY_TYPE.get(dst.type) : null;
      const srcPort = srcSpec?.outputs.find((p) => !conn.sourceHandle || p.id === conn.sourceHandle) || srcSpec?.outputs[0];
      const dstPort = dstSpec?.inputs.find((p) => !conn.targetHandle || p.id === conn.targetHandle) || dstSpec?.inputs[0];
      if (!srcPort || !dstPort || !arePortsCompatible(srcPort.portType, dstPort.portType)) {
        onConnectionRejected?.(
          `Incompatible typed ports (${srcPort?.portType || "none"} -> ${dstPort?.portType || "none"}).`
        );
        return;
      }
      const nextRfEdges = addEdge({ ...conn, id: `e_${Date.now()}` }, rfEdges);
      onChangeGraph(
        {
          ...graph,
          edges: nextRfEdges.map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            ...(e.sourceHandle ? { sourceHandle: e.sourceHandle } : {}),
            ...(e.targetHandle ? { targetHandle: e.targetHandle } : {}),
          })),
        },
        "Connected nodes"
      );
    },
    [graph, rfEdges, onChangeGraph, onConnectionRejected]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const componentType = e.dataTransfer.getData("application/veyrai-component");
      if (!componentType) return;
      const position = rfInstanceRef.current
        ? rfInstanceRef.current.screenToFlowPosition({ x: e.clientX, y: e.clientY })
        : { x: 240, y: 180 };
      onDropNewNodeType(componentType, position);
    },
    [onDropNewNodeType]
  );

  return (
    <ReactFlowProvider>
      <div
        ref={wrapperRef}
        className="dark w-full h-full min-h-[340px] bg-[#06070d]"
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        aria-label="Interactive AI Workforce Visual Canvas"
      >
        <ReactFlow
        nodes={rfNodes}
        edges={rfEdges}
        nodeTypes={NODE_TYPES}
        onInit={(inst) => {
          rfInstanceRef.current = inst;
        }}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeClick={(_ev, node) => onSelectNode(node.id)}
        onPaneClick={() => onSelectNode(null)}
        snapToGrid
        snapGrid={[16, 16]}
        fitView
        nodesFocusable
        edgesFocusable
        autoPanOnNodeFocus
        deleteKeyCode={["Backspace", "Delete"]}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#1E293B" />
        <Controls className="!bg-[#080C18] !border-[#1E293B] !text-slate-200" />
        <MiniMap
          pannable
          zoomable
          nodeColor={() => "#635BEE"}
          maskColor="rgba(6, 7, 13, 0.78)"
          style={{ backgroundColor: "#080C18", border: "1px solid #1E293B" }}
        />
        </ReactFlow>
      </div>
    </ReactFlowProvider>
  );
};

interface StructuredOutlineFallbackProps {
  graph: WorkforceGraphDefinition;
  selectedNodeId: string | null;
  nodeStatuses?: Record<string, string>;
  onSelectNode: (id: string) => void;
  onChangeGraph: (next: WorkforceGraphDefinition, reason?: string) => void;
  onDuplicateNode: (id: string) => void;
  onDeleteNode: (id: string) => void;
}

/**
 * Keyboard-accessible non-graph alternative preserving full add, reorder, connect, duplicate, and delete parity.
 */
export const StructuredOutlineFallback: React.FC<StructuredOutlineFallbackProps> = ({
  graph,
  selectedNodeId,
  nodeStatuses = {},
  onSelectNode,
  onChangeGraph,
  onDuplicateNode,
  onDeleteNode,
}) => {
  const [connectTargetBySrc, setConnectTargetBySrc] = React.useState<Record<string, string>>({});

  const moveNode = (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= graph.nodes.length) return;
    const next = [...graph.nodes];
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    onChangeGraph({ ...graph, nodes: next }, "Reordered step");
  };

  const addConnection = (srcId: string) => {
    const targetId = connectTargetBySrc[srcId];
    if (!targetId || targetId === srcId) return;
    if (graph.edges.some((e) => e.source === srcId && e.target === targetId)) return;
    onChangeGraph(
      {
        ...graph,
        edges: [...graph.edges, { id: `e_kb_${Date.now()}`, source: srcId, target: targetId }],
      },
      "Connected step via keyboard outline"
    );
  };

  const removeConnection = (edgeId: string) => {
    onChangeGraph({ ...graph, edges: graph.edges.filter((e) => e.id !== edgeId) }, "Removed connection");
  };

  return (
    <div
      className="h-full overflow-y-auto p-4 bg-[#06070d] space-y-3"
      role="region"
      aria-label="Accessible Structured Workflow Outline"
    >
      <div className="p-3 rounded-xl bg-[#080C18] border border-[#1E293B] text-xs text-slate-300 flex items-center justify-between gap-3">
        <span>
          <strong>Keyboard Structured Outline:</strong> Tab through nodes, reorder steps, configure upstream/downstream links, and inspect BOUNDARY permissions without drag-and-drop.
        </span>
        <span className="font-mono text-slate-400 shrink-0">
          {graph.nodes.length} nodes · {graph.edges.length} edges
        </span>
      </div>

      {graph.nodes.map((node, idx) => {
        const spec = WORKFORCE_COMPONENT_BY_TYPE.get(node.type);
        const outgoing = graph.edges.filter((e) => e.source === node.id);
        const selected = node.id === selectedNodeId;
        const st = nodeStatuses[node.id];

        return (
          <div
            key={node.id}
            className={`rounded-xl border p-3 transition-colors ${
              selected ? "bg-[#0B1020] border-[#635BEE]" : "bg-[#080C18] border-[#1E293B]"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onSelectNode(node.id)}
                className="text-left flex items-center gap-2 focus:outline-none focus:ring-2 focus:ring-[#635BEE] rounded px-1 cursor-pointer"
              >
                <span className="font-mono text-xs text-slate-400">#{idx + 1}</span>
                <span className="text-sm font-semibold text-white">{node.label || spec?.label || node.type}</span>
                <span className="text-[11px] font-mono text-[#B4A8FF] px-1.5 py-0.5 rounded bg-[#635BEE]/15 border border-[#635BEE]/30">
                  {spec?.categoryLabel || node.type}
                </span>
                {st && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-slate-700 text-slate-300">
                    {st}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label={`Move ${node.label || node.type} up`}
                  onClick={() => moveNode(idx, -1)}
                  disabled={idx === 0}
                  className="p-1 rounded border border-[#1E293B] text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${node.label || node.type} down`}
                  onClick={() => moveNode(idx, 1)}
                  disabled={idx === graph.nodes.length - 1}
                  className="p-1 rounded border border-[#1E293B] text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Duplicate ${node.label || node.type}`}
                  onClick={() => onDuplicateNode(node.id)}
                  className="p-1 rounded border border-[#1E293B] text-slate-300 hover:text-white cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${node.label || node.type}`}
                  onClick={() => onDeleteNode(node.id)}
                  className="p-1 rounded border border-rose-500/30 text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Outgoing connections + quick keyboard connector */}
            <div className="mt-2.5 pt-2 border-t border-[#1E293B]/70 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">Next steps:</span>
              {outgoing.map((edge) => {
                const tgt = graph.nodes.find((g) => g.id === edge.target);
                return (
                  <span
                    key={edge.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#111827] border border-[#1E293B] text-slate-200"
                  >
                    → {tgt?.label || edge.target}
                    <button
                      type="button"
                      aria-label={`Disconnect ${tgt?.label || edge.target}`}
                      onClick={() => removeConnection(edge.id)}
                      className="text-rose-400 hover:text-rose-200 ml-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              {spec && spec.outputs.length > 0 && (
                <div className="inline-flex items-center gap-1 ml-auto">
                  <select
                    aria-label={`Connect ${node.label || node.type} to target`}
                    value={connectTargetBySrc[node.id] || ""}
                    onChange={(e) => setConnectTargetBySrc((prev) => ({ ...prev, [node.id]: e.target.value }))}
                    className="bg-[#06070d] border border-[#1E293B] rounded px-2 py-1 text-xs text-slate-200"
                  >
                    <option value="">Connect to...</option>
                    {graph.nodes
                      .filter((n) => n.id !== node.id)
                      .map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.label || candidate.id}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => addConnection(node.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#635BEE]/20 border border-[#635BEE]/50 text-[#B4A8FF] hover:text-white cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" /> Link
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {graph.nodes.length === 0 && (
        <div className="p-6 text-center rounded-xl border border-dashed border-[#1E293B] text-slate-400 text-xs flex flex-col items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
          <span>No nodes on canvas. Select any component in the Left Library and click Add.</span>
        </div>
      )}
    </div>
  );
};
