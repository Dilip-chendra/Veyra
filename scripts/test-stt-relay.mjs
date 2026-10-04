import { WebSocket as NodeWS } from "ws";

async function testRelay() {
  console.log("Testing local STT relay at ws://localhost:3000/api/cartesia/stt-relay ...");
  return new Promise((resolve, reject) => {
    const ws = new NodeWS("ws://localhost:3000/api/cartesia/stt-relay");

    const timer = setTimeout(() => {
      console.error("Relay test timed out after 10s");
      ws.terminate();
      resolve(false);
    }, 10000);

    ws.on("open", () => {
      console.log("Local WebSocket connection opened successfully!");
    });

    ws.on("message", (data) => {
      const msg = JSON.parse(data.toString());
      console.log("Received from STT relay:", msg);
      if (msg.type === "ready") {
        console.log(">>> SUCCESS: STT Relay confirmed Cartesia is ready! Sending 1 second of silent PCM...");
        // Send 16000 samples of 16-bit silence (32000 bytes)
        const silence = Buffer.alloc(32000);
        ws.send(silence);
        setTimeout(() => {
          console.log("Test finished cleanly, closing.");
          clearTimeout(timer);
          ws.close();
          resolve(true);
        }, 1000);
      }
    });

    ws.on("error", (err) => {
      console.error("Relay WebSocket error:", err.message);
      clearTimeout(timer);
      resolve(false);
    });

    ws.on("close", (code, reason) => {
      console.log("Relay WebSocket closed:", code, reason?.toString());
    });
  });
}

testRelay().then((ok) => {
  console.log("STT Relay Test Result:", ok ? "PASS" : "FAIL");
  process.exit(ok ? 0 : 1);
});
