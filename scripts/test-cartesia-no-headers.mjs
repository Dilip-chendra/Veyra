import { WebSocket as NodeWS } from "ws";

const CARTESIA_API_KEY = process.env.CARTESIA_API_KEY?.replace(/^["']|["']$/g, "").trim();
const CARTESIA_API_VERSION = "2024-06-10";
const CARTESIA_STT_MODEL = "ink-2";
const CARTESIA_WS_BASE_URL = "wss://api.cartesia.ai";

const cartesiaWsUrl = `${CARTESIA_WS_BASE_URL}/stt/turns/websocket?api_key=${encodeURIComponent(CARTESIA_API_KEY)}&model=${CARTESIA_STT_MODEL}&cartesia_version=${CARTESIA_API_VERSION}&encoding=pcm_s16le&sample_rate=16000`;

console.log("Connecting without extra headers...");
const ws = new NodeWS(cartesiaWsUrl);

ws.on("open", () => {
  console.log("SUCCESS: Connected to Cartesia STT without headers!");
  ws.close();
});

ws.on("error", (err) => {
  console.error("ERROR from Cartesia:", err.message);
});

ws.on("close", (code, reason) => {
  console.log("Closed:", code, reason?.toString());
});
