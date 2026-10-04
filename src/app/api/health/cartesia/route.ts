import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const apiKey = process.env.CARTESIA_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      status: "unconfigured",
      message: "CARTESIA_API_KEY environment variable is not set.",
    }, { status: 503 });
  }

  return NextResponse.json({
    status: "configured",
    ttsModel: "sonic-3.6",
    sttModel: "ink-2",
    voiceConfig: {
      marcusVoiceId: process.env.CARTESIA_MARCUS_VOICE_ID || "c0f43c66-9f21-4034-b485-8f1d3340d759",
      elenaVoiceId: process.env.CARTESIA_ELENA_VOICE_ID || "0ee8beaa-db49-4024-940d-c7ea09b590b3",
    },
    sampleRate: 44100,
    timestamp: new Date().toISOString(),
  });
}
