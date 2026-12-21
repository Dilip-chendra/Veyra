/**
 * tests/cartesia_managed_agent_grant.test.mjs
 *
 * Comprehensive Verification & Benchmark Suite for Cartesia Startup Grant Utilization
 * and Managed Agents + Managed LLM Architecture Integration.
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { EnvConfig } from "../src/lib/config/env.ts";
import { CartesiaModelDiscoveryService } from "../src/lib/services/cartesiaModelDiscoveryService.ts";
import {
  CartesiaManagedAgentProvider,
  INTERVIEW_BRAIN_CLIENT_TOOLS,
} from "../src/lib/providers/cartesiaManagedAgentProvider.ts";
import { CartesiaUsageMonitor } from "../src/lib/services/cartesiaUsageMonitor.ts";
import { AIProviderRouter } from "../src/lib/services/aiProviderRouter.ts";

const ROOT = process.cwd();

const MOCK_LIVE_CATALOGUE = {
  data: [
    {
      id: "gpt-5.4-mini",
      display_name: "GPT-5.4 mini",
      provider: "OpenAI",
      description: null,
      fixed_temperature: null,
      average_latency_ms: 552,
      pricing: {
        currency: "USD",
        input_per_million_tokens: "0.75",
        output_per_million_tokens: "4.5",
        cache_read_per_million_tokens: "0.075",
      },
    },
    {
      id: "gpt-4.1",
      display_name: "GPT-4.1",
      provider: "OpenAI",
      description: null,
      fixed_temperature: null,
      average_latency_ms: 683,
      pricing: {
        currency: "USD",
        input_per_million_tokens: "2",
        output_per_million_tokens: "8",
        cache_read_per_million_tokens: "0.5",
      },
    },
    {
      id: "claude-sonnet-5",
      display_name: "Claude Sonnet 5",
      provider: "Anthropic",
      description: null,
      fixed_temperature: 1,
      average_latency_ms: 731,
      pricing: {
        currency: "USD",
        input_per_million_tokens: "2",
        output_per_million_tokens: "10",
        cache_read_per_million_tokens: "0.2",
      },
    },
    {
      id: "gpt-5.6-luna",
      display_name: "GPT-5.6 Luna",
      provider: "OpenAI",
      description: null,
      fixed_temperature: null,
      average_latency_ms: 827,
      pricing: {
        currency: "USD",
        input_per_million_tokens: "0.2",
        output_per_million_tokens: "1.2",
        cache_read_per_million_tokens: "0.02",
      },
    },
    {
      id: "claude-haiku-5.5",
      display_name: "Claude Haiku 5.5",
      provider: "Anthropic",
      description: null,
      fixed_temperature: 1,
      average_latency_ms: 2105,
      pricing: {
        currency: "USD",
        input_per_million_tokens: "0.1",
        output_per_million_tokens: "0.5",
        cache_read_per_million_tokens: "0.01",
      },
    },
  ],
};

test("PART 1 & 12: Startup Environment Validation & Admin Key Boundary", () => {
  const prevKey = process.env.CARTESIA_API_KEY;
  const prevAdmin = process.env.CARTESIA_ADMIN_API_KEY;
  const prevEnabled = process.env.CARTESIA_MANAGED_AGENTS_ENABLED;

  try {
    process.env.CARTESIA_API_KEY = "sk_car_test_placeholder_key_value";
    delete process.env.CARTESIA_ADMIN_API_KEY;
    process.env.CARTESIA_MANAGED_AGENTS_ENABLED = "true";

    const diag = EnvConfig.validateCartesiaConfig();
    assert.equal(diag.valid, true, "Voice IDs and standard API key validate cleanly");
    assert.ok(
      diag.warnings.some((w) => w.includes("CARTESIA_ADMIN_API_KEY")),
      "Warns cleanly when Admin API key is missing while Managed Agents enabled"
    );
    const diagText = JSON.stringify(diag);
    assert.equal(diagText.includes("sk_car_test_placeholder"), false, "Diagnostics must never echo secrets");
  } finally {
    process.env.CARTESIA_API_KEY = prevKey;
    if (prevAdmin) process.env.CARTESIA_ADMIN_API_KEY = prevAdmin;
    else delete process.env.CARTESIA_ADMIN_API_KEY;
    if (prevEnabled) process.env.CARTESIA_MANAGED_AGENTS_ENABLED = prevEnabled;
    else delete process.env.CARTESIA_MANAGED_AGENTS_ENABLED;
  }
});

test("PART 3 & 6: Dynamic Model Discovery, Removed Model Fallback & Cost Profiling", async () => {
  const prevKey = process.env.CARTESIA_API_KEY;
  process.env.CARTESIA_API_KEY = "sk_car_test_discovery";
  CartesiaModelDiscoveryService.clearCache();

  try {
    const mockFetch = async (url) => {
      assert.ok(String(url).endsWith("/v1/agents/models"));
      return new Response(JSON.stringify(MOCK_LIVE_CATALOGUE), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const catalogue = await CartesiaModelDiscoveryService.discoverModels({
      forceRefresh: true,
      fetchImpl: mockFetch,
    });
    assert.equal(catalogue.source, "live_api");
    assert.equal(catalogue.models.length, 5);
    assert.deepEqual(catalogue.providersPresent, ["Anthropic", "OpenAI"]);

    // Verify profile routing selects optimal models from live catalogue
    const fast = await CartesiaModelDiscoveryService.selectBestModelForProfile("FAST_INTERVIEW", {
      fetchImpl: mockFetch,
    });
    assert.equal(fast.model.id, "gpt-5.4-mini", "FAST_INTERVIEW selects lowest-latency 552ms model");
    assert.ok(fast.estimatedCostPer30MinUsd < 1.05, "30-min interview cost remains around ~$1.00");

    const tech = await CartesiaModelDiscoveryService.selectBestModelForProfile("TECHNICAL_INTERVIEW", {
      fetchImpl: mockFetch,
    });
    assert.equal(tech.model.id, "gpt-4.1", "TECHNICAL_INTERVIEW prefers reasoning quality at <700ms");

    const budget = await CartesiaModelDiscoveryService.selectBestModelForProfile("BUDGET_SAVER", {
      fetchImpl: mockFetch,
    });
    assert.equal(budget.model.id, "gpt-5.6-luna", "BUDGET_SAVER chooses $0.20/$1.20 luna model over 2105ms haiku-5.5");

    // Verify removed / retired model override gracefully falls back instead of failing!
    const fallbackOnMissingOverride = await CartesiaModelDiscoveryService.selectBestModelForProfile(
      "FAST_INTERVIEW",
      {
        overrideModelId: "gemini-nonexistent-model-v0",
        fetchImpl: mockFetch,
      }
    );
    assert.notEqual(
      fallbackOnMissingOverride.model.id,
      "gemini-nonexistent-model-v0",
      "Must NEVER route to a model absent from live /v1/agents/models"
    );
  } finally {
    CartesiaModelDiscoveryService.clearCache();
    process.env.CARTESIA_API_KEY = prevKey;
  }
});

test("PART 4, 5 & 7: Reusable Agent Lifecycle, Voice Parity Lock & InterviewBrain Tools", async () => {
  const prevKey = process.env.CARTESIA_API_KEY;
  process.env.CARTESIA_API_KEY = "sk_car_test_agent";
  CartesiaModelDiscoveryService.clearCache();

  let postAgentCount = 0;
  let patchAgentCount = 0;

  const mockFetch = async (url, init) => {
    const u = String(url);
    const method = init?.method || "GET";

    if (u.includes("/voices/0ee8beaa-db49-4024-940d-c7ea09b590b3")) {
      return new Response(
        JSON.stringify({
          id: "0ee8beaa-db49-4024-940d-c7ea09b590b3",
          name: "Morgan",
          status: "active",
          gender: "feminine",
          language: "en",
        }),
        { status: 200 }
      );
    }
    if (u.includes("/v1/agents/models")) {
      return new Response(JSON.stringify(MOCK_LIVE_CATALOGUE), { status: 200 });
    }
    if (u.endsWith("/v1/agents/tools") && method === "GET") {
      return new Response(
        JSON.stringify({
          data: INTERVIEW_BRAIN_CLIENT_TOOLS.map((t, i) => ({ id: `tool_${i}`, name: t.name })),
        }),
        { status: 200 }
      );
    }
    if (u.endsWith("/v1/agents") && method === "GET") {
      return new Response(
        JSON.stringify({
          data: postAgentCount > 0 ? [{ id: "agent_elena_reusable_01", name: "Veyrai-Elena-Rostova-Interviewer" }] : [],
        }),
        { status: 200 }
      );
    }
    if (u.endsWith("/v1/agents") && method === "POST") {
      postAgentCount += 1;
      const body = JSON.parse(String(init.body));
      assert.equal(
        body.config.audio.output.voice_id,
        "0ee8beaa-db49-4024-940d-c7ea09b590b3",
        "Must preserve Elena Rostova's exact verified voice ID"
      );
      assert.ok(
        body.config.tools.length === INTERVIEW_BRAIN_CLIENT_TOOLS.length,
        "Must attach all 9 InterviewBrain client tools"
      );
      return new Response(JSON.stringify({ id: "agent_elena_reusable_01", name: body.name }), {
        status: 200,
      });
    }
    if (u.includes("/v1/agents/agent_elena_reusable_01") && method === "PATCH") {
      patchAgentCount += 1;
      return new Response(JSON.stringify({ id: "agent_elena_reusable_01" }), { status: 200 });
    }
    return new Response("Not Found", { status: 404 });
  };

  try {
    // First call provisions reusable Elena agent once
    const first = await CartesiaManagedAgentProvider.getOrProvisionReusableAgent({
      gender: "female",
      fetchImpl: mockFetch,
      persistToDb: false,
    });
    assert.equal(first.agentId, "agent_elena_reusable_01");
    assert.equal(first.reused, false);
    assert.equal(first.voiceName, "Morgan");
    assert.equal(first.toolCount, INTERVIEW_BRAIN_CLIENT_TOOLS.length);

    // Second call reuses agent WITHOUT creating a new Managed Agent
    const second = await CartesiaManagedAgentProvider.getOrProvisionReusableAgent({
      gender: "female",
      fetchImpl: mockFetch,
      persistToDb: false,
    });
    assert.equal(second.agentId, "agent_elena_reusable_01");
    assert.equal(second.reused, true);
    assert.equal(postAgentCount, 1, "Must NEVER create duplicate agents across refreshes");
    assert.equal(patchAgentCount, 1);

    // Check required InterviewBrain tool coverage
    const toolNames = INTERVIEW_BRAIN_CLIENT_TOOLS.map((t) => t.name);
    for (const reqTool of [
      "get_active_interview_context",
      "get_current_question",
      "submit_candidate_response",
      "request_follow_up",
      "request_clarification",
      "complete_interview_turn",
      "request_coding_task",
      "request_mode_change",
      "get_candidate_project_context",
    ]) {
      assert.ok(toolNames.includes(reqTool), `Required InterviewBrain tool '${reqTool}' registered`);
    }
  } finally {
    CartesiaModelDiscoveryService.clearCache();
    process.env.CARTESIA_API_KEY = prevKey;
  }
});

test("PART 7 GUARD: Unavailable Elena voice throws hard error instead of silent swap", async () => {
  const prevKey = process.env.CARTESIA_API_KEY;
  process.env.CARTESIA_API_KEY = "sk_car_test_voice_guard";

  const mockFetch = async () =>
    new Response(JSON.stringify({ error: "Voice retired" }), { status: 404 });

  try {
    await assert.rejects(
      async () => {
        await CartesiaManagedAgentProvider.getOrProvisionReusableAgent({
          gender: "female",
          fetchImpl: mockFetch,
          persistToDb: false,
        });
      },
      /Voice parity validation failed/,
      "Must refuse to launch Managed Agent if Elena's exact voice is unavailable"
    );
  } finally {
    process.env.CARTESIA_API_KEY = prevKey;
  }
});

test("PART 8 & 10: Scoped Browser Session Minting & Recording Redaction (DELETE /agents/calls/{id})", async () => {
  const prevKey = process.env.CARTESIA_API_KEY;
  process.env.CARTESIA_API_KEY = "sk_car_secret_never_expose_in_ws";
  CartesiaModelDiscoveryService.clearCache();

  const mockFetch = async (url, init) => {
    const u = String(url);
    const method = init?.method || "GET";

    if (u.includes("/voices/0ee8beaa-db49-4024-940d-c7ea09b590b3")) {
      return new Response(
        JSON.stringify({ id: "0ee8beaa-db49-4024-940d-c7ea09b590b3", name: "Morgan", status: "active" }),
        { status: 200 }
      );
    }
    if (u.includes("/v1/agents/models")) {
      return new Response(JSON.stringify(MOCK_LIVE_CATALOGUE), { status: 200 });
    }
    if (u.includes("/v1/agents/tools")) {
      return new Response(JSON.stringify({ data: [{ id: "t1", name: "submit_candidate_response" }] }), {
        status: 200,
      });
    }
    if (u.includes("/websocket/") && u.endsWith("/sessions") && method === "POST") {
      return new Response(
        JSON.stringify({
          token: "tok_single_use_ephemeral_123",
          expires_in: 120,
        }),
        { status: 200 }
      );
    }
    if (u.endsWith("/agents/calls/call_abc999") && method === "DELETE") {
      return new Response(JSON.stringify({ redacted_at: "2026-12-05T02:00:00Z" }), { status: 200 });
    }
    return new Response(JSON.stringify({ data: [{ id: "agent_elena_reusable_01", name: "Veyrai-Elena-Rostova-Interviewer" }] }), {
      status: 200,
    });
  };

  try {
    const creds = await CartesiaManagedAgentProvider.createBrowserWebSocketSession({
      interviewId: "iv_test_001",
      role: "Staff Distributed Systems Engineer",
      interviewType: "SYSTEM_DESIGN",
      gender: "female",
      candidateName: "Test Candidate",
      currentQuestion: "Walk me through your consensus architecture.",
      fetchImpl: mockFetch,
    });

    assert.equal(creds.tokenType, "single_use_session");
    assert.equal(creds.accessToken, "tok_single_use_ephemeral_123");
    assert.ok(creds.wsUrl.startsWith("wss://api.cartesia.ai/v1/agents/websocket/"));
    assert.equal(
      creds.wsUrl.includes("sk_car_secret_never_expose"),
      false,
      "CARTESIA_API_KEY must NEVER appear in WebSocket URL"
    );

    const redaction = await CartesiaManagedAgentProvider.redactAndDeleteAgentCall("call_abc999", mockFetch);
    assert.equal(redaction.redacted, true);
    assert.equal(redaction.status, 200);
  } finally {
    CartesiaModelDiscoveryService.clearCache();
    process.env.CARTESIA_API_KEY = prevKey;
  }
});

test("PART 11: Two-Wallet Separation, Unavailable Admin Balance & Quota Exhaustion Guard", async () => {
  const prevKey = process.env.CARTESIA_API_KEY;
  const prevAdmin = process.env.CARTESIA_ADMIN_API_KEY;
  const prevEnabled = process.env.CARTESIA_MANAGED_AGENTS_ENABLED;
  const prevModes = process.env.CARTESIA_MANAGED_AGENTS_ALLOWED_MODES;

  try {
    process.env.CARTESIA_API_KEY = "sk_car_test_monitor";
    delete process.env.CARTESIA_ADMIN_API_KEY;
    process.env.CARTESIA_MANAGED_AGENTS_ENABLED = "true";
    process.env.CARTESIA_MANAGED_AGENTS_ALLOWED_MODES = "TECHNICAL,SYSTEM_DESIGN";

    // Without Admin Key, wallets report UNAVAILABLE cleanly rather than fabricating numbers
    const snapMissingAdmin = await CartesiaUsageMonitor.getSnapshot();
    assert.equal(snapMissingAdmin.speechCreditsWallet.status, "UNAVAILABLE");
    assert.equal(snapMissingAdmin.managedAgentWallet.status, "UNAVAILABLE");
    assert.equal(snapMissingAdmin.speechCreditsWallet.remainingCredits, null);
    assert.equal(snapMissingAdmin.managedAgentWallet.remainingAgentCents, null);
    assert.equal(snapMissingAdmin.grantUtilizationConfirmedByAdminApi, false);

    // With Admin Key & Exhausted Prepaid Dollars ($0.20 remaining < $0.50 floor), guard pauses Managed Agents
    process.env.CARTESIA_ADMIN_API_KEY = "sk_car_admin_test_key";
    CartesiaModelDiscoveryService.clearCache();

    const mockExhaustedFetch = async (url) => {
      const u = String(url);
      if (u.endsWith("/balance")) {
        return new Response(
          JSON.stringify({ remaining_credits: 7900000, remaining_agent_cents: 20 }),
          { status: 200 }
        );
      }
      if (u.endsWith("/concurrency")) {
        return new Response(JSON.stringify({ active: 1, limit: 10 }), { status: 200 });
      }
      if (u.includes("/v1/agents/models")) {
        return new Response(JSON.stringify(MOCK_LIVE_CATALOGUE), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    };

    const gate = await CartesiaUsageMonitor.canLaunchManagedAgentSession({
      interviewType: "TECHNICAL",
      fetchImpl: mockExhaustedFetch,
    });
    assert.equal(gate.allowed, false, "Must block new Managed Agent calls when prepaid balance exhausted");
    assert.equal(gate.fallbackMode, "standalone_voice", "Must gracefully fall back to standalone Sonic/Ink");

    // Non-opted-in mode in phased rollout stays on standalone
    const snapLiveOk = await CartesiaUsageMonitor.canLaunchManagedAgentSession({
      interviewType: "BEHAVIORAL",
      fetchImpl: async (url) => {
        if (String(url).includes("/v1/agents/models")) {
          return new Response(JSON.stringify(MOCK_LIVE_CATALOGUE), { status: 200 });
        }
        return new Response("{}", { status: 404 });
      },
    });
    assert.equal(snapLiveOk.allowed, false, "Phased rollout gates interview modes outside ALLOWED_MODES");
  } finally {
    CartesiaModelDiscoveryService.clearCache();
    process.env.CARTESIA_API_KEY = prevKey;
    if (prevAdmin) process.env.CARTESIA_ADMIN_API_KEY = prevAdmin;
    else delete process.env.CARTESIA_ADMIN_API_KEY;
    if (prevEnabled) process.env.CARTESIA_MANAGED_AGENTS_ENABLED = prevEnabled;
    else delete process.env.CARTESIA_MANAGED_AGENTS_ENABLED;
    if (prevModes) process.env.CARTESIA_MANAGED_AGENTS_ALLOWED_MODES = prevModes;
    else delete process.env.CARTESIA_MANAGED_AGENTS_ALLOWED_MODES;
  }
});

test("PART 9, 10, 13 & 15: Audio Pipeline Mutual Exclusion, Privacy Disclosures & AIProviderRouter Contracts", () => {
  // 1. VoiceController mutual exclusion contract
  const voiceCtrl = fs.readFileSync(
    path.join(ROOT, "src", "components", "voice", "VoiceController.tsx"),
    "utf-8"
  );
  assert.ok(
    voiceCtrl.includes('transportMode === "managed_agent"') &&
      voiceCtrl.includes('transportMode === "standalone"'),
    "VoiceController must separate managed_agent vs standalone transport modes"
  );
  assert.ok(
    voiceCtrl.includes('if (transportMode !== "standalone")'),
    "Standalone Sonic TTS playback must NOT fire when Managed Agent owns the conversation"
  );

  // 2. Client hook implements full Cartesia WebSocket protocol
  const hookContent = fs.readFileSync(
    path.join(ROOT, "src", "hooks", "useCartesiaManagedAgent.ts"),
    "utf-8"
  );
  for (const eventName of [
    "session_create",
    "session_ready",
    "audio_input",
    "audio_output",
    "audio_output_clear",
    "turn_started",
    "turn_output_text_delta",
    "turn_ended",
    "client_tool_call",
    "client_tool_result",
  ]) {
    assert.ok(hookContent.includes(eventName), `Hook handles Cartesia WebSocket event '${eventName}'`);
  }

  // 3. Privacy & consent transparency
  const privacyPage = fs.readFileSync(path.join(ROOT, "src", "app", "privacy", "page.tsx"), "utf-8");
  assert.ok(
    privacyPage.includes("Cartesia") && privacyPage.includes("DELETE /agents/calls/"),
    "Privacy policy discloses Cartesia audio streaming and automated call redaction"
  );
  const modal = fs.readFileSync(
    path.join(ROOT, "src", "components", "interview", "SecureAssessmentModal.tsx"),
    "utf-8"
  );
  assert.ok(
    modal.includes("Cartesia"),
    "Candidate preflight modal informs candidates of external voice infrastructure & redaction"
  );

  // 4. AIProviderRouter still enforces free-only guard for non-agent tasks
  assert.equal(AIProviderRouter.isFreeOnly(), true);
});


test("Managed Agent client tools use Cartesia 2026-08-14 event fields and response expectation", () => {
  const hook = fs.readFileSync(path.join(ROOT, "src/hooks/useCartesiaManagedAgent.ts"), "utf8");
  assert.match(hook, /msg\.tool_name \|\| msg\.name/);
  assert.match(hook, /msg\.parameters \|\| msg\.arguments/);
  assert.match(hook, /msg\.expects_response !== false/);
  assert.match(hook, /is_error: resultPayload\.ok !== true/);
});


test("Recording redaction requires a trusted call-to-interview binding", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeVoice.ts"), "utf8");
  const handler = src.slice(src.indexOf("export async function handleCartesiaCallRedactPost"));
  assert.match(handler, /"payload"::jsonb->>'callId' = \$2/);
  assert.match(handler, /call\?\.dynamic_variables\?\.veyrai_interview_id !== body\.interviewId/);
  assert.ok(handler.indexOf("Call is not associated with this interview.") < handler.indexOf('method: "DELETE"'));
});


test("Resume Advisor completion verifies the advisor session and provider call before reading or deleting recordings", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/cloudflare/edgeResumeIntelligence.ts"), "utf8");
  assert.match(src, /veyrai_resume_advisor_session_id: advisorSessionId/);
  const patch = src.slice(src.indexOf("export async function handleResumeAdvisorPatch"));
  assert.match(patch, /WHERE "id" = \$1 AND "documentId" = \$2 AND "userId" = \$3/);
  assert.match(patch, /variables\.veyrai_resume_advisor_session_id === body\.sessionId/);
  assert.match(patch, /variables\.veyrai_resume_doc_id === docId/);
  assert.match(patch, /requestedCallId && verifiedCall && apiKey && shouldRedact/);
});
