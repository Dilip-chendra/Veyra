import { createServer } from "http";
import { parse } from "url";
import { WebSocketServer, WebSocket as NodeWS } from "ws";
import puppeteer from "puppeteer-core";

const CARTESIA_API_KEY = process.env.CARTESIA_API_KEY;
const CARTESIA_API_VERSION = "2024-06-10";
const CARTESIA_STT_MODEL = "ink-2";
const CARTESIA_WS_BASE_URL = "wss://api.cartesia.ai";

const server = createServer((req, res) => {
  res.end("ok");
});

const wss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const { pathname } = parse(req.url || "", true);
  console.log("Server upgrade:", pathname);

  socket.on("close", (hadErr) => console.log("RAW SOCKET CLOSE, hadErr:", hadErr));
  socket.on("end", () => console.log("RAW SOCKET END"));
  socket.on("error", (e) => console.log("RAW SOCKET ERROR:", e.message));

  wss.handleUpgrade(req, socket, head, (clientWs) => {
    console.log("wss.handleUpgrade callback fired");

    clientWs.on("close", (c, r) => console.log("clientWs close:", c, r.toString()));
    clientWs.on("error", (e) => console.log("clientWs error:", e.message));

    const cartesiaWsUrl = `${CARTESIA_WS_BASE_URL}/stt/turns/websocket?api_key=${encodeURIComponent(CARTESIA_API_KEY)}&model=${CARTESIA_STT_MODEL}&cartesia_version=${CARTESIA_API_VERSION}&encoding=pcm_s16le&sample_rate=16000`;
    console.log("Connecting to Cartesia...");
    const cartesiaWs = new NodeWS(cartesiaWsUrl);

    cartesiaWs.on("open", () => {
      console.log("Cartesia connected! Sending ready to clientWs");
      if (clientWs.readyState === 1) clientWs.send(JSON.stringify({ type: "ready" }));
    });
    cartesiaWs.on("message", (d) => console.log("Cartesia msg:", d.toString()));
    cartesiaWs.on("error", (e) => console.log("Cartesia error:", e.message));
    cartesiaWs.on("close", (c, r) => console.log("Cartesia close:", c, r.toString()));
  });
});

server.listen(3007, async () => {
  console.log("Server running on 3007");
  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  const page = await browser.newPage();
  await page.goto("http://localhost:3007");

  console.log("Evaluating Chrome WebSocket...");
  const res = await page.evaluate(() => new Promise((resolve) => {
    const ws = new WebSocket("ws://localhost:3007/api/cartesia/stt-relay");
    ws.onopen = () => console.log("WS OPEN IN BROWSER");
    ws.onmessage = (e) => resolve("Browser got message: " + e.data);
    ws.onclose = (e) => resolve("Browser closed: " + e.code);
    ws.onerror = (e) => console.log("WS ERR IN BROWSER");
    setTimeout(() => resolve("timeout after 5s"), 5000);
  }));
  console.log("Browser test result:", res);
  await new Promise((r) => setTimeout(r, 1000));
  await browser.close();
  server.close();
});
