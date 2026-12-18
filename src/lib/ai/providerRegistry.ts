/**
 * AIProviderRegistry — Central Source of Truth for Veyrai's AI Provider Ecosystem
 *
 * Truthfulness Policy:
 * - Only verified active Cartesia integrations and Cartesia Managed Agent model families
 *   are classified with isIntegrated: true and publicDisplayStatus: "ACTIVE".
 * - Direct external LLM providers (Groq, direct Gemini bypass, Mistral, Qwen, Sarvam,
 *   DeepSeek, Moonshot) remain isolated in PLANNED / policy-disabled state under
 *   Veyrai's Cartesia-First AI Policy.
 * - Logos represent technology integrations only — never corporate endorsements,
 *   sponsorships, or investor relationships.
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
      primary: "#10B981",
      accent: "#34D399",
      glow: "rgba(16, 185, 129, 0.28)",
      surfaceBg: "rgba(16, 185, 129, 0.12)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "VOICE_SPEECH_INFRASTRUCTURE",
    categoryGroupLabel: "Core Voice & Managed Agent Infrastructure",
    roleTag: "Primary Voice & Agents",
    shortDescription:
      "Primary AI voice engine powering Sonic-3.6 TTS, Ink-2 streaming STT, and Managed Agent interviews.",
    integrationNote:
      "Production voice infrastructure for Elena Rostova (Morgan), Marcus Vance (Clarkson), and Talk to Your Resume.",
    integratedCapabilities: [
      "Sonic-3.6 Neural Voice Synthesis",
      "Ink-2 Streaming Speech-to-Text",
      "Cartesia Managed Agents WebSocket (API 2026-08-14)",
    ],
    enabledModels: ["sonic-3.6", "ink-2", "cartesia-managed-agents"],
    associatedFeatures: ["Live Voice Interviews", "Talk to Your Resume Advisor", "Adaptive Turn Taking"],
    associatedContexts: ["hero", "dashboard", "interview_config", "live_interview", "pre_interview", "resume", "settings", "auth"],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://docs.cartesia.ai",
  },
  {
    providerId: "openai",
    displayName: "OpenAI",
    shortName: "OpenAI GPT",
    logoAsset: "/ecosystem/openai.png",
    logoWidth: 200,
    logoHeight: 200,
    assetFormat: "PNG",
    brandColors: {
      primary: "#10A37F",
      accent: "#6EE7B7",
      glow: "rgba(16, 163, 127, 0.25)",
      surfaceBg: "rgba(16, 163, 127, 0.10)",
    },
    logoSurface: "light_frosted",
    providerCategory: "CARTESIA_MANAGED_AGENT",
    categoryGroupLabel: "Models Verified Through Cartesia Managed Agents",
    roleTag: "Managed via Cartesia",
    shortDescription:
      "OpenAI GPT-5.4 Mini, GPT-5.5, and GPT-4.1 tiers orchestrated exclusively inside Cartesia Managed Agents.",
    integrationNote:
      "6 verified OpenAI models in live Cartesia /v1/agents/models catalog for voice interviews and resume coaching.",
    integratedCapabilities: [
      "Live Conversational Follow-Ups",
      "System Design Dialogue",
      "Talk to Your Resume Guidance",
    ],
    enabledModels: ["gpt-5.4-mini", "gpt-5.4", "gpt-5.5", "gpt-5.6-luna", "gpt-4.1", "gpt-4.1-mini"],
    associatedFeatures: ["Live Voice Interviews", "System Design Interviews", "Resume Voice Advisor"],
    associatedContexts: ["hero", "dashboard", "interview_config", "live_interview", "resume", "auth"],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://docs.cartesia.ai",
  },
  {
    providerId: "claude",
    displayName: "Anthropic Claude",
    shortName: "Claude",
    logoAsset: "/ecosystem/claude.png",
    logoWidth: 200,
    logoHeight: 200,
    assetFormat: "PNG",
    brandColors: {
      primary: "#D97757",
      accent: "#FDBA74",
      glow: "rgba(217, 119, 87, 0.26)",
      surfaceBg: "rgba(217, 119, 87, 0.12)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "CARTESIA_MANAGED_AGENT",
    categoryGroupLabel: "Models Verified Through Cartesia Managed Agents",
    roleTag: "Managed via Cartesia",
    shortDescription:
      "Claude Sonnet 5, Haiku 4.5, and Sonnet 4.6 orchestrated exclusively inside Cartesia Managed Agents.",
    integrationNote:
      "4 verified Anthropic models in live Cartesia /v1/agents/models catalog for deep technical reasoning.",
    integratedCapabilities: [
      "Deep Architectural Probing",
      "Follow-Up Critique Coherence",
      "Nuanced Trade-Off Questioning",
    ],
    enabledModels: ["claude-sonnet-5", "claude-haiku-4.5", "claude-sonnet-4.6", "claude-haiku-5.5"],
    associatedFeatures: ["Technical Deep Dives", "Voice Interviews"],
    associatedContexts: ["hero", "dashboard", "interview_config", "live_interview", "system_design", "auth"],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://docs.cartesia.ai",
  },
  {
    providerId: "gemini",
    displayName: "Google Gemini",
    shortName: "Gemini",
    logoAsset: "/ecosystem/gemini.png",
    logoWidth: 200,
    logoHeight: 200,
    assetFormat: "PNG",
    brandColors: {
      primary: "#4E82EE",
      accent: "#93C5FD",
      glow: "rgba(78, 130, 238, 0.26)",
      surfaceBg: "rgba(78, 130, 238, 0.12)",
    },
    logoSurface: "light_frosted",
    providerCategory: "CARTESIA_MANAGED_AGENT",
    categoryGroupLabel: "Models Verified Through Cartesia Managed Agents",
    roleTag: "Managed via Cartesia",
    shortDescription:
      "Gemini 3.5 Flash Lite, 3.6 Flash, and 3.8 Flash executed via Cartesia Managed Agents (direct bypass disabled).",
    integrationNote:
      "4 verified Google Gemini models inside live Cartesia /v1/agents/models; direct unproxied calls are blocked by policy.",
    integratedCapabilities: [
      "Sub-600ms Flash Lite Follow-Ups",
      "Cost-Efficient Voice Turns",
    ],
    enabledModels: ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-3.8-flash"],
    associatedFeatures: ["Low-Latency Voice Turns", "Managed Agent Fallback"],
    associatedContexts: ["hero", "dashboard", "interview_config", "live_interview", "auth"],
    isIntegrated: true,
    publicDisplayStatus: "ACTIVE",
    documentationUrl: "https://docs.cartesia.ai",
  },
  {
    providerId: "qwen",
    displayName: "Qwen (Alibaba Cloud)",
    shortName: "Qwen",
    logoAsset: "/ecosystem/qwen.png",
    logoWidth: 200,
    logoHeight: 200,
    assetFormat: "PNG",
    brandColors: {
      primary: "#6366F1",
      accent: "#A5B4FC",
      glow: "rgba(99, 102, 241, 0.22)",
      surfaceBg: "rgba(99, 102, 241, 0.10)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "EXPERIMENTAL_PLANNED",
    categoryGroupLabel: "Policy-Gated / Experimental Providers",
    roleTag: "Policy Disabled",
    shortDescription:
      "Disabled by default under Veyrai's strict Cartesia-First AI Policy; available only on Founder override.",
    integrationNote:
      "Previously invoked through Groq fallback; blocked from silent runtime use and tracked via AIExecutionTrace.",
    integratedCapabilities: ["Founder Policy Override Only"],
    enabledModels: [],
    associatedFeatures: ["Founder Control Override"],
    associatedContexts: ["settings"],
    isIntegrated: false,
    publicDisplayStatus: "PLANNED",
    documentationUrl: "https://qwenlm.github.io",
  },
  {
    providerId: "mistral",
    displayName: "Mistral AI",
    shortName: "Mistral",
    logoAsset: "/ecosystem/mistral.png",
    logoWidth: 200,
    logoHeight: 200,
    assetFormat: "PNG",
    brandColors: {
      primary: "#F59E0B",
      accent: "#FCD34D",
      glow: "rgba(245, 158, 11, 0.22)",
      surfaceBg: "rgba(245, 158, 11, 0.10)",
    },
    logoSurface: "light_frosted",
    providerCategory: "EXPERIMENTAL_PLANNED",
    categoryGroupLabel: "Policy-Gated / Experimental Providers",
    roleTag: "Policy Disabled",
    shortDescription:
      "Disabled by default under Veyrai's strict Cartesia-First AI Policy; excluded from live interviews.",
    integrationNote:
      "No longer invoked without explicit Founder AI Control Centre approval.",
    integratedCapabilities: ["Founder Policy Override Only"],
    enabledModels: [],
    associatedFeatures: ["Founder Control Override"],
    associatedContexts: ["settings"],
    isIntegrated: false,
    publicDisplayStatus: "PLANNED",
    documentationUrl: "https://docs.mistral.ai",
  },
  {
    providerId: "sarvam",
    displayName: "Sarvam AI",
    shortName: "Sarvam AI",
    logoAsset: "/ecosystem/sarvam-ai.png",
    logoWidth: 280,
    logoHeight: 72,
    assetFormat: "PNG",
    brandColors: {
      primary: "#E2E8F0",
      accent: "#F8FAFC",
      glow: "rgba(226, 232, 240, 0.18)",
      surfaceBg: "rgba(255, 255, 255, 0.06)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "EXPERIMENTAL_PLANNED",
    categoryGroupLabel: "Policy-Gated / Experimental Providers",
    roleTag: "Roadmap / Disabled",
    shortDescription:
      "Multilingual voice research provider kept offline while production voice runs 100% on Cartesia.",
    integrationNote:
      "Asset retained for roadmap parity; not wired into live voice runtime under Cartesia-First policy.",
    integratedCapabilities: ["Roadmap Evaluation"],
    enabledModels: [],
    associatedFeatures: ["Future Multilingual Roadmap"],
    associatedContexts: ["settings"],
    isIntegrated: false,
    publicDisplayStatus: "PLANNED",
    documentationUrl: "https://www.sarvam.ai",
  },
  {
    providerId: "deepseek",
    displayName: "DeepSeek",
    shortName: "DeepSeek",
    logoAsset: "/ecosystem/deepseek.png",
    logoWidth: 200,
    logoHeight: 200,
    assetFormat: "PNG",
    brandColors: {
      primary: "#3B82F6",
      accent: "#60A5FA",
      glow: "rgba(59, 130, 246, 0.22)",
      surfaceBg: "rgba(59, 130, 246, 0.10)",
    },
    logoSurface: "light_frosted",
    providerCategory: "EXPERIMENTAL_PLANNED",
    categoryGroupLabel: "Policy-Gated / Experimental Providers",
    roleTag: "Planned / Experimental",
    shortDescription:
      "Code & algorithmic reasoning model benchmarked for future roadmap evaluation; disabled in production.",
    integrationNote: "Not active in live interviews or scoring workflows.",
    integratedCapabilities: ["Roadmap Evaluation"],
    enabledModels: [],
    associatedFeatures: ["Roadmap Evaluation"],
    associatedContexts: ["settings"],
    isIntegrated: false,
    publicDisplayStatus: "PLANNED",
    documentationUrl: "https://www.deepseek.com",
  },
  {
    providerId: "moonshot",
    displayName: "Moonshot AI (Kimi)",
    shortName: "Moonshot Kimi",
    logoAsset: "/ecosystem/moonshot.jpg",
    logoWidth: 200,
    logoHeight: 200,
    assetFormat: "JPG",
    brandColors: {
      primary: "#38BDF8",
      accent: "#7DD3FC",
      glow: "rgba(56, 189, 248, 0.22)",
      surfaceBg: "rgba(56, 189, 248, 0.10)",
    },
    logoSurface: "dark_obsidian",
    providerCategory: "EXPERIMENTAL_PLANNED",
    categoryGroupLabel: "Policy-Gated / Experimental Providers",
    roleTag: "Planned / Experimental",
    shortDescription:
      "Long-context reasoning model evaluated for future roadmap; disabled in production.",
    integrationNote: "Not active in live interviews or scoring workflows.",
    integratedCapabilities: ["Roadmap Evaluation"],
    enabledModels: [],
    associatedFeatures: ["Roadmap Evaluation"],
    associatedContexts: ["settings"],
    isIntegrated: false,
    publicDisplayStatus: "PLANNED",
    documentationUrl: "https://www.moonshot.cn",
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
