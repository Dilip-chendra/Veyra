import { WebSocket as NodeWS } from "ws";

const CARTESIA_API_KEY = process.env.CARTESIA_API_KEY?.replace(/^["']|["']$/g, "").trim();
const CARTESIA_API_VERSION = "2024-06-10";
const CARTESIA_STT_MODEL = "ink-2";
const CARTESIA_WS_BASE_URL = "wss://api.cartesia.ai";

console.log("CARTESIA_API_KEY exists?", !!CARTESIA_API_KEY, "Length:", CARTESIA_API_KEY?.length);

const testUrls = [
  // 1. Current URL used in server.mjs
  `${CARTESIA_WS_BASE_URL}/stt/turns/websocket?api_key=${encodeURIComponent(CARTESIA_API_KEY || "")}&model=${CARTESIA_STT_MODEL}&cartesia_version=${CARTESIA_API_VERSION}&encoding=pcm_s16le&sample_rate=16000`,
  // 2. With header/bearer instead or query param variations
  `${CARTESIA_WS_BASE_URL}/stt/websocket?api_key=${encodeURIComponent(CARTESIA_API_KEY || "")}&model=${CARTESIA_STT_MODEL}&cartesia_version=${CARTESIA_API_VERSION}&encoding=pcm_s16le&sample_rate=16000`,
  // 3. Without model in query, or standard Cartesia endpoint
  `${CARTESIA_WS_BASE_URL}/stt/turns/websocket?api_key=${encodeURIComponent(CARTESIA_API_KEY || "")}`,
  // 4. Cartesia Listen / STT endpoint
  `${CARTESIA_WS_BASE_URL}/listen?api_key=${encodeURIComponent(CARTESIA_API_KEY || "")}`,
];

async function testUrl(url, idx) {
  console.log(`\nTesting URL ${idx}: ${url.replace(CARTESIA_API_KEY || "", "REDACTED")}`);
  return new Promise((resolve) => {
    let ws;
    try {
      ws = new NodeWS(url, {
        headers: {
          "X-API-Key": CARTESIA_API_KEY || "",
          "Cartesia-Version": CARTESIA_API_VERSION,
        }
      });
    } catch (e) {
      console.log(`URL ${idx} constructor error:`, e.message);
      return resolve(false);
    }

    const timer = setTimeout(() => {
      console.log(`URL ${idx} timed out after 5s`);
      ws.terminate();
      resolve(false);
    }, 5000);

    ws.on("open", () => {
      clearTimeout(timer);
      console.log(`>>> URL ${idx} SUCCESS! WebSocket connected!`);
      ws.close();
      resolve(true);
    });

    ws.on("error", (err) => {
      clearTimeout(timer);
      console.log(`URL ${idx} error:`, err.message);
      resolve(false);
    });

    ws.on("close", (code, reason) => {
      console.log(`URL ${idx} closed with code:`, code, "reason:", reason?.toString());
    });
  });
}

async function run() {
  for (let i = 0; i < testUrls.length; i++) {
    const success = await testUrl(testUrls[i], i + 1);
    if (success) {
      console.log(`Found working Cartesia STT URL at index ${i + 1}`);
      break;
    }
  }
}

run();
