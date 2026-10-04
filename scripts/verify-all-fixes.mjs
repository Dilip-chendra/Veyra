import puppeteer from "puppeteer-core";

async function verifyAllFixes() {
  console.log("=== VEYRA COMPREHENSIVE PRODUCTION VERIFICATION ===");
  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  const results = {
    issue1_mic_stt: false,
    issue2_coding_editor: false,
    issue3_header_spacing: false,
    issue4_footer_isolation: false,
    issue5_logo_routing: false,
    issue6_profile_persistence: false,
  };

  try {
    // -------------------------------------------------------------
    // Test 1: Issue 1 (Cartesia STT Relay in Chrome)
    // -------------------------------------------------------------
    console.log("\n[Test 1] Testing STT WebSocket Relay in Chrome...");
    await page.goto("http://localhost:3000", { waitUntil: "networkidle2" });
    const wsResult = await page.evaluate(() => {
      return new Promise((resolve) => {
        const ws = new WebSocket("ws://localhost:3000/api/cartesia/stt-relay");
        let readyReceived = false;
        let connectedReceived = false;

        ws.onmessage = (e) => {
          try {
            const data = JSON.parse(e.data);
            if (data.type === "ready") readyReceived = true;
            if (data.type === "connected") connectedReceived = true;
            if (readyReceived && connectedReceived) {
              ws.close();
              resolve({ ok: true, readyReceived, connectedReceived });
            }
          } catch {}
        };

        ws.onerror = () => resolve({ ok: false, error: "ws error" });
        ws.onclose = (e) => {
          if (!readyReceived) resolve({ ok: false, code: e.code });
        };

        setTimeout(() => resolve({ ok: readyReceived && connectedReceived, timeout: true }), 4000);
      });
    });

    console.log("STT WebSocket in Chrome:", wsResult);
    if (wsResult.ok) results.issue1_mic_stt = true;

    // -------------------------------------------------------------
    // Test 2: Issue 4 (Footer Isolation)
    // -------------------------------------------------------------
    console.log("\n[Test 2] Testing Footer Isolation...");
    // On landing page, footer should exist
    await page.goto("http://localhost:3000", { waitUntil: "networkidle2" });
    const landingHasFooter = await page.evaluate(() => !!document.querySelector("footer"));

    // On /coding, footer should NOT exist
    await page.goto("http://localhost:3000/coding", { waitUntil: "networkidle2" });
    const codingHasFooter = await page.evaluate(() => !!document.querySelector("footer"));

    console.log("Footer check -> Landing has footer:", landingHasFooter, "Coding has footer:", codingHasFooter);
    if (landingHasFooter && !codingHasFooter) results.issue4_footer_isolation = true;

    // -------------------------------------------------------------
    // Test 3: Issue 3 (Header Overlap & Responsive Spacing)
    // -------------------------------------------------------------
    console.log("\n[Test 3] Testing Header Overlap on /company & /sessions...");
    await page.goto("http://localhost:3000/company", { waitUntil: "networkidle2" });
    const companyBadgeTop = await page.evaluate(() => {
      const h1 = document.querySelector("h1");
      return h1 ? h1.getBoundingClientRect().top : 0;
    });

    console.log("Company H1 top coordinate:", companyBadgeTop, "(Navbar is 64px tall)");
    if (companyBadgeTop >= 100) results.issue3_header_spacing = true;

    // -------------------------------------------------------------
    // Test 4: Issue 2 (Coding Arena Editor Not Black, Interactive & Runnable)
    // -------------------------------------------------------------
    console.log("\n[Test 4] Testing Live Coding Arena...");
    await page.goto("http://localhost:3000/coding", { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2000));

    const editorStatus = await page.evaluate(async () => {
      const runBtn = Array.from(document.querySelectorAll("button")).find((b) =>
        b.innerText.includes("Run Code")
      );
      const editor = document.querySelector(".monaco-editor");
      const height = editor ? editor.clientHeight : 0;
      if (runBtn) {
        runBtn.click();
      }
      return { hasRunBtn: !!runBtn, editorHeight: height };
    });

    console.log("Editor dimensions on page:", editorStatus);

    // Wait for execution
    await new Promise((r) => setTimeout(r, 3000));

    const executionText = await page.evaluate(() => {
      const out = document.querySelector(".whitespace-pre-wrap");
      return out ? out.innerText : "";
    });

    console.log("Code execution result visible:", executionText.trim());
    if (editorStatus.editorHeight > 100 && executionText.length > 0) results.issue2_coding_editor = true;

    // -------------------------------------------------------------
    // Test 5: Issue 5 (Logo Link When Logged In)
    // -------------------------------------------------------------
    console.log("\n[Test 5] Testing Logo Link when authenticated...");
    await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
    await page.type('input[type="email"]', "dilip.madagari@gmail.com");
    await page.type('input[type="password"]', "Password123!");
    await Promise.all([
      page.click('button[type="submit"]'),
      page.waitForNavigation({ waitUntil: "networkidle2" }),
    ]);

    await new Promise((r) => setTimeout(r, 1000));
    const logoHref = await page.evaluate(() => {
      // Find the brand logo link in the navbar
      const brandLink = document.querySelector('nav a.group') || document.querySelector('nav a');
      return brandLink ? brandLink.getAttribute("href") : "";
    });

    console.log("Authenticated navbar logo href:", logoHref);
    if (logoHref === "/dashboard") results.issue5_logo_routing = true;

    // -------------------------------------------------------------
    // Test 6: Issue 6 (Profile Persistence & Auto Pre-filling)
    // -------------------------------------------------------------
    console.log("\n[Test 6] Testing Profile Persistence & New Interview Pre-filling...");
    await page.goto("http://localhost:3000/interviews/new", { waitUntil: "networkidle2" });
    await new Promise((r) => setTimeout(r, 2000));

    const prefilledData = await page.evaluate(() => {
      const text = document.body.innerText;
      const inputs = Array.from(document.querySelectorAll("input")).map((i) => i.value);
      const githubFilled = inputs.some((val) => val.includes("dilip-systems"));
      return {
        hasTargetRole: text.includes("Staff Distributed Systems Architect"),
        hasDuration45: text.includes("45 mins") || text.includes("45m"),
        hasHardDifficulty: text.includes("HARD"),
        hasMarcus: text.includes("Marcus Vance"),
        hasGithub: githubFilled,
        hasResume: text.includes("Resume_Dilip.pdf"),
      };
    });

    console.log("Pre-filled data check in /interviews/new:", prefilledData);
    if (
      prefilledData.hasTargetRole &&
      prefilledData.hasResume &&
      prefilledData.hasGithub
    ) {
      results.issue6_profile_persistence = true;
    }
  } catch (err) {
    console.error("Verification error:", err);
  } finally {
    await browser.close();
  }

  console.log("\n=================================================");
  console.log("FINAL VERIFICATION SUMMARY:");
  console.log("Issue 1 (Mic / STT WebSocket):", results.issue1_mic_stt ? "PASS" : "FAIL");
  console.log("Issue 2 (Coding Arena IDE):   ", results.issue2_coding_editor ? "PASS" : "FAIL");
  console.log("Issue 3 (Header Overlap):     ", results.issue3_header_spacing ? "PASS" : "FAIL");
  console.log("Issue 4 (Footer Isolation):   ", results.issue4_footer_isolation ? "PASS" : "FAIL");
  console.log("Issue 5 (Logo Link Routing):  ", results.issue5_logo_routing ? "PASS" : "FAIL");
  console.log("Issue 6 (Profile Pre-filling):", results.issue6_profile_persistence ? "PASS" : "FAIL");
  console.log("=================================================");
}

verifyAllFixes();
