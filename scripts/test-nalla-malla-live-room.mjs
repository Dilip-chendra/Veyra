import puppeteer from "puppeteer-core";
import { db } from "../src/lib/db.ts";

async function testNallaMallaScenarioInLiveRoom() {
  console.log("=== VERIFYING NALLA MALLA REDDY SCENARIO LIVE IN CHROME ===");

  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // 1. Log in
    await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
    await page.type('input[type="email"]', "dilip.madagari@gmail.com");
    await page.type('input[type="password"]', "Password123!");
    await Promise.all([
      page.click('button[type="submit"]'),
      page.waitForNavigation({ waitUntil: "networkidle2" }),
    ]);

    // 2. Fetch the active interview
    const user = await db.user.findUnique({ where: { email: "dilip.madagari@gmail.com" } });
    const interview = await db.interview.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });

    console.log("Navigating to live room:", `http://localhost:3000/interviews/${interview.id}/live`);
    await page.goto(`http://localhost:3000/interviews/${interview.id}/live`, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2000));

    // 3. Click "Begin Live Interview"
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) =>
        b.innerText.includes("Begin Live Interview")
      );
      if (btn) btn.click();
    });
    await new Promise((r) => setTimeout(r, 2500));

    // 4. Type the exact phrase user reported: "I am from Nalla Malla Reddy Engineering College."
    console.log("Typing: 'I am from Nalla Malla Reddy Engineering College.'");
    const inputSelector = 'input[placeholder*="Speak naturally"]';
    await page.click(inputSelector);
    await page.keyboard.down("Control");
    await page.keyboard.press("KeyA");
    await page.keyboard.up("Control");
    await page.keyboard.press("Backspace");
    await page.type(inputSelector, "I am from Nalla Malla Reddy Engineering College.", { delay: 10 });
    await new Promise((r) => setTimeout(r, 200));
    await page.keyboard.press("Enter");

    // 5. Wait for the live AI response to be returned and rendered on screen
    console.log("Waiting for live LLM response in Chrome...");
    await new Promise((r) => setTimeout(r, 5000));

    const pageText = await page.evaluate(() => document.body.innerText);
    console.log("Page content preview (subtitles / transcript):");
    const lines = pageText.split("\n").filter(l => l.includes("Nalla") || l.includes("college") || l.includes("bring us back") || l.includes("question"));
    console.log(lines.slice(0, 5));

    await page.screenshot({ path: "tests/qa_fix_nalla_malla_verified.png" });
    console.log("Captured screenshot: tests/qa_fix_nalla_malla_verified.png");
  } catch (err) {
    console.error("Test failed:", err);
  } finally {
    await browser.close();
  }
}

testNallaMallaScenarioInLiveRoom();
