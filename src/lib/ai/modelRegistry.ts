/**
 * ModelRegistry — Central AI Capability & Provider Routing Matrix
 *
 * Truthfully classifies every Veyrai AI workflow across:
 *   A: Cartesia Speech (Sonic-3.6 TTS & Ink-2 STT)
 *   B: Cartesia Managed Agent Reasoning (Real-time voice dialogue LLMs via WebSocket)
 *   C: Cartesia Direct Text-Only Completion (EXPLICITLY UNSUPPORTED by Cartesia API)
 *   D: Verified Non-Cartesia Reasoning Inference (Gemini, Groq, Cloudflare Workers AI, OpenRouter, Mistral)
 *   E: Deterministic / Non-LLM Execution (PDF stream extraction, AST/GitHub API, Piston/Wandbox, Evidence math, SQL)
 */

import {
  CartesiaModelDiscoveryService,
  type CartesiaManagedModel,
  type ManagedInterviewProfile,
} from "../services/cartesiaModelDiscoveryService.ts";

export type FeatureCapabilityClass =
  | "CARTESIA_SPEECH"
  | "CARTESIA_MANAGED_AGENT_REASONING"
  | "CARTESIA_TEXT_COMPLETION_UNSUPPORTED"
  | "EXTERNAL_REASONING_LLM"
  | "DETERMINISTIC_COMPUTATION";

export interface FeatureRoutingSpec {
  featureId: string;
  featureName: string;
  capabilityClass: FeatureCapabilityClass;
  secondaryClass?: FeatureCapabilityClass;
  cartesiaSupported: boolean;
  cartesiaNote: string;
  primaryProvider: string;
  primaryModelOrEngine: string;
  fallbackProvider?: string;
  routesAndFiles: string[];
  estimatedCostNote: string;
}

export const VEYRAI_FEATURE_ROUTING_MATRIX: FeatureRoutingSpec[] = [
  {
    featureId: "voice_tts",
    featureName: "Interviewer Neural Speech Synthesis (Elena & Marcus)",
    capabilityClass: "CARTESIA_SPEECH",
    cartesiaSupported: true,
    cartesiaNote: "Native Cartesia Sonic-3.6 streaming PCM TTS via POST /tts/sse (draws from 8M monthly Scale model credits).",
    primaryProvider: "Cartesia",
    primaryModelOrEngine: "sonic-3.6",
    routesAndFiles: ["src/app/api/cartesia/tts/route.ts", "src/lib/providers/cartesiaSpeechService.ts", "src/hooks/useCartesiaTTS.ts"],
    estimatedCostNote: "~1 credit/char (~18,000 credits per 30-min session; covered by Scale credit pool).",
  },
  {
    featureId: "voice_stt",
    featureName: "Candidate Real-Time Speech Recognition & VAD",
    capabilityClass: "CARTESIA_SPEECH",
    cartesiaSupported: true,
    cartesiaNote: "Native Cartesia Ink-2 turn-aware WebSocket STT via wss://api.cartesia.ai/stt/turns/websocket.",
    primaryProvider: "Cartesia",
    primaryModelOrEngine: "ink-2",
    fallbackProvider: "Browser WebSpeech (explicitly flagged firewall fallback)",
    routesAndFiles: ["src/app/api/cartesia/stt-token/route.ts", "src/hooks/useCartesiaSTT.ts", "server.mjs"],
    estimatedCostNote: "Billed against Scale model credits pool.",
  },
  {
    featureId: "live_voice_interviews",
    featureName: "Real-Time Voice & Face-to-Face AI Interviews",
    capabilityClass: "CARTESIA_MANAGED_AGENT_REASONING",
    secondaryClass: "CARTESIA_SPEECH",
    cartesiaSupported: true,
    cartesiaNote: "Native Cartesia Managed Agents WebSocket (Browser WebSocket + InterviewBrain client tools + dynamic LLM from /v1/agents/models).",
    primaryProvider: "Cartesia Managed Agents",
    primaryModelOrEngine: "gpt-5.4-mini / gpt-4.1 (dynamic)",
    fallbackProvider: "AIOrchestrator (Standalone AIProviderRouter + Sonic-3.6 + Ink-2)",
    routesAndFiles: [
      "src/app/api/cartesia/agent-session/route.ts",
      "src/app/api/interviews/[id]/agent-tool/route.ts",
      "src/lib/providers/cartesiaManagedAgentProvider.ts",
      "src/hooks/useCartesiaManagedAgent.ts",
    ],
    estimatedCostNote: "$0.03/min agent platform + ~$0.06-$0.20 LLM tokens (~$0.96-$1.15 per 30-min call; draws from Voice Agent Dollars).",
  },
  {
    featureId: "text_interview_turns",
    featureName: "Text-Only Interview Turns & Conversation Understanding",
    capabilityClass: "EXTERNAL_REASONING_LLM",
    secondaryClass: "CARTESIA_TEXT_COMPLETION_UNSUPPORTED",
    cartesiaSupported: false,
    cartesiaNote: "Cartesia does NOT expose a generic REST /chat/completions API for text-only LLM inference.",
    primaryProvider: "AIOrchestrator (Cloudflare / Gemini / Groq)",
    primaryModelOrEngine: "@cf/meta/llama-3.1-8b-instruct / gemini-3.5-flash",
    fallbackProvider: "OpenRouter Free / Mistral",
    routesAndFiles: [
      "src/app/api/interviews/[id]/turn/route.ts",
      "src/lib/services/conversationUnderstandingService.ts",
      "src/lib/services/conversationalResponseGenerator.ts",
    ],
    estimatedCostNote: "$0 (Free-tier / edge quota).",
  },
  {
    featureId: "resume_analysis",
    featureName: "Resume Upload, PDF Extraction & Claims Parsing",
    capabilityClass: "DETERMINISTIC_COMPUTATION",
    secondaryClass: "CARTESIA_TEXT_COMPLETION_UNSUPPORTED",
    cartesiaSupported: false,
    cartesiaNote: "Binary PDF parsing is 100% deterministic zlib stream extraction; zero PDF binary is sent to LLMs.",
    primaryProvider: "Deterministic (ResumeService)",
    primaryModelOrEngine: "zlib PDF parser + UTF-8 sanitizer",
    routesAndFiles: ["src/lib/services/resumeService.ts", "src/app/api/resumes/route.ts"],
    estimatedCostNote: "$0.",
  },
  {
    featureId: "github_analysis",
    featureName: "GitHub Repository Inspection & Project Defense Questions",
    capabilityClass: "DETERMINISTIC_COMPUTATION",
    secondaryClass: "EXTERNAL_REASONING_LLM",
    cartesiaSupported: false,
    cartesiaNote: "GitHub REST tree/manifest extraction is deterministic; grounded question synthesis uses AIOrchestrator (text-only unsupported by Cartesia).",
    primaryProvider: "GitHub REST API v3 + AIOrchestrator",
    primaryModelOrEngine: "gemini-3.5-flash / qwen3.8-27b",
    routesAndFiles: ["src/lib/services/githubService.ts", "src/app/api/github/analyze/route.ts"],
    estimatedCostNote: "$0.",
  },
  {
    featureId: "live_coding_sandbox",
    featureName: "Live Coding Compilation & Execution Sandbox",
    capabilityClass: "DETERMINISTIC_COMPUTATION",
    cartesiaSupported: false,
    cartesiaNote: "Execution is strictly deterministic inside sandboxed compiler containers; voice coaching uses Cartesia.",
    primaryProvider: "Wandbox / Piston Sandbox",
    primaryModelOrEngine: "8-Language Remote Execution",
    routesAndFiles: ["src/lib/services/codeExecutionService.ts", "src/app/api/code/run/route.ts"],
    estimatedCostNote: "$0.",
  },
  {
    featureId: "system_design_whiteboard",
    featureName: "System Design Whiteboard & Architecture Critique",
    capabilityClass: "CARTESIA_MANAGED_AGENT_REASONING",
    secondaryClass: "DETERMINISTIC_COMPUTATION",
    cartesiaSupported: true,
    cartesiaNote: "Canvas graph state is deterministic ReactFlow/Canvas; live voice critique runs via Cartesia Managed Agents or AIOrchestrator + Sonic TTS.",
    primaryProvider: "Cartesia + AIOrchestrator",
    primaryModelOrEngine: "gpt-4.1 / gemini-3.5-flash",
    routesAndFiles: ["src/components/interview/LiveRoom.tsx", "src/lib/services/interviewBrain.ts"],
    estimatedCostNote: "Included in voice session cost.",
  },
  {
    featureId: "interview_scorecards",
    featureName: "AI-Powered Evidence Scorecards & Dynamic Rubrics (v4.0)",
    capabilityClass: "EXTERNAL_REASONING_LLM",
    secondaryClass: "CARTESIA_TEXT_COMPLETION_UNSUPPORTED",
    cartesiaSupported: false,
    cartesiaNote: "Primary scoring runs through AIProviderRouter reasoning models + server-side verbatim quote verification + weighted 0-5 rubrics, with labeled deterministic fallback.",
    primaryProvider: "AIEvaluationOrchestrator (AIProviderRouter)",
    primaryModelOrEngine: "gemini-3.5-flash / qwen3.8 + RubricBuilder v4.0",
    routesAndFiles: ["src/lib/ai/aiEvaluationOrchestrator.ts", "src/lib/services/evaluationService.ts", "src/app/api/interviews/[id]/complete/route.ts"],
    estimatedCostNote: "Tracked per evaluation in AIEvaluationAuditLog.",
  },
  {
    featureId: "career_gym_and_drills",
    featureName: "Interview Gym Answer Evaluation, Hints & Career Coaching",
    capabilityClass: "EXTERNAL_REASONING_LLM",
    secondaryClass: "CARTESIA_TEXT_COMPLETION_UNSUPPORTED",
    cartesiaSupported: false,
    cartesiaNote: "Text-based drill scoring & answer repair require structured JSON text completion (outside Cartesia's voice-agent scope).",
    primaryProvider: "AIOrchestrator",
    primaryModelOrEngine: "gemini-3.5-flash / deep-eval",
    routesAndFiles: ["src/app/api/gym/submit/route.ts", "src/app/api/gym/hint/route.ts", "src/lib/services/trainingEngine.ts"],
    estimatedCostNote: "$0.",
  },
  {
    featureId: "job_matching_and_employer",
    featureName: "Job Recommendations, Referral Passes & Employer Summaries",
    capabilityClass: "DETERMINISTIC_COMPUTATION",
    secondaryClass: "EXTERNAL_REASONING_LLM",
    cartesiaSupported: false,
    cartesiaNote: "Job matching & referral workflows rely on PostgreSQL queries and category matching; optional executive summaries use AIOrchestrator.",
    primaryProvider: "PostgreSQL + JobCategoryMatcher + AIOrchestrator",
    primaryModelOrEngine: "Deterministic + gemini-3.5-flash summary",
    routesAndFiles: ["src/lib/services/jobCategoryMatcher.ts", "src/lib/services/gapAnalysisService.ts"],
    estimatedCostNote: "$0.",
  },
];

export class ModelRegistry {
  public static getFeatureRoutingMatrix(): FeatureRoutingSpec[] {
    return VEYRAI_FEATURE_ROUTING_MATRIX;
  }

  public static async getLiveCartesiaModels(forceRefresh = false): Promise<CartesiaManagedModel[]> {
    const res = await CartesiaModelDiscoveryService.discoverModels({ forceRefresh });
    return res.models;
  }

  public static async resolveManagedVoiceModel(profile: ManagedInterviewProfile) {
    return CartesiaModelDiscoveryService.selectBestModelForProfile(profile);
  }
}
