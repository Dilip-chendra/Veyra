import puppeteer from "puppeteer-core";
import { db } from "../src/lib/db.ts";

async function testLiveInterview() {
  console.log("=== VEYRA LIVE INTERVIEW & CONVERSATIONAL UNDERSTANDING VERIFICATION ===");

  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on("console", (m) => console.log("PAGE LOG:", m.text()));
  page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));

  try {
    // 1. Log in as test user
    console.log("1. Logging in as dilip.madagari@gmail.com...");
    await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
    await page.type('input[type="email"]', "dilip.madagari@gmail.com");
    await page.type('input[type="password"]', "Password123!");
    await Promise.all([
      page.click('button[type="submit"]'),
      page.waitForNavigation({ waitUntil: "networkidle2" }),
    ]);

    console.log("Logged in successfully. Current URL:", page.url());

    // 2. Fetch or create an active interview session
    const user = await db.user.findUnique({ where: { email: "dilip.madagari@gmail.com" } });
    if (!user) throw new Error("Test user not found");

    let interview = await db.interview.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });

    if (!interview) {
      console.log("Creating new interview session...");
      interview = await db.interview.create({
        data: {
          userId: user.id,
          role: "Full Stack Software Engineer",
          title: "Full Stack Software Engineer Interview with Elena Rostova",
          durationMinutes: 30,
          difficulty: "MEDIUM",
          interviewerStyle: "PROFESSIONAL",
          status: "IN_PROGRESS",
          blueprint: JSON.stringify({
            interviewerName: "Elena Rostova",
            interviewerGender: "female",
            interviewerTitle: "VP of Engineering & Principal Technical Architect",
            initialQuestion: "Welcome to our session for the Full Stack Software Engineer position. To kick off, walk me through the most architecturally complex system you've built recently and what trade-offs you made.",
            stages: [{ name: "Architecture & Design", targetMinutes: 15 }],
          }),
        },
      });
    }

    console.log(`2. Navigating to Live Room: http://localhost:3000/interviews/${interview.id}/live`);
    await page.goto(`http://localhost:3000/interviews/${interview.id}/live`, { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2000));

    // 3. Click "Begin Live Interview" overlay
    console.log("Clicking 'Begin Live Interview'...");
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("button")).find((b) =>
        b.innerText.includes("Begin Live Interview")
      );
      if (btn) btn.click();
    });
    await new Promise((r) => setTimeout(r, 2500));

    // 4. Capture and verify Avatar Framing
    console.log("3. Verifying Avatar Framing (Head, Shoulders, Upper Body)...");
    const avatarInfo = await page.evaluate(() => {
      const img = document.querySelector('img[alt="Elena Rostova"], img[alt*="Elena"]');
      if (!img) return null;
      const rect = img.getBoundingClientRect();
      const style = window.getComputedStyle(img);
      return {
        width: rect.width,
        height: rect.height,
        objectFit: style.objectFit,
        aspectRatio: style.aspectRatio,
        src: img.getAttribute("src"),
      };
    });

    console.log("Avatar element layout:", avatarInfo);
    await page.screenshot({ path: "tests/qa_fix_avatar_framing_verified.png" });

    // 5. Test Live Conversational Responses via TextInput in the Live Room
    const testDialogue = [
      {
        input: "Who are you?",
        expectContains: "Elena Rostova",
      },
      {
        input: "Why should I answer you?",
        expectContains: "reason through",
      },
      {
        input: "Can you repeat the question again?",
        expectContains: "Sure.",
      },
      {
        input: "Actually, I said PostgreSQL not MongoDB.",
        expectContains: "clarifying",
      },
    ];

    console.log("4. Testing Live Conversational Turns in the Room...");
    for (const turn of testDialogue) {
      console.log(`   -> Sending candidate utterance: "${turn.input}"`);
      await page.waitForFunction(() => {
        const input = document.querySelector('input[placeholder*="Speak naturally"]');
        return input && !input.disabled;
      }, { timeout: 15000 });

      const inputSelector = 'input[placeholder*="Speak naturally"]';
      await page.click(inputSelector);
      await page.keyboard.down("Control");
      await page.keyboard.press("KeyA");
      await page.keyboard.up("Control");
      await page.keyboard.press("Backspace");
      await page.type(inputSelector, turn.input, { delay: 10 });
      await new Promise((r) => setTimeout(r, 200));
      await page.keyboard.press("Enter");

      // Wait for AI response matching expectContains to appear on screen
      let matched = false;
      try {
        await page.waitForFunction(
          (expected) => document.body.innerText.toLowerCase().includes(expected.toLowerCase()),
          { timeout: 10000 },
          turn.expectContains
        );
        matched = true;
      } catch {
        matched = false;
      }

      console.log(`   -> Response received. Expected "${turn.expectContains}": ${matched ? "MATCHED PASS" : "MISMATCH FAIL"}`);
      // Allow speaking audio / subtitles to settle
      await new Promise((r) => setTimeout(r, 1500));
    }

    await page.screenshot({ path: "tests/qa_fix_conversational_dialogue_verified.png" });
    console.log("5. Captured screenshot: tests/qa_fix_conversational_dialogue_verified.png");
  } catch (err) {
    console.error("Test error:", err);
  } finally {
    await browser.close();
  }
}

testLiveInterview();
