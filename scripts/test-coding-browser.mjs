import puppeteer from "puppeteer-core";

async function inspectCodingPage() {
  console.log("Launching Chrome to inspect http://localhost:3000/coding ...");
  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  const consoleMessages = [];
  const errors = [];

  page.on("console", (msg) => {
    consoleMessages.push({ type: msg.type(), text: msg.text() });
  });

  page.on("pageerror", (err) => {
    errors.push(err.message);
  });

  try {
    await page.goto("http://localhost:3000/coding", { waitUntil: "networkidle2", timeout: 15000 });
    console.log("Page loaded!");

    // Wait 3 seconds for Monaco to mount
    await new Promise((r) => setTimeout(r, 3000));

    // Check DOM for editor element and textarea
    const editorExists = await page.evaluate(() => {
      const editor = document.querySelector(".monaco-editor");
      const textarea = document.querySelector(".monaco-editor textarea");
      const textContent = document.querySelector(".view-lines")?.textContent;
      return {
        editorFound: !!editor,
        textareaFound: !!textarea,
        previewText: textContent?.slice(0, 100),
      };
    });

    console.log("Editor DOM state:", editorExists);
    console.log("Page console messages:", consoleMessages);
    console.log("Page errors:", errors);

    await browser.close();
  } catch (err) {
    console.error("Test failed:", err);
    await browser.close();
  }
}

inspectCodingPage();
