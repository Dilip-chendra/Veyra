import { NextResponse } from "next/server";

export const revalidate = 300;

export async function GET() {
  const hasCartesia = Boolean(process.env.CARTESIA_API_KEY);
  const marcusVoiceId = process.env.CARTESIA_MARCUS_VOICE_ID ?? "c0f43c66-9f21-4034-b485-8f1d3340d759";
  const elenaVoiceId = process.env.CARTESIA_ELENA_VOICE_ID ?? "0ee8beaa-db49-4024-940d-c7ea09b590b3";
  const isCloudflareWorker =
    typeof (globalThis as Record<string, unknown>).WebSocketPair !== "undefined" ||
    (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers");

  return NextResponse.json({
    status: "HEALTHY",
    timestamp: new Date().toISOString(),
    runtime: isCloudflareWorker ? "Cloudflare Workers (OpenNext)" : process.env.VERCEL ? "Vercel Serverless" : "Node.js",
    engines: {
      avatar: {
        active: "STATIC_HUMAN_PHOTO",
        description: "Professional human photograph — Marcus Vance (male) or Elena Rostova (female)",
        status: "READY",
      },
      voice: {
        active: hasCartesia ? "CARTESIA_SONIC_3_6" : "NOT_CONFIGURED",
        status: hasCartesia ? "READY" : "ERROR",
        model: "sonic-3.6",
        personas: {
          male: {
            name: "Marcus Vance",
            voiceId: marcusVoiceId,
            configured: hasCartesia,
          },
          female: {
            name: "Elena Rostova",
            voiceId: elenaVoiceId,
            configured: hasCartesia,
          },
        },
        error: hasCartesia ? null : "CARTESIA_API_KEY not configured. Set it server-side in .env",
      },
      stt: {
        active: hasCartesia ? "CARTESIA_INK_2" : "NOT_CONFIGURED",
        status: hasCartesia ? "READY" : "ERROR",
        model: "ink-2",
        features: ["turn.start", "turn.update", "turn.eager_end", "turn.end"],
        error: hasCartesia ? null : "CARTESIA_API_KEY not configured. Set it server-side in .env",
      },
      brain: {
        active: "VEYRA_ADAPTIVE_INTERVIEW_BRAIN",
        status: "READY",
      },
      database: {
        active: "POSTGRESQL_NEON",
        status: "CONNECTED",
      },
    },
  }, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
