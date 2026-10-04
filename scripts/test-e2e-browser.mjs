import puppeteer from "puppeteer-core";
import { SignJWT } from "jose";

const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || "veyra_jwt_auth_secret_key_production_grade_32_chars"
);

async function runEndToEndBrowserTest() {
  console.log("=== VEYRA END-TO-END CHROME VERIFICATION ===");

  const token = await new SignJWT({
    userId: "cmu9h9f3z001wvo44cj6lrupu",
    email: "dilip.madagari@gmail.com",
    name: "Dilip",
    role: "CANDIDATE",
    orgId: null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(JWT_SECRET);

  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // Inject session cookie
  await page.setCookie({
    name: "veyra_session",
    value: token,
    domain: "localhost",
    path: "/",
  });

  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  // 1. Dashboard Test
  console.log("\n1. Testing /dashboard ...");
  await page.goto("http://localhost:3000/dashboard", { waitUntil: "networkidle2" });
  const dashboardStats = await page.evaluate(() => {
    const title = document.querySelector("h1")?.textContent;
    const cards = Array.from(document.querySelectorAll(".text-2xl.font-bold")).map(el => el.textContent);
    return { title, cards };
  });
  console.log("Dashboard Loaded:", dashboardStats);

  // 2. Sessions Page Test
  console.log("\n2. Testing /sessions ...");
  await page.goto("http://localhost:3000/sessions", { waitUntil: "networkidle2" });
  const sessionsInfo = await page.evaluate(() => {
    const countText = document.querySelector("h1 + p")?.textContent;
    const totalCount = document.querySelectorAll(".rounded-2xl.bg-slate-900").length;
    return { countText, totalCount };
  });
  console.log("Sessions Page Loaded:", sessionsInfo);

  // 3. Coding Arena Test
  console.log("\n3. Testing /coding ...");
  await page.goto("http://localhost:3000/coding", { waitUntil: "networkidle2" });
  await new Promise(r => setTimeout(r, 2000));
  const editorLoaded = await page.evaluate(() => {
    const hasRunBtn = Array.from(document.querySelectorAll("button")).some(b => b.textContent?.includes("Run Code"));
    return {
      monaco: !!document.querySelector(".monaco-editor"),
      runBtn: hasRunBtn,
    };
  });
  console.log("Coding Arena Loaded:", editorLoaded);

  // 4. System Design Canvas Test
  console.log("\n4. Testing /system-design ...");
  await page.goto("http://localhost:3000/system-design", { waitUntil: "networkidle2" });
  const canvasInfo = await page.evaluate(() => {
    const nodes = document.querySelectorAll(".z-10.p-3.rounded-xl").length;
    const hasSimBtns = Array.from(document.querySelectorAll("button")).some(b => b.textContent?.includes("Load") || b.textContent?.includes("Outage"));
    return { nodesCount: nodes, hasSimulationBtns: hasSimBtns };
  });
  console.log("System Design Loaded:", canvasInfo);

  // 5. Progress Tracker Test
  console.log("\n5. Testing /progress ...");
  await page.goto("http://localhost:3000/progress", { waitUntil: "networkidle2" });
  const progressInfo = await page.evaluate(() => {
    const title = document.querySelector("h1")?.textContent;
    const hasHistory = document.querySelectorAll(".space-y-3 > div").length > 0;
    return { title, hasHistory };
  });
  console.log("Progress Tracker Loaded:", progressInfo);

  // 6. Live Interview Room Test
  console.log("\n6. Testing /interviews/cmu9k5mqo004dvoa02aptpphg/live ...");
  await page.goto("http://localhost:3000/interviews/cmu9k5mqo004dvoa02aptpphg/live", { waitUntil: "networkidle2" });
  await new Promise(r => setTimeout(r, 1500));

  const liveRoomState = await page.evaluate(() => {
    const role = document.querySelector("header .truncate")?.textContent;
    const beginBtn = Array.from(document.querySelectorAll("button")).find(b => b.textContent?.includes("Begin Live Interview"));
    return {
      role,
      hasBeginButton: !!beginBtn,
    };
  });
  console.log("Live Room Loaded:", liveRoomState);

  // Click Begin Live Interview
  console.log("Clicking 'Begin Live Interview'...");
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent?.includes("Begin Live Interview"));
    btn?.click();
  });
  await new Promise(r => setTimeout(r, 2000));

  const sessionStarted = await page.evaluate(() => {
    const micStatus = document.querySelector(".text-slate-400 .text-sky-300, .text-slate-400 .text-emerald-300, .text-slate-400 .text-rose-300")?.textContent;
    const speakingStatus = document.querySelector(".font-mono")?.textContent;
    const textInput = !!document.querySelector("input[placeholder*='Speak naturally']");
    return { micStatus, speakingStatus, textInput };
  });
  console.log("Post-Start Live State:", sessionStarted);

  // Submit candidate answer via text input
  console.log("Typing response: 'Who are you?' ...");
  await page.type("input[placeholder*='Speak naturally']", "Who are you?");
  await page.keyboard.press("Enter");

  await new Promise(r => setTimeout(r, 3000));

  const postTurnState = await page.evaluate(() => {
    const transcripts = Array.from(document.querySelectorAll(".p-3.rounded-xl, .space-y-3 .text-slate-200")).map(e => e.textContent?.trim()).filter(Boolean);
    return {
      transcripts: transcripts.slice(-3),
    };
  });
  console.log("Post-Turn Transcripts:", postTurnState);

  console.log("\nUncaught Page Errors during complete test:", pageErrors);

  await browser.close();
  console.log("\n=== ALL BROWSER INTERACTIONS COMPLETED SUCCESSFULLY ===");
}

runEndToEndBrowserTest();
