/**
 * AIProviderRegistry — Central Source of Truth for Veyrai's AI Provider Ecosystem
 *
 * Powers landing-page ecosystem visualizations, interactive toolbars, live interview
 * infrastructure badges, and workflow-specific technology disclosures across Veyrai.
 *
 * Truthfulness Policy:
 * - Only verified active integrations are classified with isIntegrated: true.
 * - Experimental / planned assets supplied by design remain explicitly labeled as
 *   PLANNED in Category D and are NEVER misrepresented as active live interview models.
 * - Logos represent technology integrations only — never corporate endorsements,
 *   sponsorships, or investor relationships.
 * - Contains zero API keys or private configuration secrets.
 */

export type AIProviderCategory =
  | "DIRECT_AI_PROVIDER"
  | "CARTESIA_MANAGED_AGENT"
  | "VOICE_SPEECH_INFRASTRUCTURE"
  | "EXPERIMENTAL_PLANNED";

export type AIWorkflowContext =
  | "hero"
  | "dashboard"
  | "interview_config"
  | "live_interview"
  | "pre_interview"
  | "coding"
  | "system_design"
  | "resume"
  | "github"
  | "scorecard"
  | "footer"
  | "auth"
  | "settings";

export interface AIProviderSpec {
  providerId: string;
  displayName: string;
  shortName: string;
  logoAsset: string;
  logoWidth: number;
  logoHeight: number;
  assetFormat: "PNG" | "JPG" | "SVG";
  brandColors: {
    primary: string;
    accent: string;
    glow: string;
    surfaceBg: string;
  };
  /** Transparent/dark-stroke marks benefit from a crisp frosted-white inner disc */
  logoSurface: "light_frosted" | "dark_obsidian" | "translucent";
  providerCategory: AIProviderCategory;
  categoryGroupLabel: string;
  roleTag: string;
  shortDescription: string;
  integrationNote: string;
  integratedCapabilities: string[];
  enabledModels: string[];
  associatedFeatures: string[];
  associatedContexts: AIWorkflowContext[];
  isIntegrated: boolean;
  publicDisplayStatus: "ACTIVE" | "PLANNED";
  documentationUrl: string;
}

export const AI_PROVIDER_ECOSYSTEM: AIProviderSpec[] = [
  {
    providerId: "cartesia",
    displayName: "Cartesia",
    shortName: "Cartesia",
    logoAsset: "/ecosystem/cartesia.png",
    logoWidth: 200,
    logoHeight: 200,
    assetFormat: "PNG",
    brandColors: {
      primary: "#22C55E",
      accent: "#34D399",
      glow: "rgba(34, 197, 94, 0.35)",
      surfaceBg: "rgba(6, 78, 59, 0.28)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "VOICE_SPEECH_INFRASTRUCTURE",
    categoryGroupLabel: "C. Voice & Speech Infrastructure",
    roleTag: "Voice AI & Managed Agents",
    shortDescription:
      "Low-latency Sonic-3.6 speech synthesis, Ink-2 streaming turn-aware STT, and full-duplex Managed Agent runtime.",
    integrationNote:
      "Selected for the Cartesia Startup Program. Hosts Veyrai's real-time voice pipeline for Elena Rostova and Marcus Vance.",
    integratedCapabilities: [
      "Neural Text-to-Speech (Sonic-3.6)",
      "Streaming Turn-Aware STT & VAD (Ink-2)",
      "Managed Agents Real-Time WebSocket Hosting",
    ],
    enabledModels: ["sonic-3.6", "ink-2"],
    associatedFeatures: [
      "Real-Time Voice Interviews",
      "Interviewer Persona Voice Synthesis",
      "Turn-Aware Candidate Transcription",
    ],
    associatedContexts: [
      "hero",
      "dashboard",
      "interview_config",
      "live_interview",
      "pre_interview",
      "coding",
      "system_design",
      "footer",
      "auth",
      "settings",
    ],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://docs.cartesia.ai",
  },
  {
    providerId: "openai",
    displayName: "OpenAI",
    shortName: "OpenAI GPT",
    logoAsset: "/ecosystem/openai.png",
    logoWidth: 800,
    logoHeight: 800,
    assetFormat: "PNG",
    brandColors: {
      primary: "#E2E8F0",
      accent: "#38BDF8",
      glow: "rgba(56, 189, 248, 0.30)",
      surfaceBg: "rgba(255, 255, 255, 0.94)",
    },
    logoSurface: "light_frosted",
    providerCategory: "CARTESIA_MANAGED_AGENT",
    categoryGroupLabel: "B. Models via Cartesia Managed Agents",
    roleTag: "Hosted Voice Dialogue LLM",
    shortDescription:
      "GPT-family dialogue models available dynamically through Cartesia Managed Agents WebSocket for live voice interviews.",
    integrationNote:
      "Routed dynamically via Cartesia GET /v1/agents/models and user BYOK configurations where enabled.",
    integratedCapabilities: [
      "Dynamic Live Voice Dialogue Reasoning",
      "Adaptive Follow-Up Questioning",
      "Tool-Calling Bridge to InterviewBrain",
    ],
    enabledModels: ["gpt-5.4-mini", "gpt-5.4", "gpt-5.5", "gpt-5.6-luna", "gpt-4.1", "gpt-4.1-mini"],
    associatedFeatures: [
      "Live Adaptive Voice Interviews",
      "System Design Dialogue Critique",
    ],
    associatedContexts: [
      "hero",
      "dashboard",
      "interview_config",
      "live_interview",
      "system_design",
      "footer",
      "auth",
      "settings",
    ],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://platform.openai.com/docs",
  },
  {
    providerId: "claude",
    displayName: "Anthropic Claude",
    shortName: "Claude",
    logoAsset: "/ecosystem/claude.png",
    logoWidth: 512,
    logoHeight: 512,
    assetFormat: "PNG",
    brandColors: {
      primary: "#D97757",
      accent: "#F59E0B",
      glow: "rgba(217, 119, 87, 0.36)",
      surfaceBg: "rgba(255, 247, 237, 0.92)",
    },
    logoSurface: "light_frosted",
    providerCategory: "CARTESIA_MANAGED_AGENT",
    categoryGroupLabel: "B. Models via Cartesia Managed Agents",
    roleTag: "Nuanced Evaluation & Dialogue",
    shortDescription:
      "Claude Haiku and Sonnet dialogue models served through Cartesia Managed Agents for structured reasoning depth.",
    integrationNote:
      "Available via Cartesia Managed Agents WebSocket catalog (/v1/agents/models) for technical voice interviews.",
    integratedCapabilities: [
      "Deep Technical Voice Reasoning",
      "Nuanced Architectural Trade-Off Probing",
      "Context-Preserving Follow-Up Synthesis",
    ],
    enabledModels: ["claude-sonnet-5", "claude-sonnet-4.6", "claude-haiku-5.5", "claude-haiku-4.5"],
    associatedFeatures: [
      "Live Technical Interviews",
      "System Design Reasoning",
    ],
    associatedContexts: [
      "hero",
      "dashboard",
      "interview_config",
      "live_interview",
      "system_design",
      "footer",
      "auth",
      "settings",
    ],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://docs.anthropic.com",
  },
  {
    providerId: "gemini",
    displayName: "Google Gemini",
    shortName: "Gemini",
    logoAsset: "/ecosystem/gemini.png",
    logoWidth: 960,
    logoHeight: 960,
    assetFormat: "PNG",
    brandColors: {
      primary: "#60A5FA",
      accent: "#A855F7",
      glow: "rgba(96, 165, 250, 0.36)",
      surfaceBg: "rgba(15, 23, 42, 0.85)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "DIRECT_AI_PROVIDER",
    categoryGroupLabel: "A. Direct AI Providers Integrated into Veyrai",
    roleTag: "Structured Reasoning & Analysis",
    shortDescription:
      "Directly integrated Gemini reasoning engine driving structured drill evaluation, GitHub defense questions, and text interview turns.",
    integrationNote:
      "Integrated directly through GeminiProvider and AIOrchestrator for JSON-validated workflows.",
    integratedCapabilities: [
      "Interview Gym Rubric Scoring",
      "GitHub Project Defense Synthesis",
      "Structured JSON Turn Understanding",
    ],
    enabledModels: ["gemini-3.5-flash"],
    associatedFeatures: [
      "Interview Gym & Hints",
      "GitHub Project Analysis",
      "Text Interview Reasoning",
      "Evidence-Grounded Report Synthesis",
    ],
    associatedContexts: [
      "hero",
      "dashboard",
      "interview_config",
      "coding",
      "system_design",
      "resume",
      "github",
      "scorecard",
      "footer",
      "auth",
      "settings",
    ],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://ai.google.dev",
  },
  {
    providerId: "qwen",
    displayName: "Qwen (Alibaba Cloud)",
    shortName: "Qwen",
    logoAsset: "/ecosystem/qwen.png",
    logoWidth: 1024,
    logoHeight: 1024,
    assetFormat: "PNG",
    brandColors: {
      primary: "#6366F1",
      accent: "#8B5CF6",
      glow: "rgba(139, 92, 246, 0.36)",
      surfaceBg: "rgba(255, 255, 255, 0.94)",
    },
    logoSurface: "light_frosted",
    providerCategory: "DIRECT_AI_PROVIDER",
    categoryGroupLabel: "A. Direct AI Providers Integrated into Veyrai",
    roleTag: "High-Throughput Code & Eval",
    shortDescription:
      "Qwen 3.8 reasoning models executed at ultra-low latency for algorithmic analysis and resilient fallback routing.",
    integrationNote:
      "Directly wired in AIProviderRouter using qwen/qwen3.8-27b on Groq LPU infrastructure.",
    integratedCapabilities: [
      "Fast Technical Turn Reasoning",
      "Code Complexity & Algorithm Review",
      "High-Speed Fallback Inference",
    ],
    enabledModels: ["qwen/qwen3.8-27b"],
    associatedFeatures: [
      "Live Coding Evaluation",
      "Adaptive Interview Fallback",
      "Gym Technical Drills",
    ],
    associatedContexts: [
      "hero",
      "dashboard",
      "interview_config",
      "coding",
      "github",
      "scorecard",
      "footer",
      "auth",
      "settings",
    ],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://qwenlm.github.io",
  },
  {
    providerId: "mistral",
    displayName: "Mistral AI",
    shortName: "Mistral",
    logoAsset: "/ecosystem/mistral.png",
    logoWidth: 1024,
    logoHeight: 722,
    assetFormat: "PNG",
    brandColors: {
      primary: "#F59E0B",
      accent: "#EF4444",
      glow: "rgba(245, 158, 11, 0.36)",
      surfaceBg: "rgba(255, 251, 235, 0.95)",
    },
    logoSurface: "light_frosted",
    providerCategory: "DIRECT_AI_PROVIDER",
    categoryGroupLabel: "A. Direct AI Providers Integrated into Veyrai",
    roleTag: "Low-Latency JSON Fallback",
    shortDescription:
      "Directly integrated Mistral conversational reasoning engine ensuring uninterrupted interview continuity.",
    integrationNote:
      "Directly configured via MISTRAL_API_KEY in AIProviderRouter with ministral-8b-latest.",
    integratedCapabilities: [
      "Low-Latency Text & Turn Completion",
      "JSON-Structured Assessment Routing",
      "Automated Circuit-Breaker Failover",
    ],
    enabledModels: ["ministral-8b-latest"],
    associatedFeatures: [
      "Conversational Fallback Continuity",
      "Structured Interview Turns",
      "Resume Claim Verification Support",
    ],
    associatedContexts: [
      "hero",
      "dashboard",
      "interview_config",
      "coding",
      "resume",
      "footer",
      "auth",
      "settings",
    ],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://docs.mistral.ai",
  },
  {
    providerId: "sarvam",
    displayName: "Sarvam AI",
    shortName: "Sarvam AI",
    logoAsset: "/ecosystem/sarvam-ai.png",
    logoWidth: 202,
    logoHeight: 32,
    assetFormat: "PNG",
    brandColors: {
      primary: "#818CF8",
      accent: "#6366F1",
      glow: "rgba(129, 140, 248, 0.30)",
      surfaceBg: "rgba(15, 23, 42, 0.92)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "VOICE_SPEECH_INFRASTRUCTURE",
    categoryGroupLabel: "C. Voice & Speech Infrastructure",
    roleTag: "Multilingual & Language AI",
    shortDescription:
      "AI and multilingual language technologies integrated into Veyrai's technology ecosystem.",
    integrationNote:
      "Featured language technology integration supporting regional developer workflows.",
    integratedCapabilities: [
      "Multilingual Language Technologies",
      "Speech & Regional Communication Ecosystem",
    ],
    enabledModels: ["sarvam-language-tech"],
    associatedFeatures: [
      "Platform Language Technology Stack",
    ],
    associatedContexts: ["hero", "dashboard", "footer"],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://docs.sarvam.ai",
  },
  {
    providerId: "deepseek",
    displayName: "DeepSeek",
    shortName: "DeepSeek",
    logoAsset: "/ecosystem/deepseek.png",
    logoWidth: 1024,
    logoHeight: 1020,
    assetFormat: "PNG",
    brandColors: {
      primary: "#3B82F6",
      accent: "#60A5FA",
      glow: "rgba(59, 130, 246, 0.30)",
      surfaceBg: "rgba(255, 255, 255, 0.95)",
    },
    logoSurface: "light_frosted",
    providerCategory: "EXPERIMENTAL_PLANNED",
    categoryGroupLabel: "D. Experimental or Planned Integrations",
    roleTag: "Planned / Experimental",
    shortDescription:
      "Evaluated for open-weight algorithmic reasoning benchmarks; available via user BYOK or future roadmap — not active in default live interviews.",
    integrationNote:
      "Experimental/planned model integration. Not currently enabled in core default production interview traffic.",
    integratedCapabilities: ["Experimental Code Reasoning Exploration"],
    enabledModels: [],
    associatedFeatures: ["Future Roadmap / User BYOK Testing"],
    associatedContexts: ["settings"],
    isIntegrated: false,
    publicDisplayStatus: "PLANNED",
    documentationUrl: "https://platform.deepseek.com",
  },
  {
    providerId: "moonshot",
    displayName: "Moonshot AI (Kimi)",
    shortName: "Moonshot Kimi",
    logoAsset: "/ecosystem/moonshot.jpg",
    logoWidth: 640,
    logoHeight: 640,
    assetFormat: "JPG",
    brandColors: {
      primary: "#E2E8F0",
      accent: "#94A3B8",
      glow: "rgba(148, 163, 184, 0.28)",
      surfaceBg: "rgba(10, 12, 18, 0.96)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "EXPERIMENTAL_PLANNED",
    categoryGroupLabel: "D. Experimental or Planned Integrations",
    roleTag: "Planned / Experimental",
    shortDescription:
      "Long-context conversational model architecture evaluated for experimental repository context workflows — not yet enabled in production.",
    integrationNote:
      "Planned integration candidate only. Not active in default live interview rooms.",
    integratedCapabilities: ["Planned Long-Context Exploration"],
    enabledModels: [],
    associatedFeatures: ["Future Roadmap / R&D Evaluation"],
    associatedContexts: ["settings"],
    isIntegrated: false,
    publicDisplayStatus: "PLANNED",
    documentationUrl: "https://platform.moonshot.ai",
  },
];

export class AIProviderRegistry {
  public static getAllProviders(): AIProviderSpec[] {
    return AI_PROVIDER_ECOSYSTEM;
  }

  public static getActiveProviders(): AIProviderSpec[] {
    return AI_PROVIDER_ECOSYSTEM.filter(
      (p) => p.isIntegrated && p.publicDisplayStatus === "ACTIVE"
    );
  }

  public static getOrbitShowcaseProviders(): AIProviderSpec[] {
    // Showcase circular iconic marks cleanly in overlapping orbit (excluding wide banner wordmark)
    return AI_PROVIDER_ECOSYSTEM.filter(
      (p) =>
        p.isIntegrated &&
        p.publicDisplayStatus === "ACTIVE" &&
        p.providerId !== "sarvam"
    );
  }

  public static getProvidersByCategory() {
    return {
      directProviders: AI_PROVIDER_ECOSYSTEM.filter(
        (p) => p.providerCategory === "DIRECT_AI_PROVIDER"
      ),
      cartesiaManagedAgents: AI_PROVIDER_ECOSYSTEM.filter(
        (p) => p.providerCategory === "CARTESIA_MANAGED_AGENT"
      ),
      voiceSpeechInfrastructure: AI_PROVIDER_ECOSYSTEM.filter(
        (p) => p.providerCategory === "VOICE_SPEECH_INFRASTRUCTURE"
      ),
      experimentalPlanned: AI_PROVIDER_ECOSYSTEM.filter(
        (p) => p.providerCategory === "EXPERIMENTAL_PLANNED"
      ),
    };
  }

  public static getProvidersForContext(
    context: AIWorkflowContext,
    options?: { includePlanned?: boolean }
  ): AIProviderSpec[] {
    return AI_PROVIDER_ECOSYSTEM.filter((p) => {
      if (!options?.includePlanned && !p.isIntegrated) return false;
      return p.associatedContexts.includes(context);
    });
  }

  public static getProviderById(id: string): AIProviderSpec | undefined {
    return AI_PROVIDER_ECOSYSTEM.find((p) => p.providerId === id);
  }
}
