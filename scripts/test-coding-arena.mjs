import puppeteer from "puppeteer-core";

async function testCodingArena() {
  console.log("Launching Chrome to test /coding arena...");
  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });

  page.on("console", (msg) => console.log("CHROME CONSOLE:", msg.type(), msg.text()));
  page.on("pageerror", (err) => console.log("CHROME PAGE ERROR:", err.message));

  console.log("Navigating to http://localhost:3000/coding ...");
  await page.goto("http://localhost:3000/coding", { waitUntil: "networkidle2" });

  await new Promise((r) => setTimeout(r, 3000));

  await page.screenshot({ path: "tests/coding_arena_initial.png" });
  console.log("Saved tests/coding_arena_initial.png");

  // Check DOM inside editor container
  const editorInfo = await page.evaluate(() => {
    const monacoElements = document.querySelectorAll(".monaco-editor");
    const textareas = document.querySelectorAll("textarea");
    const loaders = document.querySelectorAll(".animate-spin");
    return {
      monacoCount: monacoElements.length,
      textareaCount: textareas.length,
      spinners: loaders.length,
      bodyText: document.body.innerText.slice(0, 300),
    };
  });

  console.log("Editor DOM status:", editorInfo);
  await browser.close();
}

testCodingArena();
