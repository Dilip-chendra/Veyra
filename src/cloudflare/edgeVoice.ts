import { verifyEdgeSession } from "./edgeAuth.ts";
import { canAccessEdgeInterviewStrict, enforceEdgeOrgExecutionPolicy } from "./edgeTenant.ts";
import { isFounderActor } from "../lib/services/tenantAccessService.ts";
import {
  type EdgeEnv,
  type EdgeExecutionContext,
  PRIVATE_NO_STORE_HEADERS,
  getSql,
  getEnvVar,
  getClientIp,
  sha256Hex,
  constantTimeEqualHex,
  jsonResponse,
  generateId,
} from "./edgeShared.ts";
import {
  INTERVIEW_BRAIN_CLIENT_TOOLS,
  buildManagedAgentEdgeInstructions,
} from "../lib/ai/managedAgentToolSpecs.ts";
import {
  buildSessionGroundingLedger,
  formatRoleWithExperience,
  normalizeInterviewerRoleText,
} from "../lib/ai/contextGroundingEngine.ts";
import {
  hydrateRoundStateFromBlueprint,
  sanitizeRoundStateForClient,
} from "../lib/services/interviewRoundService.ts";
import { CodeExecutionService } from "../lib/services/codeExecutionService.ts";
import {
  classifyExecutionStatus,
  computeStableHash,
  sanitizeWorkspaceUntrustedText,
  type WorkspaceExecutionRecord,
} from "../lib/ai/workspaceContextBridge.ts";
import {
  CARTESIA_API_VERSION as POLICY_CARTESIA_API_VERSION,
  createTraceId,
  loadEdgeAIPolicyConfig,
  recordExecutionTraceSql,
  selectCartesiaVoiceModel,
} from "../lib/ai/cartesiaAIGateway.ts";

const CARTESIA_BASE_URL = "https://api.cartesia.ai";
const CARTESIA_WS_BASE_URL = "wss://api.cartesia.ai";
const CARTESIA_API_VERSION = POLICY_CARTESIA_API_VERSION;
const CARTESIA_TTS_MODEL = "sonic-3.6";
const CARTESIA_STT_MODEL = "ink-2";

const DEFAULT_MARCUS_VOICE_ID = "c0f43c66-9f21-4034-b485-8f1d3340d759";
const DEFAULT_ELENA_VOICE_ID = "0ee8beaa-db49-4024-940d-c7ea09b590b3";

const syncedEdgeAgentTools = new Set<string>();
const CLIENT_TOOL_SPEC_VERSION = "2026-12-31-ws-bridge-v1";

async function ensureEdgeManagedAgentToolsAttached(
  apiKey: string,
  agentId: string,
  selectedModelId: string,
  voiceId: string
): Promise<void> {
  const syncCacheKey = `${agentId}:${CLIENT_TOOL_SPEC_VERSION}`;
  if (!apiKey || !agentId || syncedEdgeAgentTools.has(syncCacheKey)) return;
  try {
    const headers = {
      Authorization: `Bearer ${apiKey}`,
      "Cartesia-Version": CARTESIA_API_VERSION,
      "Content-Type": "application/json",
    };
    const [agentCheckRes, listRes] = await Promise.all([
      fetch(`${CARTESIA_BASE_URL}/v1/agents/${encodeURIComponent(agentId)}`, {
        headers,
        signal: AbortSignal.timeout(3500),
      }).catch(() => null),
      fetch(`${CARTESIA_BASE_URL}/v1/agents/tools?limit=100`, {
        headers,
        signal: AbortSignal.timeout(4500),
      }).catch(() => null),
    ]);

    const byName = new Map<string, { id: string; description?: string; parameters?: any }>();
    const byId = new Map<string, string>();
    if (listRes?.ok) {
      const lj: any = await listRes.json().catch(() => ({}));
      const items = Array.isArray(lj) ? lj : lj?.data || [];
      for (const item of items) {
        if (item?.name && item?.id) {
          const id = String(item.id);
          const name = String(item.name);
          byId.set(id, name);
          if (!byName.has(name)) {
            byName.set(name, {
              id,
              description: typeof item.description === "string" ? item.description : undefined,
              parameters: item.parameters,
            });
          }
        }
      }
    }

    if (agentCheckRes?.ok) {
      const aJson: any = await agentCheckRes.json().catch(() => null);
      const attachedTools = Array.isArray(aJson?.config?.tools) ? aJson.config.tools : [];
      const attachedNames = new Set(
        attachedTools
          .map((t: any) => String(t?.name || byId.get(String(t?.id || "")) || "").trim())
          .filter(Boolean)
      );
      const allExpectedAttachedByName =
        attachedNames.size >= INTERVIEW_BRAIN_CLIENT_TOOLS.length &&
        INTERVIEW_BRAIN_CLIENT_TOOLS.every((spec) => attachedNames.has(spec.name));
      if (allExpectedAttachedByName) {
        syncedEdgeAgentTools.add(syncCacheKey);
        return;
      }
    }

    const toolIds: string[] = [];
    for (const spec of INTERVIEW_BRAIN_CLIENT_TOOLS) {
      const existing = byName.get(spec.name);
      if (existing) {
        const expectedPropKeys = Object.keys(spec.parameters?.properties || {});
        const existingPropKeys = Object.keys(existing.parameters?.properties || {});
        const needsToolSchemaPatch =
          Boolean(existing.parameters?.properties?.interview_id) ||
          existing.description !== spec.description ||
          expectedPropKeys.some((k) => !existingPropKeys.includes(k));
        if (needsToolSchemaPatch) {
          const { type: _t, name: _n, ...patchBody } = spec;
          await fetch(`${CARTESIA_BASE_URL}/v1/agents/tools/${encodeURIComponent(existing.id)}`, {
            method: "PATCH",
            headers,
            body: JSON.stringify(patchBody),
            signal: AbortSignal.timeout(3500),
          }).catch(() => {});
        }
        toolIds.push(existing.id);
        continue;
      }
      const createRes = await fetch(`${CARTESIA_BASE_URL}/v1/agents/tools`, {
        method: "POST",
        headers,
        body: JSON.stringify(spec),
        signal: AbortSignal.timeout(4500),
      }).catch(() => null);
      if (createRes?.ok) {
        const cr: any = await createRes.json().catch(() => null);
        if (cr?.id) toolIds.push(String(cr.id));
      }
    }

    if (toolIds.length > 0) {
      const patchRes = await fetch(`${CARTESIA_BASE_URL}/v1/agents/${encodeURIComponent(agentId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          config: {
            model: { id: selectedModelId },
            audio: { output: { voice_id: voiceId, speed: 1.0 } },
            tools: toolIds.map((id) => ({ id })),
          },
        }),
        signal: AbortSignal.timeout(4500),
      }).catch(() => null);
      if (patchRes?.ok) {
        syncedEdgeAgentTools.add(syncCacheKey);
      }
    }
  } catch {
    // Non-fatal: session provisioning still succeeds cleanly
  }
}

const voiceRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkVoiceRateLimit(key: string, maxRequests: number, windowSec: number): boolean {
  const now = Date.now();
  const entry = voiceRateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    voiceRateBuckets.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

const TECHNICAL_PRONUNCIATION_MAP: Array<[RegExp, string]> = [
  [/\bgRPC\b/g, "G R P C"],
  [/\bGraphQL\b/g, "Graph Q L"],
  [/\bp99\b/gi, "P 99"],
  [/\bp95\b/gi, "P 95"],
  [/\bp50\b/gi, "P 50"],
  [/\bCI\/CD\b/g, "C I C D"],
  [/\bOAuth\b/gi, "Oh Auth"],
  [/\bPostgreSQL\b/gi, "Postgres Q L"],
  [/\bSQL\b/g, "S Q L"],
  [/\bNoSQL\b/gi, "No S Q L"],
  [/\bCRUD\b/g, "crud"],
  [/\bACID\b/g, "A C I D"],
  [/\bLRU\b/g, "L R U"],
  [/\bCAP theorem\b/gi, "C A P theorem"],
];

function normalizeForSpeech(text: string): string {
  if (!text) return "";
  let out = text
    .replace(/```[\s\S]*?```/g, " code block ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*+/g, "")
    .replace(/#+/g, "")
    .trim();

  for (const [pattern, replacement] of TECHNICAL_PRONUNCIATION_MAP) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, " ").trim();
}

function getVoiceConfig(env: EdgeEnv) {
  const apiKey = (getEnvVar(env, "CARTESIA_API_KEY") || "").replace(/^["']|["']$/g, "").trim();
  const marcusVoiceId = (getEnvVar(env, "CARTESIA_MARCUS_VOICE_ID") || DEFAULT_MARCUS_VOICE_ID)
    .replace(/^["']|["']$/g, "")
    .trim();
  const elenaVoiceId = (getEnvVar(env, "CARTESIA_ELENA_VOICE_ID") || DEFAULT_ELENA_VOICE_ID)
    .replace(/^["']|["']$/g, "")
    .trim();
  return { apiKey, marcusVoiceId, elenaVoiceId };
}

// Legacy synchronous canAccessInterview removed — always enforce canAccessEdgeInterviewStrict(sql, session, interview).

/**
 * POST /api/cartesia/tts
 * Streams Sonic-3.6 raw PCM audio directly from Cartesia SSE API without buffering in Worker memory.
 */
export async function handleCartesiaTtsPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  const body: any = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    if (!session) {
      return jsonResponse(
        { error: "Unauthorized: Please sign in to generate audio." },
        401,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    return jsonResponse({ error: "Invalid request body" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const text = String(body?.text ?? "").trim();
  const gender: "male" | "female" = body?.gender === "male" ? "male" : "female";
  const isPreview = Boolean(body?.isPreview);
  const clientIp = getClientIp(req);

  if (!session) {
    if (!isPreview || text.length > 150) {
      return jsonResponse(
        { error: "Unauthorized: Please sign in to generate audio." },
        401,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    if (!checkVoiceRateLimit(`tts_preview:ip:${clientIp}`, 6, 60)) {
      return jsonResponse(
        { error: "Voice preview rate limit reached. Please sign in to continue." },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  } else {
    if (!isFounderActor(session) && !checkVoiceRateLimit(`tts_user:${session.userId}`, 40, 60)) {
      return jsonResponse(
        { error: "Voice synthesis rate limit reached. Please wait a moment." },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    if (!isPreview && session.orgId) {
      const sql = getSql(env);
      if (sql) {
        const orgPolicy = await enforceEdgeOrgExecutionPolicy(
          sql,
          session,
          session.orgId,
          "VOICE_INTERVIEWS",
          false
        );
        if (!orgPolicy.ok) return orgPolicy.response;
      }
    }
  }

  if (!text) {
    return jsonResponse({ error: "text is required" }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  if (text.length > 4000) {
    return jsonResponse({ error: "text too long (max 4000 chars)" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const { apiKey, marcusVoiceId, elenaVoiceId } = getVoiceConfig(env);
  if (!apiKey) {
    return jsonResponse(
      { error: "Cartesia not configured on this server. Contact the administrator." },
      503,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const voiceId = gender === "male" ? marcusVoiceId : elenaVoiceId;
  const speechReady = normalizeForSpeech(text);

  try {
    const upstream = await fetch(`${CARTESIA_BASE_URL}/tts/sse`, {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
        "Cartesia-Version": CARTESIA_API_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model_id: CARTESIA_TTS_MODEL,
        transcript: speechReady,
        voice: { mode: "id", id: voiceId },
        output_format: { container: "raw", encoding: "pcm_f32le", sample_rate: 44100 },
      }),
    });

    if (upstream.status === 401) {
      return jsonResponse(
        { error: "Cartesia authentication failed. The API key may be invalid or expired." },
        502,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    if (upstream.status === 429) {
      return jsonResponse(
        { error: "Cartesia quota or rate limit reached. Please wait a moment." },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    if (!upstream.ok) {
      return jsonResponse(
        { error: "Voice synthesis unavailable. Please retry." },
        502,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    if (session?.userId && ctx?.waitUntil) {
      const sql = getSql(env);
      if (sql) {
        ctx.waitUntil(
          sql(
            `INSERT INTO "UsageRecord" ("id", "userId", "orgId", "metric", "quantity", "costUsd")
             VALUES ($1, $2, $3, 'TTS_CHARS', $4, 0.0)`,
            [generateId("usg"), session.userId, session.orgId || null, text.length]
          ).catch(() => {})
        );
      }
    }

    // Zero-copy passthrough ReadableStream to browser
    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "X-Cartesia-Gender": gender,
      },
    });
  } catch {
    return jsonResponse(
      { error: "Voice synthesis unavailable. Please retry." },
      500,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}

/**
 * GET / POST /api/cartesia/stt-token
 * Mints a scoped, short-lived Cartesia access token so the browser connects directly to Cartesia Ink-2 WebSocket.
 */
export async function handleCartesiaSttToken(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse(
      { error: "Unauthorized: Active session required to generate speech recognition tokens." },
      401,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!isFounderActor(session) && !checkVoiceRateLimit(`stt_token:${session.userId}`, 10, 300)) {
    return jsonResponse(
      { error: "Too many voice session initialization requests. Please wait a moment." },
      429,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const url = new URL(req.url);
  let bodyInterviewId: string | null = null;
  if (req.method === "POST") {
    const reqBody: any = await req.clone().json().catch(() => ({}));
    if (typeof reqBody?.interviewId === "string" && reqBody.interviewId.trim()) {
      bodyInterviewId = reqBody.interviewId.trim();
    }
  }
  const interviewId = url.searchParams.get("interviewId")?.trim() || bodyInterviewId;
  if (interviewId) {
    const sql = getSql(env);
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
    const rows = await sql(
      `SELECT "id", "userId", "orgId", "status" FROM "Interview" WHERE "id" = $1 LIMIT 1`,
      [interviewId]
    );
    const interview = rows[0] as Record<string, any> | undefined;
    if (!interview) {
      return jsonResponse({ error: "Interview session not found." }, 404, PRIVATE_NO_STORE_HEADERS);
    }
    if (!(await canAccessEdgeInterviewStrict(sql, session, interview as any))) {
      return jsonResponse(
        { error: "Forbidden: You cannot mint voice tokens for another user's interview." },
        403,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }

  const { apiKey } = getVoiceConfig(env);
  if (!apiKey) {
    return jsonResponse(
      { error: "Cartesia not configured.", fallbackMode: "webspeech" },
      503,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  try {
    const res = await fetch(`${CARTESIA_BASE_URL}/access-token`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Cartesia-Version": CARTESIA_API_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ grants: { stt: true }, expires_in: 3600 }),
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "Cartesia token mint error");
      return jsonResponse(
        { error: `Cartesia access token error (${res.status}): ${errText.slice(0, 120)}`, fallbackMode: "webspeech" },
        res.status === 429 ? 429 : 502,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const data: any = await res.json();
    if (!data?.token) {
      return jsonResponse(
        { error: "Cartesia access token response did not contain a token.", fallbackMode: "webspeech" },
        502,
        PRIVATE_NO_STORE_HEADERS
      );
    }

    const wsUrl = `${CARTESIA_WS_BASE_URL}/stt/turns/websocket?access_token=${encodeURIComponent(data.token)}&model=${CARTESIA_STT_MODEL}&cartesia_version=${CARTESIA_API_VERSION}&encoding=pcm_s16le&sample_rate=16000`;

    return jsonResponse(
      {
        success: true,
        token: data.token,
        wsUrl,
        model: CARTESIA_STT_MODEL,
        sampleRate: 16000,
        encoding: "pcm_s16le",
        expiresIn: 3600,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err: any) {
    return jsonResponse(
      { error: err?.message || "Failed to generate Cartesia STT token", fallbackMode: "webspeech" },
      500,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}

/**
 * POST /api/cartesia/agent-session
 * Provisions/mints scoped WebSocket session credentials for Managed Agents when enabled,
 * or returns fast standalone fallback indicator without booting OpenNext/Prisma WASM.
 */
export async function handleCartesiaAgentSessionPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) {
    return jsonResponse(
      { error: "Unauthorized: Sign in required for voice agent session provisioning." },
      401,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!isFounderActor(session) && !checkVoiceRateLimit(`agent_session:${session.userId}`, 8, 300)) {
    return jsonResponse(
      { error: "Too many Managed Agent session requests. Please wait a moment.", fallbackMode: "standalone_voice" },
      429,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  let body: { interviewId?: string; gender?: "female" | "male" } = {};
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON request body." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const interviewId = body.interviewId?.trim();
  if (!interviewId) {
    return jsonResponse({ error: "interviewId is required." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const [ivRows, qRows, providerRows] = await sql.transaction([
    sql(
      `SELECT "id", "userId", "orgId", "title", "role", "interviewType", "blueprint", "currentStageIndex"
       FROM "Interview" WHERE "id" = $1 LIMIT 1`,
      [interviewId]
    ),
    sql(
      `SELECT "questionText" FROM "InterviewQuestion" WHERE "interviewId" = $1 ORDER BY "order" ASC LIMIT 1`,
      [interviewId]
    ),
    sql(
      `SELECT "providerName", "settings" FROM "ProviderConfig" WHERE "providerType" = 'VOICE_AGENT' AND "isActive" = true LIMIT 10`
    ),
  ]);

  const interview = ivRows[0] as Record<string, any> | undefined;
  if (!interview) {
    return jsonResponse({ error: "Interview session not found." }, 404, PRIVATE_NO_STORE_HEADERS);
  }
  if (!(await canAccessEdgeInterviewStrict(sql, session, interview as any))) {
    return jsonResponse(
      { error: "Forbidden: Cannot mint Managed Agent session for another user's interview." },
      403,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const managedAgentsEnabled = getEnvVar(env, "CARTESIA_MANAGED_AGENTS_ENABLED") === "true";
  const { apiKey, marcusVoiceId, elenaVoiceId } = getVoiceConfig(env);
  if (!managedAgentsEnabled || !apiKey) {
    return jsonResponse(
      {
        managedAgentAvailable: false,
        fallbackMode: "standalone_voice",
        reason: managedAgentsEnabled
          ? "CARTESIA_API_KEY not configured."
          : "Managed Agents disabled; using Sonic-3.6 + Ink-2 standalone real-time pipeline.",
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  let bp: Record<string, any> = {};
  try {
    bp = JSON.parse(interview.blueprint || "{}");
  } catch {}
  const isMale =
    body.gender === "male" ||
    bp.interviewerGender === "male" ||
    String(bp.interviewerName || "").toLowerCase().includes("marcus") ||
    String(interview.title || "").toLowerCase().includes("marcus");
  const gender: "female" | "male" = isMale ? "male" : "female";
  const interviewerName = isMale ? "Marcus Vance" : "Elena Rostova";
  const voiceId = isMale ? marcusVoiceId : elenaVoiceId;
  const voiceName = isMale ? "Clarkson" : "Morgan";

  let agentId = isMale
    ? getEnvVar(env, "CARTESIA_MARCUS_AGENT_ID") || ""
    : getEnvVar(env, "CARTESIA_ELENA_AGENT_ID") || "";

  if (!agentId) {
    for (const row of providerRows as any[]) {
      try {
        const s = JSON.parse(row.settings || "{}");
        if (s.agentId && ((isMale && String(s.personaKey || "").includes("marcus")) || (!isMale && String(s.personaKey || "").includes("elena")))) {
          agentId = s.agentId;
          break;
        }
      } catch {}
    }
  }

  const aiPolicy = await loadEdgeAIPolicyConfig(
    sql,
    env as Record<string, string | undefined>,
    interview.orgId || session.orgId || null
  );
  if (aiPolicy.emergencyKillSwitch) {
    return jsonResponse(
      {
        managedAgentAvailable: false,
        fallbackMode: "standalone_voice",
        reason: "AI Emergency Kill Switch is active in Founder AI Control Centre.",
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const taskSelection = selectCartesiaVoiceModel({
    taskType:
      interview.interviewType === "SYSTEM_DESIGN" || interview.interviewType === "CODING"
        ? "TECHNICAL_DEEP_DIVE"
        : "LIVE_VOICE_TURN",
    overrideModelId: getEnvVar(env, "CARTESIA_AGENT_MODEL_ID") || null,
    policy: aiPolicy,
  });
  const selectedModelId = taskSelection.model.id;

  // Auto-discover or provision reusable persona agent if env & DB lack agentId
  if (!agentId) {
    const targetName = isMale
      ? "Veyrai-Marcus-Vance-Interviewer"
      : "Veyrai-Elena-Rostova-Interviewer";
    try {
      const listRes = await fetch(`${CARTESIA_BASE_URL}/v1/agents`, {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Cartesia-Version": CARTESIA_API_VERSION,
        },
        signal: AbortSignal.timeout(5000),
      });
      if (listRes.ok) {
        const listJson: any = await listRes.json();
        const items = Array.isArray(listJson) ? listJson : listJson?.data || [];
        const match = items.find((a: any) => String(a?.name || "") === targetName);
        if (match?.id) agentId = String(match.id);
      }

        if (!agentId) {
          const createRes = await fetch(`${CARTESIA_BASE_URL}/v1/agents`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Cartesia-Version": CARTESIA_API_VERSION,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              name: targetName,
              description: `Reusable Veyrai ${interviewerName} technical interviewer`,
              config: {
                model: {
                  id: selectedModelId,
                  ...(typeof taskSelection.model.fixedTemp === "number"
                    ? { temperature: taskSelection.model.fixedTemp }
                    : { temperature: 0.35 }),
                },
                audio: { output: { voice_id: voiceId, speed: 1.0 } },
                language: { primary: "en" },
              },
            }),
            signal: AbortSignal.timeout(6000),
          });
          if (createRes.ok) {
            const created: any = await createRes.json();
            if (created?.id) agentId = String(created.id);
          }
        }

      if (agentId) {
        const persistPromise = sql(
          `INSERT INTO "ProviderConfig" ("id", "providerType", "providerName", "apiKeyMasked", "settings", "isActive", "isHealthy")
           VALUES ($1, 'VOICE_AGENT', $2, 'cartesia_managed', $3, true, true)
           ON CONFLICT DO NOTHING`,
          [
            generateId("pc"),
            `Cartesia Agent (${interviewerName})`,
            JSON.stringify({ agentId, personaKey: isMale ? "marcus" : "elena", voiceId, modelId: selectedModelId }),
          ]
        ).catch(() => {});
        if (ctx?.waitUntil) ctx.waitUntil(persistPromise);
      }
    } catch {}
  }

  if (!agentId && !isMale) {
    agentId = getEnvVar(env, "CARTESIA_AGENT_ID") || "";
  }

  if (!agentId) {
    return jsonResponse(
      {
        managedAgentAvailable: false,
        fallbackMode: "standalone_voice",
        reason: "No reusable Managed Agent ID provisioned for persona; using Sonic-3.6 + Ink-2 pipeline.",
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  await ensureEdgeManagedAgentToolsAttached(apiKey, agentId, selectedModelId, voiceId);

  const hydratedRoundState = hydrateRoundStateFromBlueprint(
    interview.interviewType,
    interview.role,
    String(bp.difficulty || "MEDIUM"),
    bp
  );

  const safeRoundState = sanitizeRoundStateForClient(hydratedRoundState);

  const rawOpening =
    (qRows[0] as any)?.questionText ||
    bp.initialQuestion ||
    `Welcome. Let's discuss your architecture and technical experience for the ${formatRoleWithExperience({ role: interview.role, experienceLevel: bp.candidateContext?.experienceLevel }).displayRoleWithExperience} position.`;
  const openingQuestion = normalizeInterviewerRoleText(rawOpening);

  const groundingLedger = bp.groundingLedger
    ? buildSessionGroundingLedger({
        sessionId: interviewId,
        targetRole: interview.role,
        experienceLevel: bp.candidateContext?.experienceLevel ?? null,
        projectName: bp.candidateContext?.projectName,
        projectArchitecture: bp.candidateContext?.projectArchitecture,
        technicalDomains: bp.candidateContext?.technicalDomains,
        resumeExcerpt: bp.candidateContext?.resumeExcerpt,
        existingLedger: bp.groundingLedger,
        shiftScenario: bp.candidateContext?.shiftScenario,
      })
    : buildSessionGroundingLedger({
        sessionId: interviewId,
        targetRole: interview.role,
        experienceLevel: bp.candidateContext?.experienceLevel ?? null,
        projectName: bp.candidateContext?.projectName,
        projectArchitecture: bp.candidateContext?.projectArchitecture,
        technicalDomains: bp.candidateContext?.technicalDomains,
        resumeExcerpt: bp.candidateContext?.resumeExcerpt,
        shiftScenario: bp.candidateContext?.shiftScenario,
      });

  const instructionsOverride = buildManagedAgentEdgeInstructions({
    interviewerName,
    role: interview.role,
    experienceLevel: bp.candidateContext?.experienceLevel ?? null,
    interviewType: interview.interviewType,
    candidateName: session.name || "Candidate",
    openingQuestion,
    roundState: safeRoundState,
    groundingLedger,
    integrityMode: bp.integrityMode || "VERIFIED_ASSESSMENT",
  });

  const sessionCreatePayload = {
    type: "session_create",
    audio: {
      input_format: "pcm_16000",
      output_delivery: "speaking_pace",
    },
  };

  const sessionOverrides = {
    language: { primary: "en" },
    instructions: instructionsOverride,
    initial_message: openingQuestion,
    audio: {
      output: {
        voice_id: voiceId,
        speed: 1.0,
      },
    },
  };

  const formattedRole = formatRoleWithExperience({
    role: interview.role,
    experienceLevel: bp.candidateContext?.experienceLevel ?? null,
  });
  const sessionDynamicVars = {
    veyrai_interview_id: interviewId,
    candidate_name: session.name || "Candidate",
    target_role: formattedRole.displayRoleWithExperience,
    experience_level: formattedRole.cleanExperienceLabel || "unspecified",
    verified_projects: groundingLedger.verifiedProjectNames.slice(0, 4).join(", ") || "none",
    rejected_topics: groundingLedger.rejectedTopics.join(", ") || "none",
    interview_type: interview.interviewType,
    integrity_mode: bp.integrityMode || "VERIFIED_ASSESSMENT",
  };

  try {
    const startMs = Date.now();
    let token: string | undefined;
    let wsUrl: string | undefined;
    let callId: string | undefined;
    let cartesiaRequestId: string | undefined;
    let tokenType: "single_use_session" | "scoped_agent_token" = "single_use_session";
    let expiresInSeconds = 180;

    const sessRes = await fetch(
      `${CARTESIA_BASE_URL}/v1/agents/websocket/${encodeURIComponent(agentId)}/sessions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Cartesia-Version": CARTESIA_API_VERSION,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          config_overrides: sessionOverrides,
          dynamic_variables: sessionDynamicVars,
        }),
        signal: AbortSignal.timeout(7000),
      }
    );
    cartesiaRequestId = sessRes.headers.get("x-request-id") || undefined;

    if (sessRes.ok) {
      const sData: any = await sessRes.json();
      token = sData.token || sData.access_token;
      callId = sData.call_id;
      wsUrl = sData.url
        ? `${sData.url}${sData.url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(String(token || ""))}&cartesia_version=${encodeURIComponent(CARTESIA_API_VERSION)}`
        : undefined;
      if (sData.expires_in) expiresInSeconds = Number(sData.expires_in);
    }

    if (!token) {
      tokenType = "scoped_agent_token";
      const tRes = await fetch(`${CARTESIA_BASE_URL}/access-token`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Cartesia-Version": CARTESIA_API_VERSION,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ grants: { agent: true }, expires_in: 180 }),
        signal: AbortSignal.timeout(6000),
      });
      if (!tRes.ok) throw new Error(`Scoped agent token failed (${tRes.status})`);
      const tData: any = await tRes.json();
      token = tData.token;
    }

    if (!token) throw new Error("Cartesia did not return an agent token");
    if (!wsUrl) {
      wsUrl = `${CARTESIA_WS_BASE_URL}/v1/agents/websocket/${encodeURIComponent(agentId)}?access_token=${encodeURIComponent(token)}&cartesia_version=${encodeURIComponent(CARTESIA_API_VERSION)}`;
    }

    if (ctx?.waitUntil) {
      ctx.waitUntil(
        sql(
          `INSERT INTO "InterviewEvent" ("id", "interviewId", "eventType", "payload")
           VALUES ($1, $2, 'CARTESIA_AGENT_SESSION_PROVISIONED', $3)`,
          [
            generateId("evt"),
            interviewId,
            JSON.stringify({
              agentId,
              callId: callId || null,
              requestId: cartesiaRequestId || null,
              voiceId,
              modelId: selectedModelId,
              tokenType,
              expiresInSeconds,
            }),
          ]
        ).catch(() => {})
      );
      ctx.waitUntil(
        recordExecutionTraceSql(sql, {
          traceId: cartesiaRequestId ? `crt_${cartesiaRequestId.slice(0, 16)}` : createTraceId("crt"),
          taskType: "LIVE_VOICE_TURN",
          workflow: "CARTESIA_MANAGED_AGENT_SESSION",
          userId: session.userId,
          orgId: interview.orgId || session.orgId || null,
          entityId: interviewId,
          requestedProvider: "cartesia_managed_agent",
          actualProvider: "Cartesia Managed Agents",
          actualModel: selectedModelId,
          evaluationSource: "CARTESIA_MANAGED_AGENT",
          policyOutcome: "ALLOWED_CARTESIA",
          latencyMs: Date.now() - startMs,
          estimatedCostUsd: taskSelection.model.estimated30MinTotalUsd,
        })
      );
    }

    return jsonResponse(
      {
        managedAgentAvailable: true,
        agentId,
        callId: callId || null,
        requestId: cartesiaRequestId || null,
        wsUrl,
        accessToken: token,
        tokenType,
        expiresInSeconds,
        voiceId,
        voiceName,
        modelId: selectedModelId,
        modelDisplayName: taskSelection.model.displayName,
        interviewerName,
        interviewerGender: gender,
        sessionCreatePayload,
        recordingDisclosure:
          "Voice dialogue is streamed through Cartesia Managed Agents and redacted from external storage after Veyrai persists your authoritative transcript.",
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err: any) {
    return jsonResponse(
      {
        managedAgentAvailable: false,
        fallbackMode: "standalone_voice",
        reason: err?.message || "Agent session unavailable",
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}

/**
 * POST /api/cartesia/agent-webhook
 */
export async function handleCartesiaAgentWebhookPost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const expectedSecret = getEnvVar(env, "CARTESIA_WEBHOOK_SECRET");
  if (!expectedSecret) {
    return jsonResponse(
      { error: "Webhook endpoint disabled: CARTESIA_WEBHOOK_SECRET not configured." },
      503,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const providedSecret = req.headers.get("x-webhook-secret") || "";
  if (!providedSecret) {
    return jsonResponse({ error: "Unauthorized webhook signature." }, 401, PRIVATE_NO_STORE_HEADERS);
  }
  const [providedHash, expectedHash] = await Promise.all([
    sha256Hex(providedSecret),
    sha256Hex(expectedSecret),
  ]);
  if (!constantTimeEqualHex(providedHash, expectedHash)) {
    return jsonResponse({ error: "Unauthorized webhook signature." }, 401, PRIVATE_NO_STORE_HEADERS);
  }

  let event: any;
  try {
    event = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON webhook payload." }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const sql = getSql(env);
  if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);

  const webhookReqId = event?.webhook_request_id;
  if (webhookReqId) {
    const existing = await sql(
      `SELECT "id" FROM "AuditEvent" WHERE "action" = 'CARTESIA_WEBHOOK_PROCESSED' AND "details" LIKE $1 LIMIT 1`,
      [`%${String(webhookReqId).slice(0, 120)}%`]
    );
    if (existing.length > 0) {
      return jsonResponse({ ok: true, deduplicated: true }, 200, PRIVATE_NO_STORE_HEADERS);
    }
  }

  const interviewId = event?.dynamic_variables?.veyrai_interview_id || null;
  let interviewOwnerId: string | null = null;
  let interviewOrgId: string | null = null;
  if (interviewId) {
    const ivRows = await sql(
      `SELECT "userId", "orgId" FROM "Interview" WHERE "id" = $1 LIMIT 1`,
      [interviewId]
    );
    interviewOwnerId = (ivRows[0] as any)?.userId || null;
    interviewOrgId = (ivRows[0] as any)?.orgId || null;
  }

  const tx: any[] = [
    sql(
      `INSERT INTO "AuditEvent" ("id", "userId", "orgId", "action", "details")
       VALUES ($1, $2, $3, 'CARTESIA_WEBHOOK_PROCESSED', $4)`,
      [
        generateId("aud"),
        interviewOwnerId,
        interviewOrgId,
        JSON.stringify({
          type: event?.type,
          callId: event?.call_id,
          agentId: event?.agent_id,
          webhookRequestId: webhookReqId || null,
          interviewId,
          timestamp: event?.timestamp || new Date().toISOString(),
        }),
      ]
    ),
  ];

  if (interviewId && event?.call_id) {
    tx.push(
      sql(
        `INSERT INTO "InterviewEvent" ("id", "interviewId", "eventType", "payload")
         VALUES ($1, $2, $3, $4)`,
        [
          generateId("evt"),
          interviewId,
          `CARTESIA_${String(event?.type || "EVENT").toUpperCase()}`,
          JSON.stringify({
            callId: event.call_id,
            agentId: event.agent_id,
            durationSeconds: event.duration_seconds ?? null,
          }),
        ]
      )
    );
  }

  if (event?.type === "call_completed" && event?.call_id) {
    const durationMinutes = Math.max(1, Math.ceil((event.duration_seconds || 60) / 60));
    const costUsd = Number((durationMinutes * 0.03 + (event.usage?.cost_usd || 0)).toFixed(4));
    tx.push(
      sql(
        `INSERT INTO "UsageRecord" ("id", "userId", "orgId", "interviewId", "metric", "quantity", "costUsd")
         VALUES ($1, $2, $3, $4, 'CARTESIA_AGENT_MINUTES', $5, $6)`,
        [generateId("usg"), interviewOwnerId, interviewOrgId, interviewId, durationMinutes, costUsd]
      )
    );
  }

  await sql.transaction(tx).catch(() => {});

  const redactOnComplete = getEnvVar(env, "CARTESIA_AGENT_RECORDING_REDACT_ON_COMPLETE") !== "false";
  const { apiKey } = getVoiceConfig(env);
  if (event?.type === "call_completed" && event?.call_id && redactOnComplete && apiKey && ctx?.waitUntil) {
    ctx.waitUntil(
      fetch(`${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(event.call_id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${apiKey}`, "Cartesia-Version": CARTESIA_API_VERSION },
      }).catch(() => {})
    );
  }

  return jsonResponse({ ok: true, receivedType: event?.type || "unknown" }, 200, PRIVATE_NO_STORE_HEADERS);
}

/**
 * POST /api/cartesia/calls/[callId]/redact
 */
export async function handleCartesiaCallRedactPost(
  callId: string,
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  if (!session) return jsonResponse({ error: "Unauthorized" }, 401, PRIVATE_NO_STORE_HEADERS);
  if (!callId || callId.length < 4) {
    return jsonResponse({ error: "Invalid callId" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const body: any = await req.json().catch(() => ({}));
  const sql = getSql(env);
  if (body.interviewId) {
    if (!sql) return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
    const rows = await sql(
      `SELECT "id", "userId", "orgId" FROM "Interview" WHERE "id" = $1 LIMIT 1`,
      [body.interviewId]
    );
    const iv = rows[0] as Record<string, any> | undefined;
    if (!iv) return jsonResponse({ error: "Interview not found" }, 404, PRIVATE_NO_STORE_HEADERS);
    if (!sql || !(await canAccessEdgeInterviewStrict(sql, session, iv as any))) {
      return jsonResponse({ error: "Forbidden" }, 403, PRIVATE_NO_STORE_HEADERS);
    }
  } else if (session.role !== "ADMIN") {
    return jsonResponse(
      { error: "interviewId is required to authorize call recording redaction." },
      400,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  const { apiKey } = getVoiceConfig(env);
  if (!apiKey) {
    return jsonResponse(
      { callId, redacted: false, status: 503, error: "CARTESIA_API_KEY not configured" },
      502,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  try {
    if (body.interviewId && sql) {
      // The candidate must own both the interview and the provider call. Only
      // server-generated provisioning events and authenticated webhook events
      // can establish an existing call binding.
      const recordedCalls = await sql(
        `SELECT 1 FROM "InterviewEvent"
         WHERE "interviewId" = $1
           AND "eventType" IN ('CARTESIA_AGENT_SESSION_PROVISIONED', 'CARTESIA_CALL_STARTED', 'CARTESIA_CALL_COMPLETED')
           AND "payload"::jsonb->>'callId' = $2
         LIMIT 1`,
        [body.interviewId, callId]
      );
      if (!recordedCalls.length) {
        const callResponse = await fetch(`${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(callId)}`, {
          headers: { Authorization: `Bearer ${apiKey}`, "Cartesia-Version": CARTESIA_API_VERSION },
          signal: AbortSignal.timeout(4000),
        });
        const call = callResponse.ok ? await callResponse.json() as {
          dynamic_variables?: { veyrai_interview_id?: string };
        } : null;
        if (call?.dynamic_variables?.veyrai_interview_id !== body.interviewId) {
          return jsonResponse({ error: "Call is not associated with this interview." }, 403, PRIVATE_NO_STORE_HEADERS);
        }
      }
    }

    const res = await fetch(`${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(callId)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${apiKey}`, "Cartesia-Version": CARTESIA_API_VERSION },
      signal: AbortSignal.timeout(7000),
    });
    const redacted = res.ok || res.status === 404;
    const result = { callId, redacted, status: res.status, redactedAt: new Date().toISOString() };

    if (body.interviewId && sql && ctx?.waitUntil) {
      ctx.waitUntil(
        sql(
          `INSERT INTO "InterviewEvent" ("id", "interviewId", "eventType", "payload")
           VALUES ($1, $2, 'CARTESIA_CALL_REDACTED', $3)`,
          [generateId("evt"), body.interviewId, JSON.stringify({ ...result, triggeredBy: session.userId })]
        ).catch(() => {})
      );
    }

    return jsonResponse(result, redacted ? 200 : 502, PRIVATE_NO_STORE_HEADERS);
  } catch (err: any) {
    return jsonResponse(
      { callId, redacted: false, status: 500, redactedAt: new Date().toISOString(), error: err?.message },
      502,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}

/**
 * GET /api/cartesia/health and GET /api/health/cartesia
 */
export async function handleCartesiaHealthGet(env: EdgeEnv, pathname: string): Promise<Response> {
  const { apiKey, marcusVoiceId, elenaVoiceId } = getVoiceConfig(env);
  if (pathname === "/api/health/cartesia") {
    if (!apiKey) {
      return jsonResponse(
        { status: "unconfigured", message: "CARTESIA_API_KEY environment variable is not set." },
        503,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    return jsonResponse(
      {
        status: "configured",
        ttsModel: CARTESIA_TTS_MODEL,
        sttModel: CARTESIA_STT_MODEL,
        voiceConfig: { marcusVoiceId, elenaVoiceId },
        sampleRate: 44100,
        timestamp: new Date().toISOString(),
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  if (!apiKey) {
    return jsonResponse(
      { configured: false, tts: "error", error: "CARTESIA_API_KEY is not set.", voices: null },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }

  try {
    const res = await fetch(`${CARTESIA_BASE_URL}/voices`, {
      method: "GET",
      headers: { "X-API-Key": apiKey, "Cartesia-Version": CARTESIA_API_VERSION },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return jsonResponse(
        { configured: true, tts: "error", error: `Cartesia HTTP ${res.status}`, voices: null },
        200,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    const voicesRaw: any = await res.json().catch(() => []);
    const voices: any[] = Array.isArray(voicesRaw) ? voicesRaw : Array.isArray(voicesRaw?.data) ? voicesRaw.data : [];
    const marcusVoice = voices.find((v) => v?.id === marcusVoiceId);
    const elenaVoice = voices.find((v) => v?.id === elenaVoiceId);

    return jsonResponse(
      {
        configured: true,
        tts: "ok",
        voices: {
          marcus: { id: marcusVoiceId, name: marcusVoice?.name ?? "Voice ID configured", found: Boolean(marcusVoice) },
          elena: { id: elenaVoiceId, name: elenaVoice?.name ?? "Voice ID configured", found: Boolean(elenaVoice) },
        },
        totalVoicesAvailable: voices.length,
      },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err: any) {
    return jsonResponse(
      { configured: true, tts: "error", error: err?.message || "Health check failed", voices: null },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}

/**
 * POST /api/code/execute
 * Lightweight Edge sandboxed code execution handler (eliminates OpenNext/Prisma WASM CPU spikes during coding interviews).
 */
export async function handleCodeExecutePost(
  req: Request,
  env: EdgeEnv,
  ctx: EdgeExecutionContext
): Promise<Response> {
  const session = await verifyEdgeSession(req, env, ctx);
  const clientIp = getClientIp(req);
  const isGuest = !session;

  if (session) {
    if (!isFounderActor(session) && !checkVoiceRateLimit(`code_exec:${session.userId}`, 15, 60)) {
      return jsonResponse(
        { error: "Code execution rate limit exceeded (max 15 executions per minute).", isGuest: false },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }
    if (session.orgId) {
      const sql = getSql(env);
      if (sql) {
        const orgPolicy = await enforceEdgeOrgExecutionPolicy(
          sql,
          session,
          session.orgId,
          "LIVE_CODING",
          false
        );
        if (!orgPolicy.ok) return orgPolicy.response;
      }
    }
  } else {
    if (!checkVoiceRateLimit(`code_exec_guest_min:${clientIp}`, 6, 60)) {
      return jsonResponse(
        { error: "Guest execution rate limit reached (6 runs per minute).", isGuest: true, requiresAuth: true },
        429,
        PRIVATE_NO_STORE_HEADERS
      );
    }
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid request body" }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const language = String(body.language || "python").toLowerCase().trim();
  const code = String(body.code || body.sourceCode || "");
  const stdin = String(body.stdin || "");
  const testCases = Array.isArray(body.testCases) ? body.testCases : [];

  if (!code.trim()) {
    return jsonResponse({ error: "Source code cannot be empty" }, 400, PRIVATE_NO_STORE_HEADERS);
  }
  const maxCodeSize = isGuest ? 32768 : 65536;
  if (code.length > maxCodeSize) {
    return jsonResponse(
      { error: `Source code exceeds maximum allowed size (${isGuest ? "32 KB for guests" : "64 KB"}).` },
      400,
      PRIVATE_NO_STORE_HEADERS
    );
  }
  if (!CodeExecutionService.ALLOWED_LANGUAGES.has(language)) {
    return jsonResponse({ error: `Language "${language}" is not permitted.` }, 400, PRIVATE_NO_STORE_HEADERS);
  }

  const pistonUrl = getEnvVar(env, "PISTON_API_URL");
  if (pistonUrl && typeof process !== "undefined" && !process.env.PISTON_API_URL) {
    process.env.PISTON_API_URL = pistonUrl;
  }

  try {
    const sql = getSql(env);
    let verifiedInterviewRow: Record<string, any> | null = null;
    if (body.interviewId && typeof body.interviewId === "string") {
      if (!session) {
        return jsonResponse({ error: "Unauthorized: Sign in to execute interview coding tests." }, 401, PRIVATE_NO_STORE_HEADERS);
      }
      if (!sql) {
        return jsonResponse({ error: "Database unavailable" }, 500, PRIVATE_NO_STORE_HEADERS);
      }
      const ivRows = (await sql(
        `SELECT "id", "userId", "orgId", "status", "blueprint" FROM "Interview" WHERE "id" = $1 LIMIT 1`,
        [body.interviewId]
      )) as Array<Record<string, any>>;
      verifiedInterviewRow = ivRows[0] || null;
      if (!verifiedInterviewRow) {
        return jsonResponse({ error: "Interview not found" }, 404, PRIVATE_NO_STORE_HEADERS);
      }
      if (!(await canAccessEdgeInterviewStrict(sql, session, verifiedInterviewRow as any))) {
        return jsonResponse(
          { error: "Forbidden: Cannot attach code execution to another candidate's interview" },
          403,
          PRIVATE_NO_STORE_HEADERS
        );
      }
      if (verifiedInterviewRow.status === "COMPLETED") {
        return jsonResponse({ error: "Cannot mutate completed interview session" }, 400, PRIVATE_NO_STORE_HEADERS);
      }
    }

    const executionResult = await CodeExecutionService.executeCode(language, code, stdin, testCases);
    const complexityAnalysis = CodeExecutionService.analyzeComplexity(code);

    let hiddenTestsSummary: { total: number; passed: number; failed: number; allPassed: boolean } | undefined;

    if (verifiedInterviewRow?.blueprint && body.verifyHiddenTests === true) {
      try {
        const ivBp = JSON.parse(String(verifiedInterviewRow.blueprint));
        const hiddenCases = Array.isArray(ivBp?.roundState?.codingProblem?.hiddenTestCases)
          ? ivBp.roundState.codingProblem.hiddenTestCases
          : [];
        if (hiddenCases.length > 0) {
          const hiddenExec = await CodeExecutionService.executeCode(language, code, "", hiddenCases);
          const resultsArr = Array.isArray(hiddenExec.testResults) ? hiddenExec.testResults : [];
          const passedCount = resultsArr.filter((r: any) => Boolean(r?.passed)).length;
          hiddenTestsSummary = {
            total: hiddenCases.length,
            passed: passedCount,
            failed: Math.max(0, hiddenCases.length - passedCount),
            allPassed: hiddenCases.length > 0 && passedCount === hiddenCases.length,
          };
        }
      } catch {}
    }

    if (verifiedInterviewRow) {
      let existingBp: Record<string, any> = {};
      try {
        existingBp = JSON.parse(String(verifiedInterviewRow.blueprint || "{}"));
      } catch {}
      const codeHash = computeStableHash(code);
      const codeVersion =
        typeof body.codeVersion === "string" && body.codeVersion.trim()
          ? body.codeVersion.trim()
          : existingBp?.workspaceSnapshot?.code?.codeHash === codeHash && existingBp?.workspaceSnapshot?.code?.codeVersion
            ? existingBp.workspaceSnapshot.code.codeVersion
            : `cv_${codeHash.slice(0, 6)}`;
      const executedAtIso = new Date().toISOString();
      const timedOut = Boolean((executionResult as any).timedOut);
      const stderrClean = sanitizeWorkspaceUntrustedText(executionResult.stderr || "", { maxChars: 1400, preserveLines: true });
      const stdoutClean = sanitizeWorkspaceUntrustedText(executionResult.stdout || "", { maxChars: 1400, preserveLines: true });
      const rawTests = Array.isArray(executionResult.testResults) ? executionResult.testResults : [];
      const problemId =
        typeof body.problemId === "string" && body.problemId.trim()
          ? body.problemId.trim()
          : existingBp?.roundState?.codingProblem?.id || null;
      const executionVersion = `ev_${codeHash.slice(0, 6)}_${Date.now().toString(36)}`;
      const execRecord: WorkspaceExecutionRecord = {
        executionVersion,
        executedAtIso,
        problemId,
        language,
        executedCodeVersion: codeVersion,
        executedCodeHash: codeHash,
        compilationStatus: classifyExecutionStatus({
          exitCode: executionResult.exitCode,
          stderr: stderrClean,
          timedOut,
        }),
        exitCode: typeof executionResult.exitCode === "number" ? executionResult.exitCode : null,
        timedOut,
        durationMs: Number(executionResult.executionTimeMs || 0),
        stdout: stdoutClean,
        stderr: stderrClean,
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
        ...(hiddenTestsSummary ? { hiddenTestsSummary } : {}),
      };
      const prevSnap = (existingBp.workspaceSnapshot && typeof existingBp.workspaceSnapshot === "object"
        ? existingBp.workspaceSnapshot
        : {}) as Record<string, any>;
      existingBp.workspaceSnapshot = {
        ...prevSnap,
        workspaceVersion: Number(prevSnap.workspaceVersion || 0) + 1,
        updatedAtIso: executedAtIso,
        latestExecution: execRecord,
      };
      if (sql) {
        await sql(`UPDATE "Interview" SET "blueprint" = $1 WHERE "id" = $2`, [
          JSON.stringify(existingBp),
          verifiedInterviewRow.id,
        ]).catch(() => {});
      }
    }

    if (session && ctx?.waitUntil) {
      if (sql) {
        const queries: any[] = [
          sql(
            `INSERT INTO "AuditEvent" ("id", "userId", "action", "details")
             VALUES ($1, $2, 'CODE_EXECUTED', $3)`,
            [
              generateId("aud"),
              session.userId,
              JSON.stringify({
                language,
                exitCode: executionResult.exitCode,
                executionTimeMs: executionResult.executionTimeMs,
                codeLength: code.length,
              }),
            ]
          ),
        ];
        if (verifiedInterviewRow) {
          queries.push(
            sql(
              `INSERT INTO "InterviewEvent" ("id", "interviewId", "eventType", "payload")
               VALUES ($1, $2, 'CODE_EXECUTED', $3)`,
              [
                generateId("evt"),
                verifiedInterviewRow.id,
                JSON.stringify({
                  language,
                  problemId: typeof body.problemId === "string" ? body.problemId : null,
                  code: code.slice(0, 10000),
                  codeHash: computeStableHash(code),
                  codeVersion: typeof body.codeVersion === "string" ? body.codeVersion : undefined,
                  executionVersion: `ev_${computeStableHash(code).slice(0, 6)}`,
                  executedAtIso: new Date().toISOString(),
                  exitCode: executionResult.exitCode,
                  timedOut: Boolean((executionResult as any).timedOut),
                  executionTimeMs: executionResult.executionTimeMs,
                  stdout: sanitizeWorkspaceUntrustedText(executionResult.stdout || "", { maxChars: 1400, preserveLines: true }),
                  stderr: sanitizeWorkspaceUntrustedText(executionResult.stderr || "", { maxChars: 1400, preserveLines: true }),
                  testResults: executionResult.testResults || [],
                  ...(hiddenTestsSummary ? { hiddenTestsSummary } : {}),
                }),
              ]
            )
          );
        }
        ctx.waitUntil(sql.transaction(queries).catch(() => {}));
      }
    }

    return jsonResponse(
      { ...executionResult, ...(hiddenTestsSummary ? { hiddenTestsSummary } : {}), complexityAnalysis, isGuest },
      200,
      PRIVATE_NO_STORE_HEADERS
    );
  } catch (err: any) {
    return jsonResponse(
      { error: err?.message || "Failed to execute code" },
      500,
      PRIVATE_NO_STORE_HEADERS
    );
  }
}
