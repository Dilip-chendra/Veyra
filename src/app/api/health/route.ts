import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function GET() {
  const dbConfigured = Boolean(process.env.DATABASE_URL);
  let dbStatus = "unconfigured";

  if (dbConfigured) {
    try {
      await db.$queryRaw`SELECT 1`;
      dbStatus = "connected";
    } catch (e: any) {
      dbStatus = "disconnected";
    }
  }

  const cartesiaConfigured = Boolean(process.env.CARTESIA_API_KEY);
  const groqConfigured = Boolean(process.env.GROQ_API_KEY);
  const openrouterConfigured = Boolean(process.env.OPENROUTER_API_KEY);
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY);
  const strictFree = process.env.STRICT_FREE_MODE === "true" || process.env.STRICT_FREE_MODE === undefined;

  const isHealthy = dbStatus === "connected" && (groqConfigured || openrouterConfigured || geminiConfigured);

  const isCloudflareWorker =
    typeof (globalThis as Record<string, unknown>).WebSocketPair !== "undefined" ||
    (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers");

  return NextResponse.json({
    status: isHealthy ? "healthy" : "degraded",
    environment: process.env.NODE_ENV || "development",
    strictFreeMode: strictFree,
    services: {
      database: dbStatus,
      cartesiaVoice: cartesiaConfigured ? "configured" : "unconfigured",
      aiProviders: {
        groq: groqConfigured ? "ready" : "unconfigured",
        openrouter: openrouterConfigured ? "ready" : "unconfigured",
        gemini: geminiConfigured ? "ready" : "unconfigured",
      },
      storage: process.env.R2_ACCOUNT_ID ? "Cloudflare_R2" : "database_fallback",
      realtimeTransport: process.env.NEXT_PUBLIC_CLOUDFLARE_WS_URL
        ? "CloudflareDurableObjectTransport"
        : "CartesiaDirectTokenWebSocket",
    },
    architecture: {
      framework: "Next.js 15 App Router",
      platform: isCloudflareWorker ? "Cloudflare Workers (OpenNext)" : process.env.VERCEL ? "Vercel" : "Node.js",
      databaseTarget: "PostgreSQL (Neon Free)",
      paymentRequired: false,
    },
    timestamp: new Date().toISOString(),
  }, {
    status: isHealthy ? 200 : 503,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
    },
  });
}
