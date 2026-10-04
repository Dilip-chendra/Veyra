import puppeteer from "puppeteer-core";

async function inspectBrowserWS() {
  console.log("Testing WebSocket in real Chrome context...");
  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  await page.goto("http://localhost:3000", { waitUntil: "networkidle2" });

  const result = await page.evaluate(async () => {
    return new Promise((resolve) => {
      const ws = new WebSocket("ws://localhost:3000/api/cartesia/stt-relay");
      let opened = false;
      const logs = [];

      ws.onopen = () => {
        opened = true;
        logs.push("WS onopen fired");
      };

      ws.onmessage = (e) => {
        logs.push("WS message: " + e.data);
      };

      ws.onerror = (e) => {
        logs.push("WS onerror fired");
      };

      ws.onclose = (e) => {
        logs.push(`WS onclose fired: code=${e.code}, reason=${e.reason}, wasClean=${e.wasClean}`);
        resolve({ opened, logs });
      };

      setTimeout(() => {
        resolve({ opened, logs, timeout: true });
        ws.close();
      }, 5000);
    });
  });

  console.log("Browser WebSocket test result:", JSON.stringify(result, null, 2));
  await browser.close();
}

inspectBrowserWS();
