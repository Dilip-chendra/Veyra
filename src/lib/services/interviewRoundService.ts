/**
 * Veyrai Authoritative Interview Round & Mode Transition Service
 *
 * Pure, zero-Node-dependency service shared by Cloudflare Edge workers,
 * Next.js API routes, and client components (`LiveRoom`, `CodeEditorPane`,
 * `SystemDesignCanvas`).
 *
 * Guarantees:
 * - Candidates NEVER supply an interview ID or internal token.
 * - Both voice commands (Cartesia Managed Agent tools & standalone turns) and manual UI
 *   controls route through the exact same policy-checked transition state machine.
 * - Preserves code submissions, whiteboard diagrams, transcript continuity, and timer.
 * - Respects employer-configured allowedRounds, mandatoryRounds, and lockedMode policies.
 */

export type InterviewRoundMode = "avatar" | "coding" | "whiteboard" | "screen";
export type SwitchableRoundMode = "avatar" | "coding" | "whiteboard";

export interface CodingExampleSpec {
  input: string;
  output: string;
  explanation?: string;
}

export interface CodingTestCaseSpec {
  name: string;
  input: string;
  expected: string;
}

export interface CodingProblemSpec {
  id: string;
  title: string;
  difficulty: string;
  focusArea: string;
  statement: string;
  constraints: string[];
  examples: CodingExampleSpec[];
  starterCode: Record<"python" | "javascript" | "typescript" | "go", string>;
  testCases: CodingTestCaseSpec[];
}

export interface SystemDesignProblemSpec {
  id: string;
  title: string;
  difficulty: string;
  focusArea: string;
  prompt: string;
  requirements: string[];
  scaleTargets: string[];
  evaluationFocus: string[];
}

export interface SavedCodeDraft {
  language: string;
  code: string;
  updatedAt: string;
  lastRunSummary?: string;
}

export interface RoundTransitionHistoryEntry {
  from: InterviewRoundMode;
  to: InterviewRoundMode;
  source: "voice_agent" | "voice_turn" | "manual_ui" | "system";
  timestamp: string;
  problemId?: string;
}

export interface InterviewRoundPolicy {
  allowedRounds: SwitchableRoundMode[];
  mandatoryRounds: SwitchableRoundMode[];
  strictMandatoryOrder: boolean;
  lockedMode: boolean;
}

export interface InterviewRoundState {
  activeMode: InterviewRoundMode;
  previousRound: InterviewRoundMode | null;
  allowedRounds: SwitchableRoundMode[];
  mandatoryRounds: SwitchableRoundMode[];
  completedRounds: SwitchableRoundMode[];
  strictMandatoryOrder: boolean;
  lockedMode: boolean;
  codingProblem: CodingProblemSpec | null;
  systemDesignProblem: SystemDesignProblemSpec | null;
  savedCodeByProblem: Record<string, SavedCodeDraft>;
  whiteboardState?: { nodes?: any[]; edges?: any[] } | null;
  history: RoundTransitionHistoryEntry[];
  lastTransitionId?: string | null;
  updatedAt: string;
}

export interface DetectedRoundSwitchIntent {
  targetRound: SwitchableRoundMode | "previous";
  focusArea?: string;
  forceNewProblem: boolean;
  confidence: "HIGH" | "MEDIUM";
}

const ROUND_LABELS: Record<InterviewRoundMode, string> = {
  avatar: "Technical Interview",
  coding: "Coding Round",
  whiteboard: "System Design Round",
  screen: "Screen Share",
};

export function getRoundDisplayName(mode: InterviewRoundMode): string {
  return ROUND_LABELS[mode] || "Technical Interview";
}

/**
 * Strips or rewrites any forbidden AI phrasing requesting internal identifiers or credentials.
 */
export function sanitizeInterviewerSpokenText(text: string): string {
  const raw = String(text || "").trim();
  if (!raw) return raw;

  const forbiddenIdPrompt =
    /(?:what(?:'s| is)|provide|share|give me|enter|send|spell|repeat|need(?:ed)?|validate|missing)[^.?!]{0,80}\b(?:interview[\s_-]?id|session[\s_-]?id|user[\s_-]?id|database[\s_-]?id|api[\s_-]?key|auth(?:entication)?[\s_-]?token)\b/i;

  if (forbiddenIdPrompt.test(raw) || /Missing interviewId/i.test(raw)) {
    return "Your interview session is already connected. Let's continue with our assessment right here.";
  }

  return raw;
}

/**
 * Normalizes any spoken alias, tool parameter, or UI tab ID to a canonical round mode.
 */
export function normalizeRoundTarget(
  rawTarget: string | null | undefined,
  currentMode: InterviewRoundMode = "avatar",
  previousRound: InterviewRoundMode | null = null
): InterviewRoundMode | null {
  const clean = String(rawTarget || "")
    .trim()
    .toLowerCase()
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ");

  if (!clean) return null;

  if (
    clean === "previous" ||
    clean === "previous round" ||
    clean === "last round" ||
    clean === "back" ||
    clean === "resume previous"
  ) {
    if (previousRound && previousRound !== currentMode) {
      return previousRound === "screen" ? "avatar" : previousRound;
    }
    return currentMode === "avatar" ? "avatar" : "avatar";
  }

  if (
    clean === "coding" ||
    clean === "live coding" ||
    clean === "code" ||
    clean === "coding round" ||
    clean === "programming" ||
    clean === "dsa" ||
    clean === "algorithm" ||
    clean === "algorithms"
  ) {
    return "coding";
  }

  if (
    clean === "whiteboard" ||
    clean === "system design" ||
    clean === "system design round" ||
    clean === "design" ||
    clean === "architecture" ||
    clean === "diagram" ||
    clean === "system architecture"
  ) {
    return "whiteboard";
  }

  if (
    clean === "avatar" ||
    clean === "technical" ||
    clean === "technical interview" ||
    clean === "technical round" ||
    clean === "technical discussion" ||
    clean === "technical questions" ||
    clean === "face to face" ||
    clean === "discussion" ||
    clean === "conversation" ||
    clean === "behavioral"
  ) {
    return "avatar";
  }

  if (clean === "screen" || clean === "screen share") {
    return "screen";
  }

  return null;
}

/**
 * Detects genuine natural-language round switching intent without false-triggering
 * when a candidate merely mentions "code" or "system design" inside a technical answer.
 */
export function detectNaturalLanguageRoundSwitch(
  utterance: string,
  currentMode: InterviewRoundMode = "avatar",
  previousRound: InterviewRoundMode | null = null
): DetectedRoundSwitchIntent | null {
  const clean = String(utterance || "").trim();
  if (!clean || clean.length > 260) return null;

  const lower = clean.toLowerCase().replace(/[’']/g, "'");

  // Previous round navigation
  if (
    /\b(?:continue|go back|switch back|return|resume)\b[\w\s]{0,20}\b(?:previous|last|earlier)\s*(?:round|stage|mode|part|section)?\b/.test(
      lower
    )
  ) {
    const resolvedPrev =
      previousRound && previousRound !== currentMode && previousRound !== "screen"
        ? previousRound
        : "avatar";
    return {
      targetRound: resolvedPrev,
      forceNewProblem: false,
      confidence: "HIGH",
    };
  }

  const transitionCue =
    /\b(?:switch|move|go|transition|proceed|jump|head|start|open|begin|enter|change|return|take me|bring up|launch|let's do|lets do|can we do|can we switch|could we switch|want to|would like to|ready for|give me)\b/;

  const codingTarget =
    /\b(?:coding\s*(?:round|problem|question|task|challenge|test|mode|editor|workspace|interview)|live\s*coding|code\s*editor|write\s*(?:some\s*)?code|programming\s*(?:round|problem|task)|to\s*coding)\b/;

  const designTarget =
    /\b(?:system\s*design\s*(?:round|problem|question|task|mode|workspace|interview)?|whiteboard|architecture\s*(?:round|diagram|board|canvas)|design\s*(?:round|problem|workspace))\b/;

  const technicalTarget =
    /\b(?:technical\s*(?:questions?|round|discussion|interview|mode)|face\s*to\s*face|conversational?\s*(?:round|interview|questions?)|q\s*&\s*a|verbal\s*(?:round|interview))\b/;

  const forceNewProblem =
    /\b(?:new|another|different|next)\s+(?:coding|code|system\s*design|architecture)?\s*(?:problem|question|challenge|task)\b/.test(
      lower
    );

  // Direct short imperative like "Coding round", "System design", "Technical questions please"
  const shortDirectCoding =
    /^(?:please\s+)?(?:the\s+)?(?:live\s+)?coding(?:\s+round|\s+mode|\s+problem)?(?:\s+please)?[.!?]?$/.test(
      lower
    );
  const shortDirectDesign =
    /^(?:please\s+)?(?:the\s+)?(?:system\s+design|whiteboard)(?:\s+round|\s+mode|\s+problem)?(?:\s+please)?[.!?]?$/.test(
      lower
    );
  const shortDirectTechnical =
    /^(?:please\s+)?(?:back\s+to\s+)?(?:the\s+)?technical(?:\s+questions?|\s+round|\s+interview|\s+discussion)?(?:\s+please)?[.!?]?$/.test(
      lower
    );

  if (shortDirectCoding || (transitionCue.test(lower) && codingTarget.test(lower))) {
    return {
      targetRound: "coding",
      forceNewProblem,
      confidence: "HIGH",
    };
  }

  if (shortDirectDesign || (transitionCue.test(lower) && designTarget.test(lower))) {
    return {
      targetRound: "whiteboard",
      forceNewProblem,
      confidence: "HIGH",
    };
  }

  if (shortDirectTechnical || (transitionCue.test(lower) && technicalTarget.test(lower))) {
    return {
      targetRound: "avatar",
      forceNewProblem: false,
      confidence: "HIGH",
    };
  }

  if (/^i\s+(?:want|would like)\s+to\s+(?:write|do)\s+(?:some\s+)?code\b/.test(lower)) {
    return {
      targetRound: "coding",
      forceNewProblem,
      confidence: "HIGH",
    };
  }

  return null;
}

const CODING_PROBLEMS: Record<string, CodingProblemSpec[]> = {
  backend: [
    {
      id: "rate_limiter_sliding_window",
      title: "Sliding Window API Rate Limiter",
      difficulty: "MEDIUM",
      focusArea: "Backend Systems & Concurrency",
      statement:
        "Implement an in-memory per-client request rate limiter `allow_request(client_id, timestamp_ms, max_requests, window_ms)` that permits at most `max_requests` requests inside any rolling `window_ms` interval ending at `timestamp_ms`. Expired timestamps outside `(timestamp_ms - window_ms, timestamp_ms]` must be evicted so memory stays bounded.",
      constraints: [
        "1 <= max_requests <= 10,000",
        "1 <= window_ms <= 3,600,000",
        "Timestamps for a given client_id arrive in non-decreasing order",
        "Target O(1) amortized time per request for eviction",
      ],
      examples: [
        {
          input: 'allow("u1", 100, 2, 1000) -> True, allow("u1", 200, 2, 1000) -> True, allow("u1", 500, 2, 1000) -> False',
          output: "[True, True, False]",
          explanation: "The 3rd request at t=500 falls inside the active [100, 1100) window.",
        },
        {
          input: 'allow("u1", 1105, 2, 1000) -> True',
          output: "True",
          explanation: "The t=100 request expired before t=1105, freeing capacity.",
        },
      ],
      starterCode: {
        python: `from collections import deque

class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_ms: int):
        self.max_requests = max_requests
        self.window_ms = window_ms
        self.buckets = {}

    def allow_request(self, client_id: str, timestamp_ms: int) -> bool:
        # TODO: Evict expired timestamps outside (timestamp_ms - window_ms, timestamp_ms]
        # and admit the request iff count < max_requests.
        return False

limiter = SlidingWindowRateLimiter(2, 1000)
print("Sample 1:", [
    limiter.allow_request("u1", 100),
    limiter.allow_request("u1", 200),
    limiter.allow_request("u1", 500),
    limiter.allow_request("u1", 1105),
])  # Expected: [True, True, False, True]
`,
        javascript: `class SlidingWindowRateLimiter {
  constructor(maxRequests, windowMs) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }

  allowRequest(clientId, timestampMs) {
    // TODO: Evict expired timestamps outside (timestampMs - windowMs, timestampMs]
    return false;
  }
}

const limiter = new SlidingWindowRateLimiter(2, 1000);
console.log([
  limiter.allowRequest("u1", 100),
  limiter.allowRequest("u1", 200),
  limiter.allowRequest("u1", 500),
  limiter.allowRequest("u1", 1105),
]); // Expected: [true, true, false, true]
`,
        typescript: `class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();
  constructor(private readonly maxRequests: number, private readonly windowMs: number) {}

  allowRequest(clientId: string, timestampMs: number): boolean {
    // TODO: Evict expired timestamps outside (timestampMs - windowMs, timestampMs]
    return false;
  }
}

const limiter = new SlidingWindowRateLimiter(2, 1000);
console.log([
  limiter.allowRequest("u1", 100),
  limiter.allowRequest("u1", 200),
  limiter.allowRequest("u1", 500),
  limiter.allowRequest("u1", 1105),
]);
`,
        go: `package main

import "fmt"

type SlidingWindowRateLimiter struct {
    maxRequests int
    windowMs    int64
    buckets     map[string][]int64
}

func NewRateLimiter(maxRequests int, windowMs int64) *SlidingWindowRateLimiter {
    return &SlidingWindowRateLimiter{
        maxRequests: maxRequests,
        windowMs:    windowMs,
        buckets:     make(map[string][]int64),
    }
}

func (r *SlidingWindowRateLimiter) AllowRequest(clientID string, timestampMs int64) bool {
    // TODO: Evict expired timestamps and enforce limit
    return false
}

func main() {
    rl := NewRateLimiter(2, 1000)
    fmt.Println(rl.AllowRequest("u1", 100), rl.AllowRequest("u1", 200), rl.AllowRequest("u1", 500), rl.AllowRequest("u1", 1105))
}
`,
      },
      testCases: [
        { name: "Burst limit enforced", input: "u1 @ 100,200,500 (cap=2, win=1000)", expected: "True, True, False" },
        { name: "Window slide recovery", input: "u1 @ 1105", expected: "True" },
      ],
    },
    {
      id: "ttl_lru_cache",
      title: "Thread-Safe TTL + LRU Cache",
      difficulty: "MEDIUM",
      focusArea: "Data Structures & Caching",
      statement:
        "Design a key-value cache supporting `get(key, now_ms)` and `put(key, value, ttl_ms, now_ms)` with capacity `N`. Reading a live key promotes it to most recently used; expired keys must return `-1` / `None` and not consume capacity upon insertion.",
      constraints: [
        "1 <= capacity <= 5,000",
        "All keys and values are strings or integers",
        "Aim for O(1) time complexity for both get and put operations",
      ],
      examples: [
        {
          input: 'put("a", 1, ttl=500, now=0), put("b", 2, ttl=500, now=10), get("a", now=200)',
          output: "1",
        },
        {
          input: 'get("a", now=600)',
          output: "-1 (expired)",
        },
      ],
      starterCode: {
        python: `from collections import OrderedDict

class TtlLruCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.store = OrderedDict()

    def get(self, key: str, now_ms: int) -> int:
        # TODO: Return -1 if missing or expired; otherwise move to MRU and return value
        return -1

    def put(self, key: str, value: int, ttl_ms: int, now_ms: int) -> None:
        # TODO: Insert/update entry with expires_at = now_ms + ttl_ms and evict LRU if full
        pass

cache = TtlLruCache(2)
cache.put("a", 10, 500, 0)
cache.put("b", 20, 500, 10)
print("Live get a:", cache.get("a", 200))   # Expected: 10
cache.put("c", 30, 500, 250)               # Evicts "b" because "a" was accessed recently
print("Evicted b:", cache.get("b", 260))   # Expected: -1
print("Expired a:", cache.get("a", 600))   # Expected: -1
`,
        javascript: `class TtlLruCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.store = new Map();
  }
  get(key, nowMs) {
    // TODO: Return -1 if missing/expired, else refresh recency and return value
    return -1;
  }
  put(key, value, ttlMs, nowMs) {
    // TODO: Upsert with expiration and evict LRU when over capacity
  }
}

const cache = new TtlLruCache(2);
cache.put("a", 10, 500, 0);
cache.put("b", 20, 500, 10);
console.log("Live get a:", cache.get("a", 200));
`,
        typescript: `class TtlLruCache {
  private store = new Map<string, { value: number; expiresAt: number }>();
  constructor(private readonly capacity: number) {}
  get(key: string, nowMs: number): number {
    // TODO
    return -1;
  }
  put(key: string, value: number, ttlMs: number, nowMs: number): void {
    // TODO
  }
}

const cache = new TtlLruCache(2);
cache.put("a", 10, 500, 0);
console.log(cache.get("a", 200));
`,
        go: `package main

import "fmt"

func main() {
    fmt.Println("Implement TtlLruCache with O(1) get and put")
}
`,
      },
      testCases: [
        { name: "LRU promotion", input: "put(a,10), put(b,20), get(a), put(c,30) -> get(b)", expected: "-1" },
        { name: "TTL expiration", input: "get(a) after ttl", expected: "-1" },
      ],
    },
  ],
  ai: [
    {
      id: "top_k_chunk_dedup_ranker",
      title: "Top-K Context Chunk Deduplicator & Scorer",
      difficulty: "MEDIUM",
      focusArea: "AI / LLM Retrieval Pipelines",
      statement:
        "Given retrieved RAG chunks `[(doc_id, chunk_id, score, token_count)]` and a context `token_budget`, select the highest-scoring non-duplicate chunks (`doc_id` may appear at most `max_per_doc` times) without exceeding `token_budget`. Return selected `chunk_id`s ordered by score descending.",
      constraints: [
        "Preserve deterministic tie-breaking by chunk_id ascending when scores are equal",
        "Never exceed token_budget",
        "Skip chunks with invalid or zero token_count",
      ],
      examples: [
        {
          input: 'chunks=[("d1","c1",0.92,120),("d1","c2",0.89,100),("d2","c3",0.85,150)], budget=280, max_per_doc=1',
          output: '["c1", "c3"]',
        },
      ],
      starterCode: {
        python: `def select_context_chunks(chunks, token_budget: int, max_per_doc: int = 1):
    """
    chunks: list of tuples (doc_id, chunk_id, score, token_count)
    Returns list of selected chunk_ids ordered by score descending.
    """
    # TODO: Sort by (-score, chunk_id), enforce max_per_doc and token_budget
    return []

sample = [
    ("doc1", "c1", 0.92, 120),
    ("doc1", "c2", 0.89, 100),
    ("doc2", "c3", 0.85, 150),
    ("doc3", "c4", 0.70, 90),
]
print("Selected:", select_context_chunks(sample, 280, 1))  # Expected: ['c1', 'c3']
`,
        javascript: `function selectContextChunks(chunks, tokenBudget, maxPerDoc = 1) {
  // chunks: [{ docId, chunkId, score, tokenCount }]
  return [];
}

console.log(selectContextChunks([
  { docId: "doc1", chunkId: "c1", score: 0.92, tokenCount: 120 },
  { docId: "doc1", chunkId: "c2", score: 0.89, tokenCount: 100 },
  { docId: "doc2", chunkId: "c3", score: 0.85, tokenCount: 150 },
], 280, 1));
`,
        typescript: `interface Chunk { docId: string; chunkId: string; score: number; tokenCount: number; }
function selectContextChunks(chunks: Chunk[], tokenBudget: number, maxPerDoc = 1): string[] {
  // TODO
  return [];
}
console.log(selectContextChunks([], 280, 1));
`,
        go: `package main
import "fmt"
func main() { fmt.Println("Implement Top-K chunk selector within token_budget") }
`,
      },
      testCases: [
        { name: "Doc diversity + budget", input: "budget=280, max_per_doc=1", expected: "['c1', 'c3']" },
      ],
    },
  ],
  frontend: [
    {
      id: "async_request_deduper_scheduler",
      title: "Bounded Concurrency Task Queue & Deduplicator",
      difficulty: "MEDIUM",
      focusArea: "Frontend & TypeScript Async Systems",
      statement:
        "Implement `runWithLimit(tasks, limit)` to execute async task factories with at most `limit` concurrent executions while preserving output order matching the input array. If a task rejects, capture `{ status: 'rejected', reason }` without aborting remaining tasks.",
      constraints: [
        "1 <= limit <= tasks.length (or handle limit >= tasks.length cleanly)",
        "Output order must match original task indices",
        "No more than `limit` tasks may run simultaneously",
      ],
      examples: [
        {
          input: "tasks=[t0, t1, t2, t3], limit=2",
          output: '[{status:"fulfilled",value:...}, ...]',
        },
      ],
      starterCode: {
        python: `def schedule_batches(durations_ms, limit: int):
    """
    Simulate earliest completion time scheduling across 'limit' workers.
    Returns total elapsed ms to finish all tasks.
    """
    # TODO: Use worker finish-time tracking (greedy min-heap)
    return 0

print("Total time:", schedule_batches([100, 50, 80, 30], 2))  # Expected: 130
`,
        javascript: `async function runWithLimit(tasks, limit) {
  // TODO: Maintain worker pool of size Math.min(limit, tasks.length)
  // and preserve result index ordering.
  return [];
}

const mk = (v, ms) => () => new Promise((res) => setTimeout(() => res(v), ms));
runWithLimit([mk("a", 30), mk("b", 10), mk("c", 20)], 2).then(console.log);
`,
        typescript: `type TaskResult<T> = { status: "fulfilled"; value: T } | { status: "rejected"; reason: unknown };

async function runWithLimit<T>(tasks: Array<() => Promise<T>>, limit: number): Promise<TaskResult<T>[]> {
  // TODO
  return [];
}
console.log(typeof runWithLimit);
`,
        go: `package main
import "fmt"
func main() { fmt.Println("Implement bounded worker pool preserving output order") }
`,
      },
      testCases: [
        { name: "Concurrency cap", input: "3 tasks, limit=2", expected: "Order preserved" },
      ],
    },
  ],
};

const SYSTEM_DESIGN_PROBLEMS: Record<string, SystemDesignProblemSpec> = {
  backend: {
    id: "sd_distributed_interview_telemetry",
    title: "Multi-Region Real-Time Webhook & Event Delivery Platform",
    difficulty: "SENIOR / STAFF",
    focusArea: "Distributed Systems & Reliability",
    prompt:
      "Design a multi-tenant event ingestion and webhook delivery system capable of processing 50,000 events/sec with at-least-once delivery, per-tenant ordering guarantees, exponential backoff retries, dead-letter isolation, and HMAC-SHA256 signature verification without letting one slow customer starve others.",
    requirements: [
      "Ingress API with idempotency keys and payload schema validation",
      "Tenant-isolated worker queues to prevent noisy-neighbor starvation",
      "SSRF-safe outbound dispatch, circuit breaking for failing endpoints, and DLQ replay",
      "Delivery audit trail with p95/p99 latency observability",
    ],
    scaleTargets: ["50k events/sec burst ingress", "p99 ingress ACK < 25ms", "99.95% delivery SLA"],
    evaluationFocus: ["Partitioning & backpressure", "Idempotency & ordering", "Failure isolation", "Database/queue tradeoffs"],
  },
  ai: {
    id: "sd_low_latency_voice_ai_orchestrator",
    title: "Sub-300ms Full-Duplex Voice AI Assessment & Code Execution Platform",
    difficulty: "SENIOR / STAFF",
    focusArea: "AI Infrastructure & Real-Time Streaming",
    prompt:
      "Design the real-time architecture for a voice + live-coding assessment platform supporting thousands of concurrent WebSocket sessions, instant user barge-in interruption, stateful turn persistence, sandboxed code execution, and strict multi-tenant data isolation.",
    requirements: [
      "Full-duplex audio streaming with sub-300ms turn latency and barge-in cancellation",
      "Stateful turn/question synchronization across voice AI, UI tools, and PostgreSQL",
      "Untrusted code execution isolation (CPU/memory/network limits) with deterministic test grading",
      "Zero cross-tenant leakage and automatic recording redaction after transcript persistence",
    ],
    scaleTargets: ["10k concurrent WebSocket rooms", "< 300ms voice TTFB", "Zero split-brain round state"],
    evaluationFocus: ["Streaming state sync", "Tool call idempotency", "Sandbox isolation", "Graceful degradation"],
  },
  frontend: {
    id: "sd_collaborative_realtime_workspace",
    title: "Low-Latency Collaborative Code & Architecture Canvas Platform",
    difficulty: "SENIOR",
    focusArea: "Frontend Systems & Real-Time Sync",
    prompt:
      "Design the client and edge synchronization architecture for a real-time technical workspace combining Monaco code editing, live whiteboard diagrams, voice telemetry, and offline/refresh state recovery across desktop and mobile devices.",
    requirements: [
      "Conflict-safe state synchronization across tabs, reconnects, and browser refreshes",
      "Optimistic UI updates with authoritative backend reconciliation",
      "Bandwidth-efficient diff/snapshot persistence",
      "Responsive layout decoupling heavy editor bundles for fast initial load",
    ],
    scaleTargets: ["60fps canvas pan/drag", "< 100ms local interaction", "Zero state loss on reload"],
    evaluationFocus: ["State reconciliation", "Offline/refresh recovery", "Edge caching", "Performance budgets"],
  },
};

function detectRoleTrack(role: string, focusArea?: string): "ai" | "frontend" | "backend" {
  const combined = `${role || ""} ${focusArea || ""}`.toLowerCase();
  if (/\b(ai|llm|ml|machine learning|rag|nlp|gen\s*ai|agent)\b/.test(combined)) {
    return "ai";
  }
  if (/\b(frontend|front-end|react|ui|next\.js|web\s*developer)\b/.test(combined)) {
    return "frontend";
  }
  return "backend";
}

function normalizeCandidateChallengeFromBlueprint(
  raw: any,
  idx: number,
  role: string
): CodingProblemSpec | null {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title || `Coding Challenge ${idx + 1}`).trim();
  const statement = String(raw.prompt || raw.statement || raw.description || "").trim();
  if (!title && !statement) return null;
  const fnHint = title.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "solve";
  const starterPy =
    raw.starterCode?.python ||
    `def ${fnHint}(*args):\n    # ${title}\n    # TODO: Implement solution\n    pass\n`;
  const starterJs =
    raw.starterCode?.javascript ||
    `function ${fnHint.replace(/_([a-z])/g, (_, c) => c.toUpperCase())}(...args) {\n  // TODO: Implement solution\n}\n`;
  const starterTs =
    raw.starterCode?.typescript ||
    `function ${fnHint.replace(/_([a-z])/g, (_, c) => c.toUpperCase())}(...args: unknown[]): unknown {\n  // TODO: Implement solution\n  return null;\n}\n`;
  const starterGo =
    raw.starterCode?.go ||
    `package main\nimport "fmt"\nfunc main() { fmt.Println("${title.replace(/"/g, "")}") }\n`;

  return {
    id: String(raw.id || `bp_code_${idx + 1}`),
    title,
    difficulty: String(raw.difficulty || "MEDIUM"),
    focusArea: String(raw.focusArea || raw.topic || role || "Software Engineering"),
    statement: statement || `Implement a clean solution for ${title}.`,
    constraints: Array.isArray(raw.constraints)
      ? raw.constraints.map((c: any) => String(c))
      : ["Write clean, production-grade code and handle edge cases."],
    examples: Array.isArray(raw.examples) ? raw.examples : [],
    starterCode: {
      python: starterPy,
      javascript: starterJs,
      typescript: starterTs,
      go: starterGo,
    },
    testCases: Array.isArray(raw.testCases)
      ? raw.testCases.map((t: any, tIdx: number) => ({
          name: String(t.name || `Test ${tIdx + 1}`),
          input: String(t.input || ""),
          expected: String(t.expected || ""),
        }))
      : [],
  };
}

export function buildCodingProblemForRole(
  role: string,
  focusArea?: string,
  _difficulty?: string,
  blueprint?: Record<string, any> | null,
  excludeIds: string[] = []
): CodingProblemSpec {
  const customList = Array.isArray(blueprint?.codingChallenges)
    ? blueprint!.codingChallenges
        .map((c: any, idx: number) => normalizeCandidateChallengeFromBlueprint(c, idx, role))
        .filter((x): x is CodingProblemSpec => Boolean(x))
    : [];

  if (customList.length > 0) {
    const fresh = customList.find((p) => !excludeIds.includes(p.id));
    return fresh || customList[0];
  }

  const track = detectRoleTrack(role, focusArea);
  const candidates = [
    ...(CODING_PROBLEMS[track] || []),
    ...CODING_PROBLEMS.backend,
    ...CODING_PROBLEMS.ai,
    ...CODING_PROBLEMS.frontend,
  ];
  const fresh = candidates.find((p) => !excludeIds.includes(p.id));
  const selected = fresh || candidates[0];
  return {
    ...selected,
    focusArea: focusArea?.trim() ? focusArea.trim() : selected.focusArea,
  };
}

export function buildSystemDesignProblemForRole(
  role: string,
  focusArea?: string,
  _difficulty?: string,
  blueprint?: Record<string, any> | null
): SystemDesignProblemSpec {
  const bpPrompt = blueprint?.systemDesignPrompt;
  if (bpPrompt && typeof bpPrompt === "object" && (bpPrompt.title || bpPrompt.prompt)) {
    return {
      id: String(bpPrompt.id || "bp_system_design"),
      title: String(bpPrompt.title || "Architecture & System Design"),
      difficulty: String(bpPrompt.difficulty || "SENIOR"),
      focusArea: String(bpPrompt.focusArea || focusArea || role || "System Architecture"),
      prompt: String(bpPrompt.prompt || bpPrompt.description || ""),
      requirements: Array.isArray(bpPrompt.requirements)
        ? bpPrompt.requirements.map((r: any) => String(r))
        : ["Define core components, storage, caching, and failure recovery."],
      scaleTargets: Array.isArray(bpPrompt.scaleTargets)
        ? bpPrompt.scaleTargets.map((s: any) => String(s))
        : ["High availability", "Low p99 latency"],
      evaluationFocus: Array.isArray(bpPrompt.evaluationFocus)
        ? bpPrompt.evaluationFocus.map((f: any) => String(f))
        : ["Scalability", "Data consistency", "Failure modes"],
    };
  }

  const track = detectRoleTrack(role, focusArea);
  const base = SYSTEM_DESIGN_PROBLEMS[track] || SYSTEM_DESIGN_PROBLEMS.backend;
  return {
    ...base,
    focusArea: focusArea?.trim() ? focusArea.trim() : base.focusArea,
  };
}

export function resolveRoundPolicyFromBlueprint(
  interviewType: string,
  blueprint?: Record<string, any> | null
): InterviewRoundPolicy {
  const rawPolicy = (blueprint?.roundPolicy && typeof blueprint.roundPolicy === "object"
    ? blueprint.roundPolicy
    : {}) as Record<string, any>;

  const normalizeList = (arr: unknown): SwitchableRoundMode[] => {
    if (!Array.isArray(arr)) return [];
    const out: SwitchableRoundMode[] = [];
    for (const item of arr) {
      const m = normalizeRoundTarget(String(item || ""));
      if (m === "avatar" || m === "coding" || m === "whiteboard") {
        if (!out.includes(m)) out.push(m);
      }
    }
    return out;
  };

  const explicitAllowed = normalizeList(rawPolicy.allowedRounds);
  const mandatoryRounds = normalizeList(rawPolicy.mandatoryRounds);
  const lockedMode = Boolean(rawPolicy.lockedMode ?? blueprint?.lockedMode ?? blueprint?.strictSingleRound);

  const typeUpper = String(interviewType || "TECHNICAL").toUpperCase();
  const initialRound: SwitchableRoundMode =
    typeUpper === "CODING"
      ? "coding"
      : typeUpper === "SYSTEM_DESIGN"
        ? "whiteboard"
        : "avatar";

  let allowedRounds: SwitchableRoundMode[] =
    explicitAllowed.length > 0
      ? explicitAllowed
      : lockedMode
        ? [initialRound]
        : ["avatar", "coding", "whiteboard"];

  // Ensure mandatory rounds are included in allowedRounds if policy didn't explicitly omit them
  if (explicitAllowed.length === 0) {
    for (const m of mandatoryRounds) {
      if (!allowedRounds.includes(m)) allowedRounds.push(m);
    }
  }

  return {
    allowedRounds,
    mandatoryRounds,
    strictMandatoryOrder: Boolean(rawPolicy.strictMandatoryOrder),
    lockedMode,
  };
}

export function hydrateRoundStateFromBlueprint(
  interviewType: string,
  role: string,
  difficulty: string,
  blueprint?: Record<string, any> | null
): InterviewRoundState {
  const bp = blueprint && typeof blueprint === "object" ? blueprint : {};
  const policy = resolveRoundPolicyFromBlueprint(interviewType, bp);
  const existing = (bp.roundState && typeof bp.roundState === "object" ? bp.roundState : {}) as Partial<InterviewRoundState>;

  const typeUpper = String(interviewType || "TECHNICAL").toUpperCase();
  const defaultInitial: SwitchableRoundMode =
    typeUpper === "CODING"
      ? "coding"
      : typeUpper === "SYSTEM_DESIGN"
        ? "whiteboard"
        : "avatar";

  const activeRaw = existing.activeMode
    ? normalizeRoundTarget(existing.activeMode, "avatar", existing.previousRound || null)
    : null;
  const activeMode: InterviewRoundMode =
    activeRaw && (activeRaw === "screen" || policy.allowedRounds.includes(activeRaw as SwitchableRoundMode))
      ? activeRaw
      : policy.allowedRounds.includes(defaultInitial)
        ? defaultInitial
        : policy.allowedRounds[0] || "avatar";

  const codingProblem =
    existing.codingProblem ||
    (activeMode === "coding" ? buildCodingProblemForRole(role, undefined, difficulty, bp) : null);

  const systemDesignProblem =
    existing.systemDesignProblem ||
    (activeMode === "whiteboard" ? buildSystemDesignProblemForRole(role, undefined, difficulty, bp) : null);

  return {
    activeMode,
    previousRound: existing.previousRound || null,
    allowedRounds: policy.allowedRounds,
    mandatoryRounds: policy.mandatoryRounds,
    completedRounds: Array.isArray(existing.completedRounds)
      ? existing.completedRounds
      : [],
    strictMandatoryOrder: policy.strictMandatoryOrder,
    lockedMode: policy.lockedMode,
    codingProblem,
    systemDesignProblem,
    savedCodeByProblem:
      existing.savedCodeByProblem && typeof existing.savedCodeByProblem === "object"
        ? existing.savedCodeByProblem
        : {},
    whiteboardState: existing.whiteboardState || bp.whiteboardState || null,
    history: Array.isArray(existing.history) ? existing.history : [],
    lastTransitionId: existing.lastTransitionId || null,
    updatedAt: existing.updatedAt || new Date().toISOString(),
  };
}

export interface RoundTransitionInput {
  interviewType: string;
  role: string;
  difficulty: string;
  blueprint: Record<string, any>;
  targetRoundRaw: string;
  source: "voice_agent" | "voice_turn" | "manual_ui" | "system";
  focusArea?: string;
  forceNewProblem?: boolean;
  transitionId?: string;
  currentCodeState?: {
    problemId?: string;
    language?: string;
    code?: string;
    lastRunSummary?: string;
  } | null;
  currentWhiteboardState?: { nodes?: any[]; edges?: any[] } | null;
}

export interface RoundTransitionOutcome {
  ok: boolean;
  blockedByPolicy?: boolean;
  code?: string;
  error?: string;
  idempotent?: boolean;
  activeMode: InterviewRoundMode;
  previousRound: InterviewRoundMode | null;
  roundState: InterviewRoundState;
  updatedBlueprint: Record<string, any>;
  codingProblem: CodingProblemSpec | null;
  systemDesignProblem: SystemDesignProblemSpec | null;
  authoritativeSpokenPrompt: string;
}

export function applyRoundTransitionToBlueprint(
  input: RoundTransitionInput
): RoundTransitionOutcome {
  const bp: Record<string, any> = { ...(input.blueprint || {}) };
  const state = hydrateRoundStateFromBlueprint(
    input.interviewType,
    input.role,
    input.difficulty,
    bp
  );

  const nowIso = new Date().toISOString();

  // Always preserve submitted/edited code & whiteboard drafts even before checking transition
  if (input.currentCodeState?.code !== undefined && input.currentCodeState.code !== null) {
    const pid =
      input.currentCodeState.problemId ||
      state.codingProblem?.id ||
      "default_coding_problem";
    state.savedCodeByProblem = {
      ...state.savedCodeByProblem,
      [pid]: {
        language: String(input.currentCodeState.language || "python"),
        code: String(input.currentCodeState.code),
        updatedAt: nowIso,
        ...(input.currentCodeState.lastRunSummary
          ? { lastRunSummary: String(input.currentCodeState.lastRunSummary).slice(0, 400) }
          : {}),
      },
    };
  }

  if (input.currentWhiteboardState && Array.isArray(input.currentWhiteboardState.nodes)) {
    state.whiteboardState = input.currentWhiteboardState;
    bp.whiteboardState = input.currentWhiteboardState;
  }

  // Deduplicate identical replay by explicit transitionId
  if (input.transitionId && state.lastTransitionId === input.transitionId) {
    bp.roundState = state;
    return {
      ok: true,
      idempotent: true,
      activeMode: state.activeMode,
      previousRound: state.previousRound,
      roundState: state,
      updatedBlueprint: bp,
      codingProblem: state.codingProblem,
      systemDesignProblem: state.systemDesignProblem,
      authoritativeSpokenPrompt: `Continuing in the ${getRoundDisplayName(state.activeMode)}.`,
    };
  }

  const normalizedTarget = normalizeRoundTarget(
    input.targetRoundRaw,
    state.activeMode,
    state.previousRound
  );

  if (!normalizedTarget) {
    return {
      ok: false,
      code: "INVALID_TARGET_ROUND",
      error: "Unsupported interview round requested. Choose Technical, Coding, or System Design.",
      activeMode: state.activeMode,
      previousRound: state.previousRound,
      roundState: state,
      updatedBlueprint: bp,
      codingProblem: state.codingProblem,
      systemDesignProblem: state.systemDesignProblem,
      authoritativeSpokenPrompt:
        "I couldn't recognize that round name. We can stay here or switch to Technical Interview, Coding Round, or System Design.",
    };
  }

  // Policy checks for switchable rounds
  if (normalizedTarget !== "screen") {
    if (!state.allowedRounds.includes(normalizedTarget)) {
      const allowedNames = state.allowedRounds.map((r) => getRoundDisplayName(r)).join(", ");
      const msg = state.lockedMode
        ? `This employer-configured assessment is restricted to ${allowedNames}.`
        : `${getRoundDisplayName(normalizedTarget)} is not enabled by the organization policy for this assessment.`;
      return {
        ok: false,
        blockedByPolicy: true,
        code: "ROUND_RESTRICTED",
        error: msg,
        activeMode: state.activeMode,
        previousRound: state.previousRound,
        roundState: state,
        updatedBlueprint: bp,
        codingProblem: state.codingProblem,
        systemDesignProblem: state.systemDesignProblem,
        authoritativeSpokenPrompt: `${msg} Let's continue in our current round.`,
      };
    }

    if (state.strictMandatoryOrder && normalizedTarget !== state.activeMode) {
      const currentIdx = state.mandatoryRounds.indexOf(state.activeMode as SwitchableRoundMode);
      const targetIdx = state.mandatoryRounds.indexOf(normalizedTarget);
      if (
        currentIdx >= 0 &&
        (targetIdx === -1 || targetIdx > currentIdx) &&
        !state.completedRounds.includes(state.activeMode as SwitchableRoundMode)
      ) {
        const msg = `Please complete the mandatory ${getRoundDisplayName(state.activeMode)} requirements before moving forward.`;
        return {
          ok: false,
          blockedByPolicy: true,
          code: "MANDATORY_ROUND_INCOMPLETE",
          error: msg,
          activeMode: state.activeMode,
          previousRound: state.previousRound,
          roundState: state,
          updatedBlueprint: bp,
          codingProblem: state.codingProblem,
          systemDesignProblem: state.systemDesignProblem,
          authoritativeSpokenPrompt: msg,
        };
      }
    }
  }

  // Idempotent if already in target round and not requesting a fresh problem
  if (normalizedTarget === state.activeMode && !input.forceNewProblem) {
    if (normalizedTarget === "coding" && !state.codingProblem) {
      state.codingProblem = buildCodingProblemForRole(
        input.role,
        input.focusArea,
        input.difficulty,
        bp
      );
    } else if (normalizedTarget === "whiteboard" && !state.systemDesignProblem) {
      state.systemDesignProblem = buildSystemDesignProblemForRole(
        input.role,
        input.focusArea,
        input.difficulty,
        bp
      );
    }
    state.updatedAt = nowIso;
    if (input.transitionId) state.lastTransitionId = input.transitionId;
    bp.roundState = state;

    const spokenPrompt =
      normalizedTarget === "coding" && state.codingProblem
        ? `We're already in the Live Coding workspace with "${state.codingProblem.title}". You can write and run your solution right there.`
        : normalizedTarget === "whiteboard" && state.systemDesignProblem
          ? `We're already in the System Design workspace for "${state.systemDesignProblem.title}". Map out your components and explain your scaling trade-offs.`
          : "We're already in the Technical Discussion round. Feel free to continue your explanation.";

    return {
      ok: true,
      idempotent: true,
      activeMode: state.activeMode,
      previousRound: state.previousRound,
      roundState: state,
      updatedBlueprint: bp,
      codingProblem: state.codingProblem,
      systemDesignProblem: state.systemDesignProblem,
      authoritativeSpokenPrompt: spokenPrompt,
    };
  }

  // Perform transition
  const prevMode = state.activeMode;
  if (prevMode !== normalizedTarget) {
    state.previousRound = prevMode;
  }
  state.activeMode = normalizedTarget;
  state.updatedAt = nowIso;
  if (input.transitionId) state.lastTransitionId = input.transitionId;

  let activeProblemId: string | undefined;
  let authoritativeSpokenPrompt = "";

  if (normalizedTarget === "coding") {
    const exclude = input.forceNewProblem && state.codingProblem ? [state.codingProblem.id] : [];
    if (!state.codingProblem || input.forceNewProblem) {
      state.codingProblem = buildCodingProblemForRole(
        input.role,
        input.focusArea,
        input.difficulty,
        bp,
        exclude
      );
    }
    activeProblemId = state.codingProblem.id;
    authoritativeSpokenPrompt = `I've switched us to the Coding Round and loaded "${state.codingProblem.title}" in your editor. Review the problem statement, constraints, and examples, and walk me through your complexity and implementation as you code.`;
  } else if (normalizedTarget === "whiteboard") {
    if (!state.systemDesignProblem || input.forceNewProblem) {
      state.systemDesignProblem = buildSystemDesignProblemForRole(
        input.role,
        input.focusArea,
        input.difficulty,
        bp
      );
    }
    activeProblemId = state.systemDesignProblem.id;
    authoritativeSpokenPrompt = `I've opened the System Design whiteboard for "${state.systemDesignProblem.title}". Start by mapping out the ingress, data stores, and scaling bottlenecks while walking me through your architectural trade-offs.`;
  } else {
    authoritativeSpokenPrompt =
      "I've switched us back to the Technical Interview view while keeping your code and architecture notes saved. Let's pick up our technical discussion—what engineering trade-off would you like to walk through next?";
  }

  state.history = [
    ...state.history.slice(-29),
    {
      from: prevMode,
      to: normalizedTarget,
      source: input.source,
      timestamp: nowIso,
      ...(activeProblemId ? { problemId: activeProblemId } : {}),
    },
  ];
  bp.roundState = state;

  return {
    ok: true,
    idempotent: false,
    activeMode: state.activeMode,
    previousRound: state.previousRound,
    roundState: state,
    updatedBlueprint: bp,
    codingProblem: state.codingProblem,
    systemDesignProblem: state.systemDesignProblem,
    authoritativeSpokenPrompt,
  };
}
