import { WebSocket as NodeWS } from "ws";

const CARTESIA_API_KEY = process.env.CARTESIA_API_KEY?.replace(/^["']|["']$/g, "").trim();
const CARTESIA_API_VERSION = "2024-06-10";
const CARTESIA_STT_MODEL = "ink-2";
const CARTESIA_WS_BASE_URL = "wss://api.cartesia.ai";

const cartesiaWsUrl = `${CARTESIA_WS_BASE_URL}/stt/turns/websocket?api_key=${encodeURIComponent(CARTESIA_API_KEY)}&model=${CARTESIA_STT_MODEL}&cartesia_version=${CARTESIA_API_VERSION}&encoding=pcm_s16le&sample_rate=16000`;

console.log("Connecting to Cartesia Ink-2...");
const ws = new NodeWS(cartesiaWsUrl);

ws.on("open", () => {
  console.log("Connected to Cartesia Ink-2 STT!");

  // Send 3 seconds of synthesized speech-like audio (modulated sine tones at 300Hz-800Hz)
  // 16kHz sample rate, 16-bit signed PCM = 32000 bytes per second
  const sampleRate = 16000;
  const durationSec = 2;
  const totalSamples = sampleRate * durationSec;
  const buffer = Buffer.alloc(totalSamples * 2);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    // Formant-like frequencies
    const sample = 0.3 * Math.sin(2 * Math.PI * 440 * t) + 0.2 * Math.sin(2 * Math.PI * 880 * t);
    const int16 = Math.max(-32768, Math.min(32767, Math.floor(sample * 32767)));
    buffer.writeInt16LE(int16, i * 2);
  }

  console.log(`Sending ${buffer.length} bytes of audio in chunks...`);
  // Send in 256ms chunks (4096 samples = 8192 bytes)
  const chunkSize = 8192;
  let offset = 0;
  const interval = setInterval(() => {
    if (offset < buffer.length) {
      const end = Math.min(offset + chunkSize, buffer.length);
      ws.send(buffer.subarray(offset, end));
      offset = end;
    } else {
      clearInterval(interval);
      console.log("Finished sending audio. Now sending 2 seconds of silence to trigger turn.end...");
      const silenceChunk = Buffer.alloc(8192);
      let silenceCount = 0;
      const silenceInterval = setInterval(() => {
        silenceCount++;
        ws.send(silenceChunk);
        if (silenceCount >= 8) { // 2 seconds of silence
          clearInterval(silenceInterval);
          console.log("Silence finished. Waiting 3s for final messages...");
          setTimeout(() => {
            console.log("Closing test.");
            ws.close();
          }, 3000);
        }
      }, 250);
    }
  }, 250);
});

ws.on("message", (data) => {
  try {
    const str = data.toString();
    console.log(">>> Cartesia Message:", str);
  } catch (e) {
    console.log(">>> Cartesia Binary Message:", data.length, "bytes");
  }
});

ws.on("error", (err) => console.error("Error:", err.message));
ws.on("close", (c, r) => console.log("Closed:", c, r?.toString()));
