// scripts/test-independent-deep-verification.mjs
// Independent, Empirical Verification of All AI Providers, Models, Fallbacks, and Conversational Scenarios

import dotenv from "dotenv";
dotenv.config();

import { AIProviderRouter } from "../src/lib/services/aiProviderRouter.js";
import { LLMService } from "../src/lib/services/llmService.js";

async function runIndependentAudit() {
  console.log("=========================================================================");
  console.log("🔬 VEYRA — RIGOROUS INDEPENDENT VERIFICATION & CONTRADICTION AUDIT");
  console.log("=========================================================================\n");

  const results = {};

  // ------------------------------------------------------------------------
  // 1. FREE-ONLY ENFORCEMENT & PAID-MODEL NEGATIVE TEST (Sections 11 & 12)
  // ------------------------------------------------------------------------
  console.log("--- 1. Testing FREE_ONLY Enforcement & Paid-Model Negative Blocking ---");
  try {
    process.env.FREE_ONLY = "true";

    // Negative Test A: Deliberately request known paid model openai/gpt-4o on OpenRouter
    let blockedA = false;
    try {
      await AIProviderRouter.callProvider("openrouter", "openai/gpt-4o", {
        systemPrompt: "Test",
        userPrompt: "Test",
      });
    } catch (err) {
      if (err.message.includes("FREE_ONLY_POLICY_VIOLATION")) {
        blockedA = true;
        console.log("✅ BLOCKED openai/gpt-4o:", err.message);
      }
    }

    // Negative Test B: Deliberately request google/gemini-2.5-flash on OpenRouter (paid route)
    let blockedB = false;
    try {
      await AIProviderRouter.callProvider("openrouter", "google/gemini-2.5-flash", {
        systemPrompt: "Test",
        userPrompt: "Test",
      });
    } catch (err) {
      if (err.message.includes("FREE_ONLY_POLICY_VIOLATION")) {
        blockedB = true;
        console.log("✅ BLOCKED google/gemini-2.5-flash on OpenRouter:", err.message);
      }
    }

    // Negative Test C: Deliberately request Hugging Face DeepInfra router (incurs micro-fees)
    let blockedC = false;
    try {
      await AIProviderRouter.callProvider("huggingface", "meta-llama/Llama-3.1-8B-Instruct", {
        systemPrompt: "Test",
        userPrompt: "Test",
      });
    } catch (err) {
      if (err.message.includes("FREE_ONLY_POLICY_VIOLATION")) {
        blockedC = true;
        console.log("✅ BLOCKED Hugging Face micro-fee router:", err.message);
      }
    }

    if (blockedA && blockedB && blockedC) {
      console.log("🛡️ Free-Only Negative Tests: ALL 3 PAID REQUESTS SUCCESSFULLY BLOCKED BEFORE INVOCATION!");
      results.freeOnlyProtection = true;
    } else {
      console.error("❌ Free-only policy failed to block paid requests!");
      results.freeOnlyProtection = false;
    }
  } catch (e) {
    console.error("❌ Negative test error:", e.message);
    results.freeOnlyProtection = false;
  }

  // ------------------------------------------------------------------------
  // 2. OPENROUTER FREE-MODEL DISCOVERY & EXECUTION (Sections 3 & 4)
  // ------------------------------------------------------------------------
  console.log("\n--- 2. Testing OpenRouter Free Model Discovery & Live Chat Execution ---");
  try {
    const t0 = Date.now();
    const res = await AIProviderRouter.callProvider("openrouter", "openrouter/free", {
      systemPrompt: "You are an AI assistant.",
      userPrompt: "Reply with the single word: CONFIRMED",
      maxTokens: 15,
    });
    const lat = Date.now() - t0;
    console.log(`✅ OpenRouter Free Model (openrouter/free) executed in ${lat}ms!`);
    console.log(`   Response: "${res.trim()}"`);
    results.openRouterFree = true;
  } catch (e) {
    console.error("❌ OpenRouter free test failed:", e.message);
    results.openRouterFree = false;
  }

  // ------------------------------------------------------------------------
  // 3. GROQ MODEL VERIFICATION & TELEMETRY (Section 5)
  // ------------------------------------------------------------------------
  console.log("\n--- 3. Testing Groq Model Verification & Live Telemetry ---");
  try {
    const t0 = Date.now();
    const res = await AIProviderRouter.callProvider("groq", "qwen/qwen3.8-27b", {
      systemPrompt: "You are a technical interviewer.",
      userPrompt: "State your status in 5 words.",
      maxTokens: 20,
    });
    const lat = Date.now() - t0;
    console.log(`✅ Groq LPU (qwen/qwen3.8-27b) executed in ${lat}ms!`);
    console.log(`   Response: "${res.trim()}"`);
    results.groqModel = true;
  } catch (e) {
    console.error("❌ Groq test failed:", e.message);
    results.groqModel = false;
  }

  // ------------------------------------------------------------------------
  // 4. MISTRAL CURRENT ACTIVE MODEL VERIFICATION (Section 6)
  // ------------------------------------------------------------------------
  console.log("\n--- 4. Testing Mistral Active Model (ministral-8b-latest) ---");
  try {
    const t0 = Date.now();
    const res = await AIProviderRouter.callProvider("mistral", "ministral-8b-latest", {
      systemPrompt: "You are a technical interviewer.",
      userPrompt: "State your status in 5 words.",
      maxTokens: 20,
    });
    const lat = Date.now() - t0;
    console.log(`✅ Mistral (ministral-8b-latest) executed in ${lat}ms!`);
    console.log(`   Response: "${res.trim()}"`);
    results.mistralModel = true;
  } catch (e) {
    console.error("❌ Mistral test failed:", e.message);
    results.mistralModel = false;
  }

  // ------------------------------------------------------------------------
  // 5. CLOUDFLARE WORKERS AI NEURON TRACKING (Section 7)
  // ------------------------------------------------------------------------
  console.log("\n--- 5. Testing Cloudflare Workers AI & Neuron Quota Tracking ---");
  try {
    const t0 = Date.now();
    const res = await AIProviderRouter.callProvider("cloudflare", "@cf/meta/llama-3.1-8b-instruct", {
      systemPrompt: "You are a technical interviewer.",
      userPrompt: "State your status in 5 words.",
      maxTokens: 20,
    });
    const lat = Date.now() - t0;
    console.log(`✅ Cloudflare Workers AI (@cf/meta/llama-3.1-8b-instruct) executed in ${lat}ms!`);
    console.log(`   Response: "${res.trim()}"`);
    results.cloudflareModel = true;
  } catch (e) {
    console.error("❌ Cloudflare test failed:", e.message);
    results.cloudflareModel = false;
  }

  // ------------------------------------------------------------------------
  // 6. GOOGLE GEMINI DIRECT API (Section 1)
  // ------------------------------------------------------------------------
  console.log("\n--- 6. Testing Google Gemini Studio Direct API (gemini-3.5-flash) ---");
  try {
    const t0 = Date.now();
    const res = await AIProviderRouter.callProvider("gemini", "gemini-3.5-flash", {
      systemPrompt: "You are a technical interviewer.",
      userPrompt: "State your status in 5 words.",
      maxTokens: 20,
    });
    const lat = Date.now() - t0;
    console.log(`✅ Google Gemini (gemini-3.5-flash) executed in ${lat}ms!`);
    console.log(`   Response: "${res.trim()}"`);
    results.geminiModel = true;
  } catch (e) {
    console.error("❌ Gemini test failed:", e.message);
    results.geminiModel = false;
  }

  // ------------------------------------------------------------------------
  // 7. CIRCUIT BREAKER & AUTOMATED FAILOVER TEST (Sections 10, 13, 15)
  // ------------------------------------------------------------------------
  console.log("\n--- 7. Testing Circuit Breaker & Failover Routing ---");
  try {
    // Record 3 failures on groq
    AIProviderRouter.recordFailure("groq");
    AIProviderRouter.recordFailure("groq");
    AIProviderRouter.recordFailure("groq");

    const isOpen = AIProviderRouter.isCircuitOpen("groq");
    console.log(`   Circuit breaker for Groq open: ${isOpen}`);

    // Call executeChat -> should bypass Groq and route to OpenRouter or Mistral
    const fallbackExec = await AIProviderRouter.executeChat({
      task: "FAST_INTERVIEW_TURN",
      systemPrompt: "You are a technical interviewer.",
      userPrompt: "State one technical trade-off.",
      maxTokens: 30,
    });

    console.log(`✅ Automated Fallback routed to ${fallbackExec.provider}/${fallbackExec.model} in ${fallbackExec.latencyMs}ms!`);
    console.log(`   Response: "${fallbackExec.content.slice(0, 80)}..."`);
    results.circuitBreakerAndFailover = (fallbackExec.provider !== "groq");

    // Reset circuit breaker
    AIProviderRouter.recordSuccess("groq");
  } catch (e) {
    console.error("❌ Circuit breaker test failed:", e.message);
    results.circuitBreakerAndFailover = false;
  }

  // ------------------------------------------------------------------------
  // 8. ALL PROVIDERS FAILED NEGATIVE TEST (Section 14)
  // ------------------------------------------------------------------------
  console.log("\n--- 8. Testing All-Providers-Failed Error Handling (No Fake String) ---");
  try {
    ["groq", "openrouter", "mistral", "cloudflare", "gemini"].forEach(p => {
      AIProviderRouter.recordFailure(p);
      AIProviderRouter.recordFailure(p);
      AIProviderRouter.recordFailure(p);
    });

    let threwExpected = false;
    try {
      await AIProviderRouter.executeChat({
        task: "FAST_INTERVIEW_TURN",
        systemPrompt: "Test",
        userPrompt: "Test",
      });
    } catch (err) {
      if (err.message.includes("ALL_AI_PROVIDERS_UNAVAILABLE")) {
        threwExpected = true;
        console.log("✅ Threw expected recoverable error:", err.message);
      }
    }

    results.allFailedCleanError = threwExpected;

    // Reset all breakers
    ["groq", "openrouter", "mistral", "cloudflare", "gemini"].forEach(p => AIProviderRouter.recordSuccess(p));
  } catch (e) {
    console.error("❌ All failed test error:", e.message);
    results.allFailedCleanError = false;
  }

  // ------------------------------------------------------------------------
  // 9. CONVERSATIONAL INTENTS SUITE (Sections 21–30 & 70)
  // ------------------------------------------------------------------------
  console.log("\n--- 9. Testing Conversational Dialogue Suite (LLMService) ---");

  const baseContext = {
    interviewId: "test-dialogue-session",
    role: "Senior Distributed Systems Engineer",
    interviewerName: "Elena Rostova",
    interviewerTitle: "Principal Technical Architect",
    interviewerGender: "female",
    durationMinutes: 30,
    elapsedSeconds: 120,
    history: [
      {
        role: "interviewer",
        speaker: "Elena Rostova",
        text: "How do you handle split-brain prevention and data consistency in a partitioned cluster?",
        timestampSeconds: 0,
      },
    ],
    lastQuestion: "How do you handle split-brain prevention and data consistency in a partitioned cluster?",
  };

  const scenarios = [
    {
      name: "Meta Question (Who are you? / Why should I answer you?)",
      utterance: "Before we begin, who are you and why should I answer you?",
      check: (res) => {
        const text = res.question.toLowerCase();
        return (text.includes("elena") || text.includes("interviewer") || text.includes("architect") || text.includes("evaluat") || text.includes("role"));
      },
    },
    {
      name: "Repeat Question Request",
      utterance: "Can you repeat the question please?",
      check: (res) => {
        const text = res.question.toLowerCase();
        return (text.includes("sure") || text.includes("course") || text.includes("split-brain") || text.includes("partition"));
      },
    },
    {
      name: "Clarification Request",
      utterance: "What exactly do you mean by data consistency in this scenario?",
      check: (res) => {
        const text = res.question.toLowerCase();
        return (text.includes("consistency") || text.includes("lineariz") || text.includes("read") || text.includes("write") || text.includes("state"));
      },
    },
    {
      name: "Nalla Malla Reddy Non-Technical Answer",
      utterance: "I am from Nalla Malla Reddy Engineering College.",
      check: (res) => {
        const text = res.question.toLowerCase();
        // MUST NOT say 'can you unpack that more' and must recognize non-answer
        const noFakeUnpack = !text.includes("unpack that more");
        const mentionsRedirect = text.includes("split-brain") || text.includes("cluster") || text.includes("technical") || text.includes("college") || text.includes("question");
        return noFakeUnpack && mentionsRedirect;
      },
    },
    {
      name: "Real Technical Answer",
      utterance: "I use the Raft consensus algorithm where a leader requires a strict majority quorum of (N/2)+1 nodes before acknowledging commits.",
      check: (res) => {
        const text = res.question.toLowerCase();
        const hasFollowUp = text.length > 20;
        const evaluated = res.turnEvaluation?.correctness === "clearly_correct" || res.turnEvaluation?.claimsDetected?.length > 0;
        return hasFollowUp && evaluated;
      },
    },
    {
      name: "Unexpected Technical Reasoning",
      utterance: "I don't think we need Kafka because our peak throughput is only 50 requests per second and PostgreSQL queues are sufficient.",
      check: (res) => {
        const text = res.question.toLowerCase();
        return (text.includes("trade-off") || text.includes("throughput") || text.includes("postgres") || text.includes("scale") || text.includes("kafka") || text.includes("simpler"));
      },
    },
    {
      name: "Candidate Correction",
      utterance: "Actually, I said MongoDB, not PostgreSQL.",
      check: (res) => {
        const text = res.question.toLowerCase();
        return (text.includes("mongo") || text.includes("clarif") || text.includes("noted") || text.includes("understood"));
      },
    },
    {
      name: "Candidate Disagreement",
      utterance: "I disagree with that assumption. Network partitions cannot be prevented purely by hardware redundancies in multi-region deployments.",
      check: (res) => {
        const text = res.question.toLowerCase();
        return (text.includes("fair") || text.includes("agree") || text.includes("point") || text.includes("partition") || text.includes("hardware") || text.includes("network"));
      },
    },
    {
      name: "Unknown Out-of-Distribution Question",
      utterance: "What makes your evaluation methodology different from conventional interview bots?",
      check: (res) => {
        const text = res.question.toLowerCase();
        return text.length > 30 && (text.includes("evaluat") || text.includes("adaptive") || text.includes("conversation") || text.includes("depth") || text.includes("reasoning"));
      },
    },
  ];

  let passedScenarios = 0;
  for (const s of scenarios) {
    try {
      const turnRes = await LLMService.generateTurn({
        ...baseContext,
        candidateUtterance: s.utterance,
      });

      const passed = s.check(turnRes);
      console.log(`\n• Scenario: ${s.name}`);
      console.log(`  Utterance: "${s.utterance}"`);
      console.log(`  AI Response: "${turnRes.question.slice(0, 120)}..."`);
      console.log(`  Status: ${passed ? "✅ PASS" : "❌ FAIL"}`);
      if (passed) passedScenarios++;

      // Natural conversational pacing (1.2s delay between automated turns)
      await new Promise(r => setTimeout(r, 1200));
    } catch (err) {
      console.error(`❌ Scenario ${s.name} error:`, err.message);
    }
  }

  results.conversationalSuite = passedScenarios === scenarios.length;

  // ------------------------------------------------------------------------
  // SUMMARY
  // ------------------------------------------------------------------------
  console.log("\n=========================================================================");
  console.log("📊 INDEPENDENT AUDIT VERIFICATION SUMMARY");
  console.log("=========================================================================");
  for (const [k, v] of Object.entries(results)) {
    console.log(`• ${k.padEnd(30)}: ${v ? "✅ PASS" : "❌ FAIL"}`);
  }
}

runIndependentAudit().catch(console.error);
