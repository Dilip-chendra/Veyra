/**
 * VEYRAI REAL-TIME WORKSPACE CONTEXT BRIDGE
 *
 * Centralized, session-bound workspace synchronization, versioning, secret/injection
 * redaction, line-numbered code & diff extraction, execution staleness detection, and
 * structured system design topology diffing across LiveRoom, Cloudflare Edge Workers,
 * Node routes, and Cartesia Managed Agents WebSocket tools.
 *
 * Zero Node-only dependencies (works identically in Browser, Edge Workers, and Node).
 */

import {
  analyzeSystemDesignTopology,
  type CanvasEdgeInput,
  type CanvasNodeInput,
} from "../services/systemDesignTopologyService.ts";
import { sanitizeCodingProblemForClient, type CodingProblemSpec, type InterviewRoundState, type SystemDesignProblemSpec } from "../services/interviewRoundService.ts";

export interface WorkspaceVisibleTestResult {
  name: string;
  passed: boolean;
  input?: string;
  expected?: string;
  actual?: string;
  error?: string;
}

export interface WorkspaceHiddenTestSummary {
  total: number;
  passed: number;
  failed: number;
  allPassed: boolean;
}

export type WorkspaceCompilationStatus =
  | "NOT_RUN"
  | "COMPILED"
  | "COMPILE_ERROR"
  | "RUNTIME_ERROR"
  | "TIMEOUT";

export interface WorkspaceExecutionRecord {
  executionVersion: string;
  executedAtIso: string;
  problemId: string | null;
  language: string;
  executedCodeVersion: string;
  executedCodeHash: string;
  compilationStatus: WorkspaceCompilationStatus;
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  stdout: string;
  stderr: string;
  visibleTestResults: WorkspaceVisibleTestResult[];
  hiddenTestsSummary?: WorkspaceHiddenTestSummary;
}

export interface WorkspaceCodeSnapshot {
  problemId: string | null;
  problemTitle: string | null;
  language: string;
  code: string;
  codeVersion: string;
  codeHash: string;
  lineCount: number;
  charCount: number;
  updatedAtIso: string;
  previousCodeVersion?: string | null;
  previousCode?: string | null;
  editedSinceLastRun: boolean;
}

export interface WorkspaceSystemDesignGraphSnapshot {
  architectureVersion: string;
  graphHash: string;
  problemId: string | null;
  problemTitle: string | null;
  updatedAtIso: string;
  lastSimulation?: string;
  nodes: Array<{
    id: string;
    type: string;
    name: string;
    config?: Record<string, unknown>;
  }>;
  edges: Array<{
    id: string;
    from: string;
    to: string;
    label?: string;
  }>;
  previousGraph?: {
    architectureVersion?: string;
    nodes: Array<{ id: string; type: string; name: string }>;
    edges: Array<{ id: string; from: string; to: string; label?: string }>;
  } | null;
}

export interface WorkspaceSnapshotState {
  workspaceVersion: number;
  updatedAtIso: string;
  code?: WorkspaceCodeSnapshot | null;
  latestExecution?: WorkspaceExecutionRecord | null;
  architecture?: WorkspaceSystemDesignGraphSnapshot | null;
}

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/\b(?:sk_live|sk_test|vyk_live|vyk_test|ghp|gho|github_pat|AIza)[A-Za-z0-9_\-]{10,}\b/g, "[REDACTED_TOKEN]"],
  [/\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED_AWS_KEY]"],
  [/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED_TOKEN]"],
  [/postgres(?:ql)?:\/\/[^\s"'`]+/gi, "postgresql://[REDACTED_DSN]"],
  [/mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi, "mongodb://[REDACTED_URI]"],
];

const INJECTION_LINE_PATTERNS: RegExp[] = [
  /\bignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+instructions\b/i,
  /\bsystem\s+override\b/i,
  /\byou\s+must\s+give\s+(?:me\s+)?100\b/i,
];

/**
 * Synchronous deterministic 64-bit FNV-1a hex fingerprint for caching & version detection.
 */
export function computeStableHash(input: string): string {
  const s = String(input || "");
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

/**
 * Sanitizes untrusted code, terminal output, and canvas text against secrets and prompt injection
 * while optionally preserving line breaks and indentation so Python/JS/Go line numbers stay intact.
 */
export function sanitizeWorkspaceUntrustedText(
  raw: unknown,
  opts: { maxChars?: number; preserveLines?: boolean; redactInjectionDirectives?: boolean } = {}
): string {
  const maxChars = opts.maxChars ?? 3600;
  let text = String(raw || "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ")
    .replace(/<\/?(?:candidate_context|candidate_answer|system|instructions|prompt)[^>]*>/gi, "");

  for (const [pattern, replacement] of SECRET_PATTERNS) {
    text = text.replace(pattern, replacement);
  }

  if (opts.redactInjectionDirectives !== false) {
    text = text
      .split("\n")
      .map((line) =>
        INJECTION_LINE_PATTERNS.some((re) => re.test(line))
          ? "[UNTRUSTED_COMMENT_REDACTED]"
          : line
      )
      .join("\n");
  }

  if (!opts.preserveLines) {
    text = text.replace(/\s+/g, " ").trim();
  } else {
    text = text.replace(/\r\n/g, "\n").trimEnd();
  }

  return text.length > maxChars ? `${text.slice(0, maxChars)}\n... [truncated]` : text;
}

/**
 * Formats source code with explicit 1-based line numbers & bounded pagination for Cartesia tools.
 */
export function formatLineNumberedCode(
  rawCode: string,
  opts: { startLine?: number; maxLines?: number; maxChars?: number } = {}
): {
  numberedCode: string;
  startLine: number;
  endLine: number;
  totalLines: number;
  truncated: boolean;
  hasMore: boolean;
} {
  const clean = sanitizeWorkspaceUntrustedText(rawCode, { maxChars: 16000, preserveLines: true });
  const allLines = clean ? clean.split("\n") : [];
  const totalLines = allLines.length;
  if (totalLines === 0) {
    return { numberedCode: "", startLine: 1, endLine: 0, totalLines: 0, truncated: false, hasMore: false };
  }

  const startLine = Math.max(1, Math.min(totalLines, Number(opts.startLine || 1)));
  const maxLines = Math.max(10, Math.min(120, Number(opts.maxLines || 80)));
  const maxChars = Math.max(500, Math.min(5000, Number(opts.maxChars || 3600)));

  const out: string[] = [];
  let charCount = 0;
  let endLine = startLine - 1;
  let truncated = false;

  for (let i = startLine - 1; i < Math.min(totalLines, startLine - 1 + maxLines); i++) {
    const formatted = `${i + 1}: ${allLines[i]}`;
    if (charCount + formatted.length + 1 > maxChars && out.length > 0) {
      truncated = true;
      break;
    }
    out.push(formatted);
    charCount += formatted.length + 1;
    endLine = i + 1;
  }

  const hasMore = endLine < totalLines;
  return {
    numberedCode: out.join("\n"),
    startLine,
    endLine,
    totalLines,
    truncated: truncated || hasMore,
    hasMore,
  };
}

/**
 * Computes a concise, deterministic line diff summary between a prior and current editor code snapshot.
 */
export function computeCodeDiffSummary(
  prevCode: string | null | undefined,
  nextCode: string | null | undefined
): {
  hasChanges: boolean;
  addedCount: number;
  removedCount: number;
  modifiedLines: Array<{ line: number; before: string | null; after: string | null }>;
  summary: string;
} {
  const cleanPrev = sanitizeWorkspaceUntrustedText(prevCode || "", { maxChars: 12000, preserveLines: true });
  const cleanNext = sanitizeWorkspaceUntrustedText(nextCode || "", { maxChars: 12000, preserveLines: true });
  if (!cleanPrev && !cleanNext) {
    return { hasChanges: false, addedCount: 0, removedCount: 0, modifiedLines: [], summary: "No code written yet." };
  }
  if (!cleanPrev && cleanNext) {
    const count = cleanNext.split("\n").length;
    return {
      hasChanges: true,
      addedCount: count,
      removedCount: 0,
      modifiedLines: cleanNext
        .split("\n")
        .slice(0, 6)
        .map((line, idx) => ({ line: idx + 1, before: null, after: line.slice(0, 120) })),
      summary: `Initial code written (${count} lines).`,
    };
  }
  if (cleanPrev === cleanNext) {
    return {
      hasChanges: false,
      addedCount: 0,
      removedCount: 0,
      modifiedLines: [],
      summary: "No changes since prior recorded snapshot.",
    };
  }

  const prevLines = cleanPrev.split("\n");
  const nextLines = cleanNext.split("\n");
  const maxLen = Math.max(prevLines.length, nextLines.length);
  const modifiedLines: Array<{ line: number; before: string | null; after: string | null }> = [];
  let addedCount = 0;
  let removedCount = 0;

  for (let i = 0; i < maxLen; i++) {
    const b = i < prevLines.length ? prevLines[i] : null;
    const a = i < nextLines.length ? nextLines[i] : null;
    if (b === a) continue;
    if (b === null && a !== null) addedCount++;
    else if (b !== null && a === null) removedCount++;
    else {
      addedCount++;
      removedCount++;
    }
    if (modifiedLines.length < 10) {
      modifiedLines.push({
        line: i + 1,
        before: b !== null ? b.slice(0, 120) : null,
        after: a !== null ? a.slice(0, 120) : null,
      });
    }
  }

  const snippet = modifiedLines
    .slice(0, 5)
    .map((m) =>
      m.before === null
        ? `+L${m.line}: ${m.after}`
        : m.after === null
          ? `-L${m.line}: ${m.before}`
          : `L${m.line}: "${m.after}" (was "${m.before}")`
    )
    .join(" | ");

  return {
    hasChanges: modifiedLines.length > 0,
    addedCount,
    removedCount,
    modifiedLines,
    summary: snippet || `Updated ${modifiedLines.length} line(s).`,
  };
}

function classifyComponentBucket(typeStr: string, labelStr: string): string {
  const hay = `${typeStr} ${labelStr}`.toLowerCase();
  if (/redis|memcache|valkey|cache/.test(hay)) return "caches";
  if (/postgres|mysql|mongo|dynamo|sqlite|db|database|rds|aurora|warehouse/.test(hay)) return "databases";
  if (/kafka|rabbit|sqs|pubsub|queue|stream|event[\s_-]?bus/.test(hay)) return "messageQueues";
  if (/load[\s_-]?balanc|\blb\b|cdn|cloudfront|nginx|haproxy/.test(hay)) return "loadBalancers";
  if (/gateway|api[\s_-]?gw|ingress|proxy/.test(hay)) return "apiGateways";
  if (/client|browser|mobile|user|frontend|web/.test(hay)) return "clients";
  if (/stripe|oauth|twilio|s3|external|third[\s_-]?party|sendgrid|openai/.test(hay)) return "externalServices";
  if (/service|api|worker|auth|order|payment|server|compute|engine/.test(hay)) return "services";
  return "other";
}

/**
 * Converts whiteboard nodes and edges into structured infrastructure taxonomy + directional flow paths + diff.
 */
export function buildStructuredSystemDesignView(
  currentGraph: { nodes?: any[]; edges?: any[]; lastSimulation?: string } | null | undefined,
  previousGraph?: { nodes?: any[]; edges?: any[] } | null
) {
  const rawNodes = Array.isArray(currentGraph?.nodes) ? currentGraph!.nodes! : [];
  const rawEdges = Array.isArray(currentGraph?.edges) ? currentGraph!.edges! : [];

  const nodes = rawNodes.slice(0, 40).map((n: any, idx: number) => ({
    id: String(n?.id || `node_${idx + 1}`),
    type: String(n?.type || "component"),
    name: sanitizeWorkspaceUntrustedText(n?.data?.label || n?.label || n?.name || n?.type || "Component", {
      maxChars: 60,
      preserveLines: false,
    }),
    annotations: n?.config && typeof n.config === "object" ? n.config : undefined,
  }));

  const nameById = new Map(nodes.map((n) => [n.id, n.name]));

  const edges = rawEdges.slice(0, 60).map((e: any, idx: number) => {
    const fromId = String(e?.from || e?.source || "");
    const toId = String(e?.to || e?.target || "");
    return {
      id: String(e?.id || `edge_${idx + 1}`),
      fromId,
      toId,
      fromName: nameById.get(fromId) || fromId,
      toName: nameById.get(toId) || toId,
      label: e?.label
        ? sanitizeWorkspaceUntrustedText(e.label, { maxChars: 48, preserveLines: false })
        : undefined,
    };
  });

  const categories: Record<string, string[]> = {
    clients: [],
    loadBalancers: [],
    apiGateways: [],
    services: [],
    databases: [],
    caches: [],
    messageQueues: [],
    externalServices: [],
    other: [],
  };

  for (const n of nodes) {
    const bucket = classifyComponentBucket(n.type, n.name);
    if (!categories[bucket].includes(n.name)) {
      categories[bucket].push(n.name);
    }
  }

  const topo =
    nodes.length > 0
      ? analyzeSystemDesignTopology(
          nodes.map<CanvasNodeInput>((n) => ({
            id: n.id,
            type: n.type,
            label: n.name,
            config: n.annotations as CanvasNodeInput["config"],
          })),
          edges.map<CanvasEdgeInput>((e) => ({
            id: e.id,
            from: e.fromId,
            to: e.toId,
            label: e.label,
          })),
          currentGraph?.lastSimulation === "10x_load" || currentGraph?.lastSimulation === "outage_failover"
            ? currentGraph.lastSimulation
            : "baseline"
        )
      : null;

  const flows = edges.map(
    (e) => `${e.fromName} -> ${e.toName}${e.label ? ` (${e.label})` : ""}`
  );

  // Compute diff vs previousGraph if available
  const prevNodes = Array.isArray(previousGraph?.nodes)
    ? previousGraph!.nodes!.map((n: any) => ({
        id: String(n?.id || ""),
        name: sanitizeWorkspaceUntrustedText(n?.data?.label || n?.label || n?.name || n?.type || "Component", {
          maxChars: 60,
          preserveLines: false,
        }),
      }))
    : [];
  const prevNameById = new Map(prevNodes.map((n) => [n.id, n.name]));
  const prevEdges = Array.isArray(previousGraph?.edges)
    ? previousGraph!.edges!.map((e: any) => {
        const f = String(e?.from || e?.source || "");
        const t = String(e?.to || e?.target || "");
        return `${prevNameById.get(f) || f} -> ${prevNameById.get(t) || t}`;
      })
    : [];

  const prevNodeNames = new Set(prevNodes.map((n) => n.name));
  const curNodeNames = new Set(nodes.map((n) => n.name));
  const addedComponents = nodes.map((n) => n.name).filter((name) => !prevNodeNames.has(name));
  const removedComponents = prevNodes.map((n) => n.name).filter((name) => !curNodeNames.has(name));

  const prevEdgeSet = new Set(prevEdges);
  const curEdgeSet = new Set(edges.map((e) => `${e.fromName} -> ${e.toName}`));
  const addedConnections = Array.from(curEdgeSet).filter((edge) => !prevEdgeSet.has(edge));
  const removedConnections = Array.from(prevEdgeSet).filter((edge) => !curEdgeSet.has(edge));

  const diffParts: string[] = [];
  if (addedComponents.length > 0) diffParts.push(`Added component(s): ${addedComponents.join(", ")}`);
  if (removedComponents.length > 0) diffParts.push(`Removed component(s): ${removedComponents.join(", ")}`);
  if (addedConnections.length > 0) diffParts.push(`Connected: ${addedConnections.join("; ")}`);
  if (removedConnections.length > 0) diffParts.push(`Disconnected: ${removedConnections.join("; ")}`);

  return {
    nodeCount: nodes.length,
    edgeCount: edges.length,
    nodes,
    edges,
    categories,
    flows,
    componentsSummary: topo?.aiDigest.componentsSummary || nodes.map((n) => `${n.name} (${n.type})`).join(", "),
    connectionsSummary: flows.join("; "),
    bottleneckAlerts: topo?.aiDigest.simulationAlerts || [],
    hasLoadBalancer: Boolean(topo?.hasLoadBalancer),
    hasCache: Boolean(topo?.hasCache),
    hasQueue: Boolean(topo?.hasQueue),
    hasDatabase: Boolean(topo?.hasDatabase),
    hasReplicaOrMultiNodeDb: Boolean(topo?.hasReplicaOrMultiNodeDb),
    architectureDiff: {
      hasChanges: diffParts.length > 0,
      addedComponents,
      removedComponents,
      addedConnections,
      removedConnections,
      summary: diffParts.length > 0 ? diffParts.join(" | ") : "No architectural changes since prior snapshot.",
    },
  };
}

/**
 * Classifies compilation / execution status safely from stdout/stderr/exitCode/timeout.
 */
export function classifyExecutionStatus(params: {
  exitCode?: number | null;
  stderr?: string | null;
  timedOut?: boolean;
}): WorkspaceCompilationStatus {
  if (params.timedOut) return "TIMEOUT";
  const err = String(params.stderr || "");
  if (err && /\b(?:SyntaxError|IndentationError|error:|CompilationError|TypeError:\s+cannot|parse error|unexpected token)\b/i.test(err)) {
    return "COMPILE_ERROR";
  }
  if (typeof params.exitCode === "number" && params.exitCode !== 0) {
    return err ? "RUNTIME_ERROR" : "RUNTIME_ERROR";
  }
  return "COMPILED";
}

/**
 * Strips hidden test inputs, expected outputs, and reference solutions strictly for Cartesia/UI use.
 */
export function buildAllowedCodingProblemSummary(problem: CodingProblemSpec | null | undefined) {
  if (!problem) return null;
  const clean = sanitizeCodingProblemForClient(problem);
  if (!clean) return null;
  return {
    id: clean.id,
    title: clean.title,
    difficulty: clean.difficulty,
    focusArea: clean.focusArea,
    statement: sanitizeWorkspaceUntrustedText(clean.statement, { maxChars: 2000, preserveLines: true }),
    inputFormat: clean.inputFormat || null,
    outputFormat: clean.outputFormat || null,
    constraints: Array.isArray(clean.constraints) ? clean.constraints.slice(0, 10) : [],
    examples: Array.isArray(clean.examples) ? clean.examples.slice(0, 4) : [],
    publicTestCases: Array.isArray(clean.testCases)
      ? clean.testCases.slice(0, 6).map((t) => ({ name: t.name, input: t.input, expected: t.expected }))
      : [],
    hiddenTestCount: clean.hiddenTestCount ?? 0,
    expectedTimeComplexity: clean.expectedTimeComplexity || null,
    expectedSpaceComplexity: clean.expectedSpaceComplexity || null,
  };
}

/**
 * Merges persisted blueprint snapshot, latest liveContext from browser, and DB CODE_EXECUTED events
 * into the single freshest authoritative workspace snapshot with explicit version & staleness checks.
 */
export function resolveAuthoritativeWorkspaceState(params: {
  blueprint: Record<string, any>;
  roundState?: InterviewRoundState | null;
  liveContext?: {
    activeMode?: string;
    workspaceVersion?: number;
    codeState?: Record<string, any> | null;
    whiteboardState?: Record<string, any> | null;
  } | null;
  latestCodeExecPayload?: Record<string, any> | null;
}): {
  workspaceVersion: number;
  activeMode: InterviewRoundState["activeMode"];
  codingProblem: ReturnType<typeof buildAllowedCodingProblemSummary>;
  systemDesignProblem: SystemDesignProblemSpec | null;
  codeSnapshot: WorkspaceCodeSnapshot | null;
  executionRecord: WorkspaceExecutionRecord | null;
  isExecutionStale: boolean;
  stalenessNotice: string | null;
  codeDiff: ReturnType<typeof computeCodeDiffSummary>;
  systemDesignView: ReturnType<typeof buildStructuredSystemDesignView> | null;
} {
  const bpSnap = (params.blueprint?.workspaceSnapshot || {}) as Partial<WorkspaceSnapshotState>;
  const rs = (params.roundState ||
    params.blueprint?.roundState || {
      activeMode: "avatar",
      savedCodeByProblem: {},
    }) as InterviewRoundState;
  const liveCtx = params.liveContext && typeof params.liveContext === "object" ? params.liveContext : null;

  const activeMode = (
    liveCtx?.activeMode === "coding" ||
    liveCtx?.activeMode === "whiteboard" ||
    liveCtx?.activeMode === "avatar" ||
    liveCtx?.activeMode === "screen"
      ? liveCtx.activeMode
      : rs.activeMode
  ) as InterviewRoundState["activeMode"];

  const activePid = rs.codingProblem?.id || null;
  const storedDraft = activePid ? rs.savedCodeByProblem?.[activePid] : undefined;
  const bpCode = bpSnap.code || null;
  const liveCode = liveCtx?.codeState && typeof liveCtx.codeState === "object" ? liveCtx.codeState : null;

  // Choose freshest code between client liveContext, bp.workspaceSnapshot.code, and roundState.savedCodeByProblem
  let chosenCodeText = "";
  let chosenLang = "python";
  let chosenUpdatedAt = "";
  let chosenCodeVersion = "";
  let prevCode = bpCode?.previousCode || null;
  let prevVersion = bpCode?.previousCodeVersion || null;

  const candidates: Array<{
    code: string;
    lang: string;
    ts: number;
    iso: string;
    version?: string;
    problemId?: string | null;
  }> = [];

  if (liveCode && typeof liveCode.code === "string") {
    const iso = String(liveCode.updatedAtIso || liveCode.updatedAt || new Date().toISOString());
    candidates.push({
      code: liveCode.code,
      lang: String(liveCode.language || "python"),
      ts: Number(liveCode.updatedAtMs || Date.parse(iso) || Date.now()),
      iso,
      version: typeof liveCode.codeVersion === "string" ? liveCode.codeVersion : undefined,
      problemId: liveCode.problemId ? String(liveCode.problemId) : activePid,
    });
  }
  if (bpCode && typeof bpCode.code === "string") {
    candidates.push({
      code: bpCode.code,
      lang: String(bpCode.language || "python"),
      ts: Date.parse(bpCode.updatedAtIso || "") || 0,
      iso: bpCode.updatedAtIso || "",
      version: bpCode.codeVersion,
      problemId: bpCode.problemId || activePid,
    });
  }
  if (storedDraft && typeof storedDraft.code === "string") {
    candidates.push({
      code: storedDraft.code,
      lang: String(storedDraft.language || "python"),
      ts: Date.parse(storedDraft.updatedAt || "") || 0,
      iso: storedDraft.updatedAt || "",
      problemId: activePid,
    });
  }

  // Prefer matching activePid when present; break timestamp ties cleanly in favor of liveCtx first
  const matching = candidates.filter((c) => !activePid || !c.problemId || c.problemId === activePid);
  const pool = matching.length > 0 ? matching : candidates;
  pool.sort((a, b) => b.ts - a.ts);

  if (pool[0]) {
    chosenCodeText = pool[0].code;
    chosenLang = pool[0].lang;
    chosenUpdatedAt = pool[0].iso || new Date().toISOString();
    chosenCodeVersion = pool[0].version || `cv_${computeStableHash(chosenCodeText)}`;
    if (bpCode && bpCode.code && bpCode.code !== chosenCodeText) {
      prevCode = bpCode.code;
      prevVersion = bpCode.codeVersion || `cv_${computeStableHash(bpCode.code)}`;
    }
  }

  const chosenHash = computeStableHash(chosenCodeText);
  const execFromBp = bpSnap.latestExecution || null;
  const execFromEvent = params.latestCodeExecPayload || null;

  let executionRecord: WorkspaceExecutionRecord | null = null;
  if (execFromBp || execFromEvent || liveCode?.lastRunSummary || storedDraft?.lastRunSummary) {
    const bpExecTs = execFromBp?.executedAtIso ? Date.parse(execFromBp.executedAtIso) || 0 : 0;
    const evExecTs = execFromEvent?.executedAtIso ? Date.parse(String(execFromEvent.executedAtIso)) || 0 : 1;

    if (execFromBp && (!execFromEvent || bpExecTs >= evExecTs)) {
      executionRecord = execFromBp;
    } else if (execFromEvent) {
      const execCodeStr = String(execFromEvent.code || "");
      const execHash = String(execFromEvent.codeHash || computeStableHash(execCodeStr));
      const exitCode = typeof execFromEvent.exitCode === "number" ? execFromEvent.exitCode : null;
      const stderr = sanitizeWorkspaceUntrustedText(execFromEvent.stderr || "", { maxChars: 1400, preserveLines: true });
      const stdout = sanitizeWorkspaceUntrustedText(execFromEvent.stdout || "", { maxChars: 1400, preserveLines: true });
      const timedOut = Boolean(execFromEvent.timedOut);
      const rawTests = Array.isArray(execFromEvent.testResults) ? execFromEvent.testResults : [];
      executionRecord = {
        executionVersion: String(execFromEvent.executionVersion || `ev_${execHash}`),
        executedAtIso: String(execFromEvent.executedAtIso || new Date().toISOString()),
        problemId: execFromEvent.problemId ? String(execFromEvent.problemId) : activePid,
        language: String(execFromEvent.language || chosenLang),
        executedCodeVersion: String(execFromEvent.codeVersion || `cv_${execHash}`),
        executedCodeHash: execHash,
        compilationStatus: classifyExecutionStatus({ exitCode, stderr, timedOut }),
        exitCode,
        timedOut,
        durationMs: Number(execFromEvent.executionTimeMs || 0),
        stdout,
        stderr,
        visibleTestResults: rawTests
          .filter((t: any) => !t?.isHidden)
          .slice(0, 8)
          .map((t: any) => ({
            name: String(t?.name || "Test Case"),
            passed: Boolean(t?.passed),
            ...(t?.input !== undefined ? { input: String(t.input).slice(0, 180) } : {}),
            ...(t?.expected !== undefined ? { expected: String(t.expected).slice(0, 180) } : {}),
            ...(t?.actual !== undefined ? { actual: String(t.actual).slice(0, 180) } : {}),
            ...(t?.error ? { error: sanitizeWorkspaceUntrustedText(t.error, { maxChars: 240 }) } : {}),
          })),
        hiddenTestsSummary: execFromEvent.hiddenTestsSummary || undefined,
      };
    } else {
      const fallbackErr = sanitizeWorkspaceUntrustedText(liveCode?.compilerError || storedDraft?.compilerError || "", {
        maxChars: 1000,
        preserveLines: true,
      });
      const fallbackSummary = String(liveCode?.lastRunSummary || storedDraft?.lastRunSummary || "");
      const execHash = String(liveCode?.executedCodeHash || chosenHash);
      executionRecord = {
        executionVersion: String(liveCode?.executionVersion || `ev_${execHash}`),
        executedAtIso: String(liveCode?.executedAtIso || storedDraft?.updatedAt || new Date().toISOString()),
        problemId: activePid,
        language: chosenLang,
        executedCodeVersion: String(liveCode?.executedCodeVersion || `cv_${execHash}`),
        executedCodeHash: execHash,
        compilationStatus: classifyExecutionStatus({
          exitCode: liveCode?.exitCode ?? storedDraft?.exitCode ?? (fallbackErr ? 1 : 0),
          stderr: fallbackErr,
        }),
        exitCode: liveCode?.exitCode ?? storedDraft?.exitCode ?? null,
        timedOut: false,
        durationMs: Number(liveCode?.executionTimeMs || 0),
        stdout: fallbackSummary ? sanitizeWorkspaceUntrustedText(fallbackSummary, { maxChars: 800 }) : "",
        stderr: fallbackErr,
        visibleTestResults: [],
      };
    }
  }

  // Staleness check: Did the candidate modify code AFTER the recorded execution (or switch to an unexecuted problem)?
  const isExecutionStale = Boolean(
    executionRecord &&
      ((chosenCodeText && executionRecord.executedCodeHash !== chosenHash) ||
        (activePid && executionRecord.problemId && executionRecord.problemId !== activePid))
  );

  const stalenessNotice = !executionRecord
    ? chosenCodeText
      ? "Current editor code has not been executed yet."
      : null
    : isExecutionStale
      ? `STALE EXECUTION WARNING: Last execution (${executionRecord.executionVersion}) ran on code version ${executionRecord.executedCodeVersion}, which differs from the CURRENT editor code (${chosenCodeVersion || chosenHash}). Do NOT treat old stdout/errors as coming from the modified code—ask the candidate to run the updated code.`
      : null;

  const codeSnapshot: WorkspaceCodeSnapshot | null = chosenCodeText || rs.codingProblem
    ? {
        problemId: activePid,
        problemTitle: rs.codingProblem?.title || null,
        language: chosenLang,
        code: chosenCodeText,
        codeVersion: chosenCodeVersion || `cv_${chosenHash}`,
        codeHash: chosenHash,
        lineCount: chosenCodeText ? chosenCodeText.split("\n").length : 0,
        charCount: chosenCodeText.length,
        updatedAtIso: chosenUpdatedAt || new Date().toISOString(),
        previousCodeVersion: prevVersion,
        previousCode: prevCode,
        editedSinceLastRun: isExecutionStale || (!executionRecord && chosenCodeText.length > 0),
      }
    : null;

  const codeDiff = computeCodeDiffSummary(prevCode, chosenCodeText);

  const liveWb = (liveCtx?.whiteboardState && Array.isArray(liveCtx.whiteboardState.nodes)
    ? liveCtx.whiteboardState
    : rs.whiteboardState || params.blueprint?.whiteboardState || null) as
    | { nodes?: any[]; edges?: any[]; lastSimulation?: string; architectureVersion?: string }
    | null;

  const prevWb = bpSnap.architecture?.previousGraph || (bpSnap.architecture ? { nodes: bpSnap.architecture.nodes, edges: bpSnap.architecture.edges } : null);
  const systemDesignView = liveWb
    ? buildStructuredSystemDesignView(liveWb, prevWb && computeStableHash(JSON.stringify(prevWb.nodes)) !== computeStableHash(JSON.stringify(liveWb.nodes || [])) ? prevWb : null)
    : null;

  const workspaceVersion = Math.max(
    Number(bpSnap.workspaceVersion || 0),
    Number(liveCtx?.workspaceVersion || 0),
    1
  );

  return {
    workspaceVersion,
    activeMode,
    codingProblem: buildAllowedCodingProblemSummary(rs.codingProblem),
    systemDesignProblem: rs.systemDesignProblem || null,
    codeSnapshot,
    executionRecord,
    isExecutionStale,
    stalenessNotice,
    codeDiff,
    systemDesignView,
  };
}
