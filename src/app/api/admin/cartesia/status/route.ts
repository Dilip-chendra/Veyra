import { NextRequest, NextResponse } from "next/server";
import { FounderAuthorizationService } from "@/lib/auth/founderAuthorization";
import { EnvConfig } from "@/lib/config/env";
import { CartesiaModelDiscoveryService } from "@/lib/services/cartesiaModelDiscoveryService";
import { CartesiaUsageMonitor } from "@/lib/services/cartesiaUsageMonitor";
import { CartesiaManagedAgentProvider } from "@/lib/providers/cartesiaManagedAgentProvider";

export const runtime = "nodejs";

/**
 * GET /api/admin/cartesia/status
 *
 * Founder/Admin telemetry dashboard API for Veyrai's Cartesia Startup Program Grant:
 * - Two-wallet balance telemetry (Sonic/Ink Model Credits vs Prepaid Voice Agent Dollars)
 * - Live dynamically discovered Managed LLMs & estimated 30-min interview costs
 * - Elena Rostova & Marcus Vance voice parity status
 * - Configuration validation diagnostics
 */
export async function GET(req: NextRequest) {
  try {
    await FounderAuthorizationService.assertFounder(req);

    const [snapshot, catalogue, elenaParity, marcusParity] = await Promise.all([
      CartesiaUsageMonitor.getSnapshot(),
      CartesiaModelDiscoveryService.discoverModels(),
      CartesiaManagedAgentProvider.verifyVoiceParity("female"),
      CartesiaManagedAgentProvider.verifyVoiceParity("male"),
    ]);

    const configDiagnostics = EnvConfig.validateCartesiaConfig();

    const modelRecommendations = await Promise.allSettled([
      CartesiaModelDiscoveryService.selectBestModelForProfile("FAST_INTERVIEW"),
      CartesiaModelDiscoveryService.selectBestModelForProfile("TECHNICAL_INTERVIEW"),
      CartesiaModelDiscoveryService.selectBestModelForProfile("FOLLOW_UP"),
      CartesiaModelDiscoveryService.selectBestModelForProfile("BUDGET_SAVER"),
    ]);

    const profiles = modelRecommendations
      .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
      .map((r) => r.value);

    return NextResponse.json({
      snapshot,
      configDiagnostics,
      catalogue: {
        source: catalogue.source,
        fetchedAt: catalogue.fetchedAt,
        providersPresent: catalogue.providersPresent,
        totalModels: catalogue.models.length,
        models: catalogue.models.map((m) => ({
          ...m,
          estimate30Min: CartesiaModelDiscoveryService.estimate30MinInterviewCost(m),
        })),
      },
      recommendedProfiles: profiles,
      voiceParity: {
        elena: {
          voiceId: elenaParity.voiceId,
          verified: elenaParity.verified,
          cartesiaName: elenaParity.voice?.name || null,
          status: elenaParity.voice?.status || null,
        },
        marcus: {
          voiceId: marcusParity.voiceId,
          verified: marcusParity.verified,
          cartesiaName: marcusParity.voice?.name || null,
          status: marcusParity.voice?.status || null,
        },
      },
    });
  } catch (err: any) {
    const status = err?.statusCode || 500;
    return NextResponse.json(
      { error: err?.message || "Failed to fetch Cartesia grant telemetry" },
      { status }
    );
  }
}
