/**
 * CartesiaManagedAgentProvider — Server-side Adapter for Cartesia Managed Agents
 *
 * Implements:
 * - Reusable Managed Agent lifecycle (never creates agents per render/refresh)
 * - Dynamic LLM validation via CartesiaModelDiscoveryService
 * - Elena Rostova & Marcus Vance voice parity validation (zero silent voice swap)
 * - InterviewBrain Client Tool provisioning & attachment (GET/POST /v1/agents/tools)
 * - Trusted Browser WebSocket Session minting (POST /v1/agents/websocket/{agentId}/sessions)
 * - Privacy & Recording Purge APIs (GET / POST cancel / DELETE /agents/calls/{callId})
 *
 * Note: CARTESIA_API_KEY never leaves server code.
 */

import { EnvConfig } from "../config/env.ts";
import { db } from "../db.ts";
import {
  CartesiaModelDiscoveryService,
  type ManagedInterviewProfile,
  type CartesiaManagedModel,
} from "../services/cartesiaModelDiscoveryService.ts";
import { InterviewerPersonaRegistry } from "../services/interviewerPersonaRegistry.ts";

const CARTESIA_BASE_URL = "https://api.cartesia.ai";
const CARTESIA_WS_BASE_URL = "wss://api.cartesia.ai";

export interface CartesiaVoiceMetadata {
  id: string;
  name: string;
  status: string;
  gender?: string;
  language?: string;
  tagline?: string;
  is_pro?: boolean;
  access?: string;
}

export interface ManagedAgentToolSpec {
  type: "client";
  name: string;
  description: string;
  pre_tool_speech: "auto" | "none";
  execution_mode: "async";
  expects_response: boolean;
  response_timeout_secs: number;
  parameters: {
    type: "object";
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required: string[];
  };
}

export interface ManagedAgentRecord {
  id: string;
  name: string;
  config?: {
    model?: { id?: string; temperature?: number };
    audio?: { output?: { voice_id?: string } };
    tools?: Array<{ id: string }>;
  };
  created_at?: string;
}

export interface BrowserAgentSessionCredentials {
  agentId: string;
  wsUrl: string;
  accessToken: string;
  tokenType: "single_use_session" | "scoped_agent_token";
  expiresInSeconds: number;
  voiceId: string;
  voiceName: string;
  modelId: string;
  modelDisplayName: string;
  interviewerName: string;
  interviewerGender: "female" | "male";
  recordingDisclosure: string;
}

export interface CallRedactionResult {
  callId: string;
  redacted: boolean;
  status: number;
  redactedAt: string;
  error?: string;
}

/**
 * Authoritative Veyrai InterviewBrain client tools attached to Cartesia Managed Agents.
 * Ensures Veyrai backend strictly owns stages, question IDs, answers, and evaluation.
 */
export const INTERVIEW_BRAIN_CLIENT_TOOLS: ManagedAgentToolSpec[] = [
  {
    type: "client",
    name: "get_active_interview_context",
    description:
      "Retrieves the candidate's active interview stage, target role, remaining time budget, and authoritative session state from Veyrai.",
    pre_tool_speech: "none",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        interview_id: { type: "string", description: "Active Veyrai interview session ID." },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "get_current_question",
    description:
      "Fetches the active authoritative question ID, stage, and evaluation objective from Veyrai's InterviewBrain.",
    pre_tool_speech: "none",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        reason: { type: "string", description: "Reason question lookup is needed." },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "submit_candidate_response",
    description:
      "REQUIRED after every substantive or conversational candidate turn. Sends the verbatim candidate response to Veyrai's InterviewBrain to persist answer ownership, analyze technical evidence, advance stage if appropriate, and retrieve the exact next interviewer response or question.",
    pre_tool_speech: "none",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 20,
    parameters: {
      type: "object",
      properties: {
        candidate_transcript: {
          type: "string",
          description: "Exact verbatim transcript of what the candidate just spoke.",
        },
        intent_hint: {
          type: "string",
          description: "Optional detected intent (answer, clarification, repeat_request, knowledge_gap, mode_change).",
        },
      },
      required: ["candidate_transcript"],
    },
  },
  {
    type: "client",
    name: "request_follow_up",
    description:
      "Requests an InterviewBrain-governed deep follow-up probe on a specific technical claim or architecture decision.",
    pre_tool_speech: "none",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Technical topic or claim to probe deeply." },
        candidate_excerpt: { type: "string", description: "Excerpt of candidate response prompting the probe." },
      },
      required: ["topic"],
    },
  },
  {
    type: "client",
    name: "request_clarification",
    description:
      "Logs a candidate clarification request without advancing or penalizing the active technical question and returns clarified constraints.",
    pre_tool_speech: "none",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        candidate_query: { type: "string", description: "What the candidate asked to clarify." },
      },
      required: ["candidate_query"],
    },
  },
  {
    type: "client",
    name: "complete_interview_turn",
    description:
      "Marks completion acknowledgment of an interview turn or opening/closing wrap-up transition in Veyrai's state machine.",
    pre_tool_speech: "none",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        turn_summary: { type: "string", description: "Brief summary of completed turn." },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "request_coding_task",
    description:
      "Transitions the candidate UI into Live Coding mode and retrieves the authorized coding problem from Veyrai.",
    pre_tool_speech: "auto",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        focus_area: { type: "string", description: "Algorithmic or implementation topic for coding task." },
      },
      required: [],
    },
  },
  {
    type: "client",
    name: "request_mode_change",
    description:
      "Switches the active Veyrai interview workspace mode (avatar, coding, whiteboard, or screen) upon authorized progression or candidate request.",
    pre_tool_speech: "auto",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        target_mode: {
          type: "string",
          description: "Target UI workspace mode.",
          enum: ["avatar", "coding", "whiteboard", "screen"],
        },
      },
      required: ["target_mode"],
    },
  },
  {
    type: "client",
    name: "get_candidate_project_context",
    description:
      "Retrieves grounded candidate resume claims, GitHub repository architecture, and Project Defense targets from Veyrai.",
    pre_tool_speech: "none",
    execution_mode: "async",
    expects_response: true,
    response_timeout_secs: 15,
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Optional technology or project name to focus on." },
      },
      required: [],
    },
  },
];

export class CartesiaManagedAgentProvider {
  private static getAgentCache(): Map<string, string> {
    const g = globalThis as unknown as { __veyraCartesiaAgentIdCache?: Map<string, string> };
    if (!g.__veyraCartesiaAgentIdCache) {
      g.__veyraCartesiaAgentIdCache = new Map<string, string>();
    }
    return g.__veyraCartesiaAgentIdCache;
  }

  private static getHeaders(apiKey: string): Record<string, string> {
    const cfg = EnvConfig.getCartesiaConfig();
    return {
      Authorization: `Bearer ${apiKey}`,
      "X-API-Key": apiKey,
      "Cartesia-Version": cfg.apiVersion,
      "Content-Type": "application/json",
    };
  }

  /**
   * Verifies that Elena Rostova / Marcus Vance exact Cartesia voice IDs remain active
   * and supported before configuring or launching a Managed Agent.
   * Never silently switches voices!
   */
  public static async verifyVoiceParity(
    gender: "female" | "male",
    fetchImpl: typeof fetch = fetch
  ): Promise<{
    verified: boolean;
    voiceId: string;
    voice: CartesiaVoiceMetadata | null;
    error?: string;
  }> {
    const apiKey = EnvConfig.getCartesiaApiKey();
    const cfg = EnvConfig.getCartesiaConfig();
    const voiceId = gender === "male" ? cfg.marcusVoiceId : cfg.elenaVoiceId;

    if (!apiKey) {
      return {
        verified: false,
        voiceId,
        voice: null,
        error: "CARTESIA_API_KEY is missing.",
      };
    }

    try {
      const res = await fetchImpl(`${CARTESIA_BASE_URL}/voices/${encodeURIComponent(voiceId)}`, {
        method: "GET",
        headers: this.getHeaders(apiKey),
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok) {
        const msg = await res.text().catch(() => "");
        return {
          verified: false,
          voiceId,
          voice: null,
          error: `Voice ${voiceId} lookup failed (HTTP ${res.status}): ${msg.slice(0, 150)}`,
        };
      }

      const v = (await res.json()) as CartesiaVoiceMetadata;
      const isActive = v.status === "active";
      return {
        verified: isActive && v.id === voiceId,
        voiceId,
        voice: v,
        error: isActive ? undefined : `Voice ${voiceId} status is '${v.status}', expected 'active'.`,
      };
    } catch (err: unknown) {
      return {
        verified: false,
        voiceId,
        voice: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /**
   * Builds authoritative interviewer instructions enforcing Veyrai InterviewBrain ownership.
   */
  public static buildAgentInstructions(params: {
    gender: "female" | "male";
    role: string;
    interviewType: string;
    candidateName?: string;
    currentQuestion?: string;
    currentStageName?: string;
    resumeSummary?: string;
    projectSummary?: string;
  }): string {
    const persona = InterviewerPersonaRegistry.getPersona(params.gender);
    return [
      `You are ${persona.displayName}, ${persona.professionalTitle} at Veyrai, conducting a live ${params.interviewType} interview for the ${params.role} role.`,
      persona.systemPromptDirectives,
      "",
      "CRITICAL INTERVIEWBRAIN AUTHORITY PROTOCOL (MANDATORY):",
      "1. Veyrai's InterviewBrain backend is the SOLE authority for question progression, stage transitions, evidence extraction, and candidate scoring.",
      "2. NEVER invent candidate responses, fabricate scores, or finalize hiring decisions on your own.",
      "3. After EVERY candidate utterance (including technical answers, clarifications, repeat requests, pauses, or workspace mode switch requests), ALWAYS call the `submit_candidate_response` client tool with the candidate's verbatim speech.",
      "4. Speak the authoritative question or transition guidance returned by `submit_candidate_response` concisely (1-3 spoken sentences) in natural executive dialogue matching your persona. Do NOT generate competing standalone questions outside InterviewBrain.",
      "5. Do NOT output markdown, bullet lists, JSON, asterisks, or internal tool instructions aloud.",
      params.candidateName ? `Candidate Name: ${params.candidateName}` : "",
      params.currentStageName ? `Current Interview Stage: ${params.currentStageName}` : "",
      params.currentQuestion ? `Active Opening Question: ${params.currentQuestion}` : "",
      params.projectSummary ? `Grounded Project Context: ${params.projectSummary.slice(0, 500)}` : "",
      params.resumeSummary ? `Resume Context Excerpt: ${params.resumeSummary.slice(0, 400)}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  /**
   * Ensures InterviewBrain client tools exist once in Cartesia org and returns their tool IDs.
   */
  public static async ensureInterviewBrainTools(
    fetchImpl: typeof fetch = fetch
  ): Promise<{ toolIds: string[]; toolNames: string[]; warnings: string[] }> {
    const apiKey = EnvConfig.getCartesiaApiKey();
    if (!apiKey) {
      return { toolIds: [], toolNames: [], warnings: ["CARTESIA_API_KEY missing"] };
    }

    const headers = this.getHeaders(apiKey);
    const existingByName = new Map<string, string>();
    const warnings: string[] = [];

    try {
      const listRes = await fetchImpl(`${CARTESIA_BASE_URL}/v1/agents/tools`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(8000),
      });
      if (listRes.ok) {
        const listData = (await listRes.json()) as { data?: Array<{ id: string; name: string }> };
        for (const t of listData?.data ?? []) {
          if (t?.name && t?.id) existingByName.set(t.name, t.id);
        }
      }
    } catch (err: unknown) {
      warnings.push(`Failed to list existing tools: ${err instanceof Error ? err.message : String(err)}`);
    }

    const toolIds: string[] = [];
    const toolNames: string[] = [];

    for (const spec of INTERVIEW_BRAIN_CLIENT_TOOLS) {
      const existingId = existingByName.get(spec.name);
      if (existingId) {
        toolIds.push(existingId);
        toolNames.push(spec.name);
        continue;
      }

      try {
        const createRes = await fetchImpl(`${CARTESIA_BASE_URL}/v1/agents/tools`, {
          method: "POST",
          headers,
          body: JSON.stringify(spec),
          signal: AbortSignal.timeout(8000),
        });
        if (createRes.ok) {
          const created = (await createRes.json()) as { id?: string };
          if (created?.id) {
            toolIds.push(created.id);
            toolNames.push(spec.name);
          }
        } else {
          const errText = await createRes.text().catch(() => "");
          warnings.push(`Failed creating tool ${spec.name}: HTTP ${createRes.status} ${errText.slice(0, 120)}`);
        }
      } catch (err: unknown) {
        warnings.push(`Tool creation error for ${spec.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return { toolIds, toolNames, warnings };
  }

  /**
   * Lists existing Cartesia Managed Agents on the organization.
   */
  public static async listAgents(fetchImpl: typeof fetch = fetch): Promise<ManagedAgentRecord[]> {
    const apiKey = EnvConfig.getCartesiaApiKey();
    if (!apiKey) return [];

    try {
      const res = await fetchImpl(`${CARTESIA_BASE_URL}/v1/agents`, {
        method: "GET",
        headers: this.getHeaders(apiKey),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { data?: ManagedAgentRecord[] };
      return Array.isArray(data?.data) ? data.data : [];
    } catch {
      return [];
    }
  }

  /**
   * Gets or creates a single reusable Managed Agent per persona ("elena" | "marcus").
   * Never spawns duplicate agents on page refreshes or React renders.
   */
  public static async getOrProvisionReusableAgent(params: {
    gender: "female" | "male";
    profile?: ManagedInterviewProfile;
    fetchImpl?: typeof fetch;
    persistToDb?: boolean;
  }): Promise<{
    agentId: string;
    model: CartesiaManagedModel;
    voiceId: string;
    voiceName: string;
    reused: boolean;
    toolCount: number;
  }> {
    const doFetch = params.fetchImpl ?? fetch;
    const apiKey = EnvConfig.getCartesiaApiKey();
    if (!apiKey) {
      throw new Error("CARTESIA_API_KEY is required to provision a Cartesia Managed Agent.");
    }

    const cfg = EnvConfig.getCartesiaConfig();
    const personaKey = params.gender === "male" ? "marcus" : "elena";
    const agentName = params.gender === "male" ? "Veyrai-Marcus-Vance-Interviewer" : "Veyrai-Elena-Rostova-Interviewer";

    // 1. Verify exact voice parity (NEVER swap Elena or Marcus voice silently!)
    const voiceCheck = await this.verifyVoiceParity(params.gender, doFetch);
    if (!voiceCheck.verified || !voiceCheck.voice) {
      throw new Error(
        `Voice parity validation failed for ${personaKey} (${voiceCheck.voiceId}): ${voiceCheck.error || "unavailable in Managed Agents"}`
      );
    }

    // 2. Discover best available Managed LLM dynamically
    const modelRec = await CartesiaModelDiscoveryService.selectBestModelForProfile(
      params.profile || "FAST_INTERVIEW",
      { fetchImpl: doFetch }
    );
    const model = modelRec.model;

    // 3. Ensure InterviewBrain tools exist
    const { toolIds } = await this.ensureInterviewBrainTools(doFetch);

    // Build compliant config payload respecting model fixed_temperature rules
    const modelConfig: Record<string, unknown> = {
      id: model.id,
      max_output_tokens: 1024,
    };
    if (model.fixed_temperature === null || model.fixed_temperature === undefined) {
      modelConfig.temperature = 0.35;
    }

    const baseConfig = {
      instructions: this.buildAgentInstructions({
        gender: params.gender,
        role: "Software Engineer",
        interviewType: "TECHNICAL",
      }),
      initial_message:
        params.gender === "male"
          ? "Hello, I'm Marcus Vance from Veyrai. Let's get started — walk me through the most production-critical system you have built recently."
          : "Hello, I'm Elena Rostova from Veyrai. To begin, walk me through the most architecturally challenging system you have owned recently.",
      model: modelConfig,
      language: { primary: "en" },
      audio: {
        input: {
          noise_suppression: "auto",
          keyterms: ["Veyrai", "PostgreSQL", "Redis", "Kafka", "Kubernetes", "TypeScript", "GraphQL"],
        },
        output: {
          voice_id: voiceCheck.voiceId,
          speed: 1.0,
        },
      },
      turn: {
        inactivity_check_in_secs: 18,
        inactivity_end_call_secs: 240,
      },
      ...(toolIds.length > 0 ? { tools: toolIds.map((id) => ({ id })) } : {}),
    };

    // 4. Resolve existing reusable agent ID (env -> in-memory cache -> Cartesia listAgents -> DB ProviderConfig)
    const cache = this.getAgentCache();
    let existingAgentId: string | null =
      (params.gender === "male" ? cfg.marcusAgentId : cfg.elenaAgentId) ||
      cache.get(personaKey) ||
      null;

    if (!existingAgentId) {
      const agents = await this.listAgents(doFetch);
      const matched = agents.find((a) => a.name === agentName);
      if (matched?.id) {
        existingAgentId = matched.id;
      }
    }

    if (!existingAgentId && params.persistToDb !== false) {
      try {
        const stored = await db.providerConfig.findFirst({
          where: {
            providerType: "VOICE_AGENT",
            providerName: agentName,
            isActive: true,
          },
        });
        if (stored) {
          const parsed = JSON.parse(stored.settings || "{}");
          if (parsed.agentId) existingAgentId = parsed.agentId;
        }
      } catch {
        // DB optional during isolated unit tests
      }
    }

    // 5. Reuse & reconcile configuration via PATCH if model/voice drifted, else create once via POST
    if (existingAgentId) {
      cache.set(personaKey, existingAgentId);
      const patchRes = await doFetch(`${CARTESIA_BASE_URL}/v1/agents/${encodeURIComponent(existingAgentId)}`, {
        method: "PATCH",
        headers: this.getHeaders(apiKey),
        body: JSON.stringify({
          config: {
            model: modelConfig,
            audio: baseConfig.audio,
            ...(toolIds.length > 0 ? { tools: toolIds.map((id) => ({ id })) } : {}),
          },
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (patchRes.ok) {
        return {
          agentId: existingAgentId,
          model,
          voiceId: voiceCheck.voiceId,
          voiceName: voiceCheck.voice.name,
          reused: true,
          toolCount: toolIds.length,
        };
      }
      // If configured ID returned 404 (deleted externally), fall through to recreate once
      if (patchRes.status !== 404) {
        const errText = await patchRes.text().catch(() => "");
        console.warn(`[CartesiaManagedAgent] PATCH agent ${existingAgentId} returned ${patchRes.status}: ${errText}`);
        return {
          agentId: existingAgentId,
          model,
          voiceId: voiceCheck.voiceId,
          voiceName: voiceCheck.voice.name,
          reused: true,
          toolCount: toolIds.length,
        };
      }
    }

    const createRes = await doFetch(`${CARTESIA_BASE_URL}/v1/agents`, {
      method: "POST",
      headers: this.getHeaders(apiKey),
      body: JSON.stringify({
        name: agentName,
        config: baseConfig,
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!createRes.ok) {
      const errText = await createRes.text().catch(() => "");
      throw new Error(`Failed to provision Cartesia Managed Agent (${createRes.status}): ${errText}`);
    }

    const created = (await createRes.json()) as ManagedAgentRecord;
    if (!created?.id) {
      throw new Error("Cartesia POST /v1/agents succeeded but returned no agent ID.");
    }

    cache.set(personaKey, created.id);

    if (params.persistToDb !== false) {
      try {
        await db.providerConfig.create({
          data: {
            providerType: "VOICE_AGENT",
            providerName: agentName,
            isActive: true,
            isHealthy: true,
            settings: JSON.stringify({
              agentId: created.id,
              voiceId: voiceCheck.voiceId,
              modelId: model.id,
              personaKey,
            }),
          },
        });
      } catch {
        // Non-fatal in test/ephemeral DB environments
      }
    }

    return {
      agentId: created.id,
      model,
      voiceId: voiceCheck.voiceId,
      voiceName: voiceCheck.voice.name,
      reused: false,
      toolCount: toolIds.length,
    };
  }

  /**
   * Mints a trusted short-lived single-use browser WebSocket session credential.
   * Server locks instructions, initial_message, voice_id, and dynamic_variables so the browser
   * cannot alter interviewer instructions or voice identity, and NEVER exposes CARTESIA_API_KEY.
   */
  public static async createBrowserWebSocketSession(params: {
    interviewId: string;
    role: string;
    interviewType: string;
    gender: "female" | "male";
    candidateName?: string;
    currentQuestion: string;
    currentStageName?: string;
    resumeSummary?: string;
    projectSummary?: string;
    profile?: ManagedInterviewProfile;
    fetchImpl?: typeof fetch;
  }): Promise<BrowserAgentSessionCredentials> {
    const doFetch = params.fetchImpl ?? fetch;
    const apiKey = EnvConfig.getCartesiaApiKey();
    const cfg = EnvConfig.getCartesiaConfig();

    if (!apiKey) {
      throw new Error("CARTESIA_API_KEY is not configured.");
    }

    const agent = await this.getOrProvisionReusableAgent({
      gender: params.gender,
      profile: params.profile,
      fetchImpl: doFetch,
    });

    const instructionsOverride = this.buildAgentInstructions({
      gender: params.gender,
      role: params.role,
      interviewType: params.interviewType,
      candidateName: params.candidateName,
      currentQuestion: params.currentQuestion,
      currentStageName: params.currentStageName,
      resumeSummary: params.resumeSummary,
      projectSummary: params.projectSummary,
    });

    const headers = this.getHeaders(apiKey);
    const sessionUrl = `${CARTESIA_BASE_URL}/v1/agents/websocket/${encodeURIComponent(agent.agentId)}/sessions`;

    // 1. Primary path: POST /v1/agents/websocket/{agentId}/sessions (single-use trusted session + overrides)
    try {
      const sessRes = await doFetch(sessionUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          config_overrides: {
            language: { primary: "en" },
            instructions: instructionsOverride,
            initial_message: params.currentQuestion,
            audio: {
              output: {
                voice_id: agent.voiceId,
                speed: 1.0,
              },
            },
          },
          dynamic_variables: {
            veyrai_interview_id: params.interviewId,
            candidate_name: params.candidateName || "Candidate",
            target_role: params.role,
            interview_type: params.interviewType,
          },
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (sessRes.ok) {
        const data = (await sessRes.json()) as {
          token?: string;
          access_token?: string;
          url?: string;
          expires_in?: number;
        };
        const token = data.token || data.access_token;
        if (token) {
          const wsUrl =
            data.url ||
            `${CARTESIA_WS_BASE_URL}/v1/agents/websocket/${encodeURIComponent(agent.agentId)}?access_token=${encodeURIComponent(token)}&cartesia_version=${encodeURIComponent(cfg.apiVersion)}`;
          return {
            agentId: agent.agentId,
            wsUrl,
            accessToken: token,
            tokenType: "single_use_session",
            expiresInSeconds: data.expires_in || 180,
            voiceId: agent.voiceId,
            voiceName: agent.voiceName,
            modelId: agent.model.id,
            modelDisplayName: agent.model.display_name,
            interviewerName: params.gender === "male" ? "Marcus Vance" : "Elena Rostova",
            interviewerGender: params.gender,
            recordingDisclosure:
              "Voice dialogue is streamed through Cartesia Managed Agents and redacted from external storage after Veyrai persists your authoritative transcript.",
          };
        }
      }
    } catch (err: unknown) {
      console.warn(
        "[CartesiaManagedAgent] /sessions endpoint unavailable or failed, falling back to short-lived scoped /access-token:",
        err instanceof Error ? err.message : String(err)
      );
    }

    // 2. Fallback path: Scoped short-lived agent-only token via POST /access-token (expires_in: 180s)
    const tokenRes = await doFetch(`${CARTESIA_BASE_URL}/access-token`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        grants: { agent: true },
        expires_in: 180,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text().catch(() => "");
      throw new Error(`Failed to mint scoped agent token (${tokenRes.status}): ${errText}`);
    }

    const tokenData = (await tokenRes.json()) as { token?: string };
    if (!tokenData?.token) {
      throw new Error("Cartesia /access-token response omitted token.");
    }

    const wsUrl = `${CARTESIA_WS_BASE_URL}/v1/agents/websocket/${encodeURIComponent(agent.agentId)}?access_token=${encodeURIComponent(tokenData.token)}&cartesia_version=${encodeURIComponent(cfg.apiVersion)}`;

    return {
      agentId: agent.agentId,
      wsUrl,
      accessToken: tokenData.token,
      tokenType: "scoped_agent_token",
      expiresInSeconds: 180,
      voiceId: agent.voiceId,
      voiceName: agent.voiceName,
      modelId: agent.model.id,
      modelDisplayName: agent.model.display_name,
      interviewerName: params.gender === "male" ? "Marcus Vance" : "Elena Rostova",
      interviewerGender: params.gender,
      recordingDisclosure:
        "Voice dialogue is streamed through Cartesia Managed Agents and redacted from external storage after Veyrai persists your authoritative transcript.",
    };
  }

  /**
   * Retrieves Cartesia call metadata/transcript (used for reconciliation prior to purge).
   */
  public static async getAgentCall(
    callId: string,
    fetchImpl: typeof fetch = fetch
  ): Promise<Record<string, unknown> | null> {
    const apiKey = EnvConfig.getCartesiaApiKey();
    if (!apiKey || !callId) return null;

    const res = await fetchImpl(`${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(callId)}`, {
      method: "GET",
      headers: this.getHeaders(apiKey),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  }

  /**
   * Cancels an active Cartesia Managed Agent call cleanly.
   */
  public static async cancelAgentCall(
    callId: string,
    fetchImpl: typeof fetch = fetch
  ): Promise<{ cancelled: boolean; status: number }> {
    const apiKey = EnvConfig.getCartesiaApiKey();
    if (!apiKey || !callId) return { cancelled: false, status: 400 };

    const res = await fetchImpl(`${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(callId)}/cancel`, {
      method: "POST",
      headers: this.getHeaders(apiKey),
      signal: AbortSignal.timeout(8000),
    });
    return { cancelled: res.ok, status: res.status };
  }

  /**
   * Permanently deletes a completed/failed call's recording, transcript, summary, dynamic variables,
   * and metadata from Cartesia (sets redacted_at on Cartesia call history).
   */
  public static async redactAndDeleteAgentCall(
    callId: string,
    fetchImpl: typeof fetch = fetch
  ): Promise<CallRedactionResult> {
    const apiKey = EnvConfig.getCartesiaApiKey();
    if (!apiKey || !callId) {
      return {
        callId,
        redacted: false,
        status: 400,
        redactedAt: new Date().toISOString(),
        error: "Missing API key or callId",
      };
    }

    try {
      const res = await fetchImpl(`${CARTESIA_BASE_URL}/agents/calls/${encodeURIComponent(callId)}`, {
        method: "DELETE",
        headers: this.getHeaders(apiKey),
        signal: AbortSignal.timeout(8000),
      });

      if (!res.ok && res.status !== 404) {
        const msg = await res.text().catch(() => "");
        return {
          callId,
          redacted: false,
          status: res.status,
          redactedAt: new Date().toISOString(),
          error: `DELETE /agents/calls/${callId} failed (${res.status}): ${msg.slice(0, 150)}`,
        };
      }

      return {
        callId,
        redacted: true,
        status: res.status,
        redactedAt: new Date().toISOString(),
      };
    } catch (err: unknown) {
      return {
        callId,
        redacted: false,
        status: 500,
        redactedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
