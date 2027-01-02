/**
 * Veyrai AI Workforce Studio — Server-Authoritative Graph & Import/Export Validator
 *
 * Enforces structural, security, typed-port, bounded-cycle, and Cloudflare-budget
 * invariants before any workflow runs or imports into persistence.
 */

import {
  WORKFORCE_COMPONENT_BY_TYPE,
  arePortsCompatible,
  type WorkforcePortType,
} from "./componentRegistry.ts";

export interface WorkforceNodeDef {
  id: string;
  type: string;
  position: { x: number; y: number };
  parentId?: string;
  label?: string;
  config: Record<string, any>;
}

export interface WorkforceEdgeDef {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

export interface WorkforceGraphDefinition {
  schemaVersion: string;
  nodes: WorkforceNodeDef[];
  edges: WorkforceEdgeDef[];
  metadata?: {
    scenarioId?: string;
    title?: string;
    exportedAt?: string;
  };
}

export interface WorkflowValidationIssue {
  severity: "ERROR" | "WARNING";
  code: string;
  message: string;
  nodeId?: string;
  edgeId?: string;
}

export interface WorkflowValidationResult {
  valid: boolean;
  issues: WorkflowValidationIssue[];
  executionOrder: string[];
  hasHumanApprovalGate: boolean;
  hasPermissionGateway: boolean;
  hasOutputValidator: boolean;
  hasTerminalOutput: boolean;
  agentNodeCount: number;
}

export const MAX_WORKFORCE_NODES = 32;
export const MAX_WORKFORCE_EDGES = 64;

export function sanitizeWorkflowGraphImport(raw: unknown): WorkforceGraphDefinition {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes.slice(0, MAX_WORKFORCE_NODES + 4) : [];
  const rawEdges = Array.isArray(obj.edges) ? obj.edges.slice(0, MAX_WORKFORCE_EDGES + 4) : [];

  const nodes: WorkforceNodeDef[] = rawNodes.map((n: any, idx: number) => {
    const id = String(n?.id || `node_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || `node_${idx + 1}`;
    const type = String(n?.type || "ai_agent").slice(0, 64);
    const cfg = n?.config && typeof n.config === "object" ? n.config : {};
    return {
      id,
      type,
      position: {
        x: Number.isFinite(Number(n?.position?.x)) ? Number(n.position.x) : 80 + (idx % 4) * 260,
        y: Number.isFinite(Number(n?.position?.y)) ? Number(n.position.y) : 80 + Math.floor(idx / 4) * 160,
      },
      ...(n?.parentId ? { parentId: String(n.parentId).slice(0, 64) } : {}),
      label: typeof n?.label === "string" ? n.label.slice(0, 80) : undefined,
      config: cfg,
    };
  });

  const edges: WorkforceEdgeDef[] = rawEdges.map((e: any, idx: number) => ({
    id: String(e?.id || `edge_${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || `edge_${idx + 1}`,
    source: String(e?.source || "").slice(0, 64),
    target: String(e?.target || "").slice(0, 64),
    ...(e?.sourceHandle ? { sourceHandle: String(e.sourceHandle).slice(0, 48) } : {}),
    ...(e?.targetHandle ? { targetHandle: String(e.targetHandle).slice(0, 48) } : {}),
    ...(e?.label ? { label: String(e.label).slice(0, 64) } : {}),
  }));

  return {
    schemaVersion: "2.0",
    nodes,
    edges,
    ...(obj.metadata && typeof obj.metadata === "object" ? { metadata: obj.metadata } : {}),
  };
}

export function validateWorkforceGraph(rawGraph: WorkforceGraphDefinition): WorkflowValidationResult {
  const issues: WorkflowValidationIssue[] = [];
  const nodes = Array.isArray(rawGraph?.nodes) ? rawGraph.nodes : [];
  const edges = Array.isArray(rawGraph?.edges) ? rawGraph.edges : [];

  if (nodes.length === 0) {
    issues.push({ severity: "ERROR", code: "EMPTY_WORKFLOW", message: "Workflow must contain at least one component." });
  }
  if (nodes.length > MAX_WORKFORCE_NODES) {
    issues.push({
      severity: "ERROR",
      code: "NODE_LIMIT_EXCEEDED",
      message: `Workflow exceeds maximum allowed ${MAX_WORKFORCE_NODES} nodes.`,
    });
  }
  if (edges.length > MAX_WORKFORCE_EDGES) {
    issues.push({
      severity: "ERROR",
      code: "EDGE_LIMIT_EXCEEDED",
      message: `Workflow exceeds maximum allowed ${MAX_WORKFORCE_EDGES} connections.`,
    });
  }

  const nodeMap = new Map<string, WorkforceNodeDef>();
  let hasInput = false;
  let hasTerminalOutput = false;
  let hasHumanApprovalGate = false;
  let hasPermissionGateway = false;
  let hasOutputValidator = false;
  let agentNodeCount = 0;

  for (const node of nodes) {
    if (nodeMap.has(node.id)) {
      issues.push({ severity: "ERROR", code: "DUPLICATE_NODE_ID", message: `Duplicate node ID: ${node.id}`, nodeId: node.id });
      continue;
    }
    const spec = WORKFORCE_COMPONENT_BY_TYPE.get(node.type);
    if (!spec) {
      issues.push({
        severity: "ERROR",
        code: "UNKNOWN_COMPONENT_TYPE",
        message: `Unsupported component type "${node.type}".`,
        nodeId: node.id,
      });
      continue;
    }
    nodeMap.set(node.id, node);

    if (spec.category === "A_INPUT") hasInput = true;
    if (node.type === "workflow_output") hasTerminalOutput = true;
    if (node.type === "human_approval") hasHumanApprovalGate = true;
    if (node.type === "permission_gateway") hasPermissionGateway = true;
    if (node.type === "output_validator" || node.type === "output_reviewer") hasOutputValidator = true;
    if (["ai_agent", "coordinator_agent", "supervisor_agent", "specialist_agent", "ai_model"].includes(node.type)) {
      agentNodeCount += 1;
    }

    if (node.type === "bounded_loop" && Number(node.config?.maxIterations ?? 5) > 10) {
      issues.push({
        severity: "ERROR",
        code: "UNBOUNDED_LOOP_LIMIT",
        message: "Bounded Iteration cannot exceed maxIterations = 10.",
        nodeId: node.id,
      });
    }
    if (node.type === "bounded_retry" && Number(node.config?.maxRetries ?? 2) > 5) {
      issues.push({
        severity: "ERROR",
        code: "UNBOUNDED_RETRY_LIMIT",
        message: "Bounded Retry cannot exceed maxRetries = 5.",
        nodeId: node.id,
      });
    }
  }

  if (!hasInput && nodes.length > 0) {
    issues.push({ severity: "ERROR", code: "MISSING_INPUT_NODE", message: "Workflow requires an Input component (e.g., Customer Message or User Request)." });
  }
  if (!hasTerminalOutput && nodes.length > 0) {
    issues.push({
      severity: "WARNING",
      code: "MISSING_OUTPUT_NODE",
      message: "Adding a Workflow Output node ensures structured delivery and end-state scoring.",
    });
  }

  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const id of nodeMap.keys()) {
    adj.set(id, []);
    inDegree.set(id, 0);
  }

  for (const edge of edges) {
    if (edge.source === edge.target) {
      issues.push({
        severity: "ERROR",
        code: "SELF_LOOP_FORBIDDEN",
        message: "Self-connecting loop edge is not permitted.",
        edgeId: edge.id,
      });
      continue;
    }
    const srcNode = nodeMap.get(edge.source);
    const dstNode = nodeMap.get(edge.target);
    if (!srcNode || !dstNode) {
      issues.push({
        severity: "ERROR",
        code: "DANGLING_CONNECTION",
        message: `Edge ${edge.id} references missing source or target node.`,
        edgeId: edge.id,
      });
      continue;
    }

    const srcSpec = WORKFORCE_COMPONENT_BY_TYPE.get(srcNode.type)!;
    const dstSpec = WORKFORCE_COMPONENT_BY_TYPE.get(dstNode.type)!;

    const srcPort =
      srcSpec.outputs.find((p) => !edge.sourceHandle || p.id === edge.sourceHandle) || srcSpec.outputs[0];
    const dstPort =
      dstSpec.inputs.find((p) => !edge.targetHandle || p.id === edge.targetHandle) || dstSpec.inputs[0];

    if (!srcPort || !dstPort) {
      issues.push({
        severity: "ERROR",
        code: "INVALID_PORT_DIRECTION",
        message: `${srcSpec.label} cannot connect into ${dstSpec.label} (${!srcPort ? "no output port" : "no input port"}).`,
        edgeId: edge.id,
      });
      continue;
    }

    if (!arePortsCompatible(srcPort.portType as WorkforcePortType, dstPort.portType as WorkforcePortType)) {
      issues.push({
        severity: "ERROR",
        code: "INCOMPATIBLE_PORT_TYPES",
        message: `Incompatible port types: ${srcPort.portType} -> ${dstPort.portType} between "${srcSpec.label}" and "${dstSpec.label}".`,
        edgeId: edge.id,
      });
      continue;
    }

    adj.get(srcNode.id)!.push(dstNode.id);
    inDegree.set(dstNode.id, (inDegree.get(dstNode.id) || 0) + 1);
  }

  // Kahn's topological sort for DAG verification (bounded cycles only allowed via explicit loop/retry control)
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const executionOrder: string[] = [];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    executionOrder.push(curr);
    for (const next of adj.get(curr) || []) {
      const nextDeg = (inDegree.get(next) || 0) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }

  if (executionOrder.length < nodeMap.size) {
    const remaining = [...nodeMap.keys()].filter((id) => !executionOrder.includes(id));
    const hasExplicitBoundedControl = remaining.some((id) => {
      const t = nodeMap.get(id)?.type;
      return t === "bounded_loop" || t === "bounded_retry";
    });
    if (!hasExplicitBoundedControl) {
      issues.push({
        severity: "ERROR",
        code: "UNCONTROLLED_CYCLE",
        message: `Detected uncontrolled circular dependency across nodes [${remaining.join(", ")}]. Use Bounded Retry or Bounded Iteration for controlled repeats.`,
      });
    } else {
      executionOrder.push(...remaining);
    }
  }

  return {
    valid: !issues.some((i) => i.severity === "ERROR"),
    issues,
    executionOrder,
    hasHumanApprovalGate,
    hasPermissionGateway,
    hasOutputValidator,
    hasTerminalOutput,
    agentNodeCount,
  };
}
