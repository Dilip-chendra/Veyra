import { NextResponse } from "next/server";
import { AIProviderRouter } from "@/lib/services/aiProviderRouter";

export async function GET() {
  try {
    const health = await AIProviderRouter.checkAllHealth();
    const isFreeOnly = AIProviderRouter.isFreeOnly();

    const summary = {
      timestamp: new Date().toISOString(),
      policy: {
        freeOnly: isFreeOnly,
        primaryEngine: "Groq LPU (Ultra-Low Latency) / OpenRouter Unified",
        fallbackEngines: ["Mistral AI", "Cloudflare Workers AI", "Hugging Face"],
        webIntelligence: "Firecrawl Scrape API",
        projectIntelligence: "GitHub REST API v3",
        emailInfrastructure: "Resend",
        voiceInfrastructure: "Cartesia Sonic-3.6 (TTS) & Ink-2 (STT)",
      },
      providers: health,
    };

    return NextResponse.json(summary);
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to query AI health" }, { status: 500 });
  }
}
