/**
 * ModelRegistry — Central AI Capability & Provider Routing Matrix
 *
 * Truthfully classifies every Veyrai workflow under Veyrai's Cartesia-First AI Policy:
 *   A: Cartesia Speech (Sonic-3.6 TTS & Ink-2 STT)
 *   B: Cartesia Managed Agent Reasoning (Live voice dialogue LLMs via WebSocket across 14 verified models)
 *   C: Deterministic Computation & Evidence Gateways (ATS scoring, transcript rubric, AST/code execution)
 *   D: External Text LLMs (Blocked by default unless explicitly approved via Founder AI Control Centre)
 */

import {
  CartesiaModelDiscoveryService,
  type CartesiaManagedModel,
  type ManagedInterviewProfile,
} from "../services/cartesiaModelDiscoveryService.ts";
import {
  CARTESIA_VERIFIED_MODELS,
  DEFAULT_TASK_ROUTING,
  type VerifiedCartesiaModel,
} from "./cartesiaAIGateway.ts";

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
    cartesiaNote: "Cartesia Sonic-3.6 streaming TTS with Morgan (Elena) & Clarkson (Marcus) voices.",
    primaryProvider: "Cartesia",
    primaryModelOrEngine: "sonic-3.6",
    routesAndFiles: [
      "src/cloudflare/edgeVoice.ts",
      "src/app/api/cartesia/tts/route.ts",
      "src/hooks/useCartesiaTTS.ts",
    ],
    estimatedCostNote: "Billed to Wallet A (Speech Model Credits).",
  },
  {
    featureId: "voice_stt",
    featureName: "Candidate Real-Time Streaming Transcription",
    capabilityClass: "CARTESIA_SPEECH",
    cartesiaSupported: true,
    cartesiaNote: "Cartesia Ink-2 WebSocket STT (16kHz PCM, strict mic-mute isolation).",
    primaryProvider: "Cartesia",
    primaryModelOrEngine: "ink-2",
    routesAndFiles: [
      "src/cloudflare/edgeVoice.ts",
      "src/app/api/cartesia/stt-token/route.ts",
      "src/hooks/useCartesiaSTT.ts",
    ],
    estimatedCostNote: "Billed to Wallet A (Speech Model Credits).",
  },
  {
    featureId: "managed_agent_interview",
    featureName: "Cartesia Managed Agent Voice Interviewer",
    capabilityClass: "CARTESIA_MANAGED_AGENT_REASONING",
    cartesiaSupported: true,
    cartesiaNote:
      "Stateful Cartesia Managed Agent WebSocket orchestrating 14 verified OpenAI, Anthropic, and Google models with config_overrides (API 2026-08-14).",
    primaryProvider: "Cartesia Managed Agents",
    primaryModelOrEngine: DEFAULT_TASK_ROUTING.LIVE_VOICE_TURN,
    fallbackProvider: "Deterministic Turn Progression (veyrai-deterministic-turn)",
    routesAndFiles: [
      "src/lib/ai/cartesiaAIGateway.ts",
      "src/lib/providers/cartesiaManagedAgentProvider.ts",
      "src/cloudflare/edgeVoice.ts",
      "src/hooks/useCartesiaManagedAgent.ts",
    ],
    estimatedCostNote: "Billed to Wallet B (Prepaid Voice Agent Dollars).",
  },
  {
    featureId: "resume_voice_advisor",
    featureName: "Talk to Your Resume (Interactive Voice Career Advisor)",
    capabilityClass: "CARTESIA_MANAGED_AGENT_REASONING",
    cartesiaSupported: true,
    cartesiaNote:
      "Dedicated Cartesia Managed Agent grounded in the candidate's ATS score breakdown, verified claims, and missing target-role skills.",
    primaryProvider: "Cartesia Managed Agents",
    primaryModelOrEngine: DEFAULT_TASK_ROUTING.RESUME_ADVISOR_VOICE,
    routesAndFiles: [
      "src/app/api/resume-intelligence/[id]/advisor/route.ts",
      "src/cloudflare/edgeResumeIntelligence.ts",
    ],
    estimatedCostNote: "Billed to Wallet B with explicit candidate consent and recording redaction.",
  },
  {
    featureId: "resume_intelligence_ats",
    featureName: "Veyrai Resume Intelligence (Parser, Injection Firewall, 6-Dim ATS & Builder)",
    capabilityClass: "DETERMINISTIC_COMPUTATION",
    cartesiaSupported: false,
    cartesiaNote:
      "Cartesia does not expose standalone HTTP text-completion endpoints. Veyrai executes deterministic PDF/DOCX extraction, prompt-injection sanitization, and 6-dimension weighted ATS scoring.",
    primaryProvider: "Deterministic Engine (VeyraiResumeEngine)",
    primaryModelOrEngine: "deterministic-ats-rubric-v2",
    routesAndFiles: [
      "src/lib/resume/documentParser.ts",
      "src/lib/resume/intelligenceEngine.ts",
      "src/lib/resume/resumeExporter.ts",
    ],
    estimatedCostNote: "$0 marginal AI cost (~0ms external LLM latency).",
  },
  {
    featureId: "evaluation_scoring",
    featureName: "Post-Interview Evidence Gate & Structured Scorecard",
    capabilityClass: "DETERMINISTIC_COMPUTATION",
    secondaryClass: "CARTESIA_TEXT_COMPLETION_UNSUPPORTED",
    cartesiaSupported: false,
    cartesiaNote:
      "Evaluated deterministically via EvidenceSufficiencyGate & Rubric v4 unless Founder enables external inference override; truthfully labeled DETERMINISTIC_RUBRIC.",
    primaryProvider: "Deterministic Evidence & Rubric Engine",
    primaryModelOrEngine: "deterministic-rubric-v4",
    routesAndFiles: [
      "src/lib/services/evaluationService.ts",
      "src/lib/services/evidenceSufficiencyGate.ts",
      "src/cloudflare/edgeInterviews.ts",
    ],
    estimatedCostNote: "$0 marginal AI cost under Cartesia-First strict policy.",
  },
  {
    featureId: "code_execution",
    featureName: "Live Coding Compiler & Sandbox Verification",
    capabilityClass: "DETERMINISTIC_COMPUTATION",
    cartesiaSupported: false,
    cartesiaNote: "Executes candidate source code in real isolated compilation sandboxes.",
    primaryProvider: "Wandbox / Piston Sandbox",
    primaryModelOrEngine: "sandbox-compiler-v2",
    routesAndFiles: ["src/app/api/compile/route.ts", "src/cloudflare/edgeInterviews.ts"],
    estimatedCostNote: "$0 direct infrastructure fee.",
  },
  {
    featureId: "external_llm_override",
    featureName: "External Standalone Text LLM Fallback (Groq / Direct Gemini / OpenRouter / Mistral)",
    capabilityClass: "EXTERNAL_REASONING_LLM",
    cartesiaSupported: false,
    cartesiaNote:
      "BLOCKED by default (`allowExternalInference = false`). Controllable solely via Founder AI Control Centre with full audit logging.",
    primaryProvider: "CartesiaPolicyGuard (Blocked by Default)",
    primaryModelOrEngine: "policy-blocked",
    routesAndFiles: ["src/lib/ai/cartesiaAIGateway.ts", "src/lib/services/aiProviderRouter.ts"],
    estimatedCostNote: "Blocked to prevent silent external API charges or untracked drift.",
  },
];

export class ModelRegistry {
  public static getFeatureRoutingMatrix(): FeatureRoutingSpec[] {
    return VEYRAI_FEATURE_ROUTING_MATRIX;
  }

  public static getVerifiedCartesiaCatalog(): readonly VerifiedCartesiaModel[] {
    return CARTESIA_VERIFIED_MODELS;
  }

  public static async getLiveCartesiaModels(forceRefresh = false): Promise<CartesiaManagedModel[]> {
    const catalogue = await CartesiaModelDiscoveryService.discoverModels({ forceRefresh });
    return catalogue.models;
  }

  public static async resolveManagedVoiceModel(profile: ManagedInterviewProfile) {
    return CartesiaModelDiscoveryService.selectBestModelForProfile(profile);
  }
}
