import puppeteer from "puppeteer-core";

async function testAuthAndProfile() {
  console.log("Launching Chrome to verify Auth Logo & Profile Pre-filling...");
  const browser = await puppeteer.launch({
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  console.log("Logging in as dilip.madagari@gmail.com...");
  await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
  await page.type('input[type="email"]', "dilip.madagari@gmail.com");
  await page.type('input[type="password"]', "Password123!");

  await Promise.all([
    page.click('button[type="submit"]'),
    page.waitForNavigation({ waitUntil: "networkidle2" }),
  ]);

  console.log("Current URL after login:", page.url());
  await page.screenshot({ path: "tests/qa_fix_logged_in_dashboard.png" });

  // 1. Verify Issue 5: Logo href when logged in
  const logoHref = await page.evaluate(() => {
    const navLogo = document.querySelector("nav a");
    return navLogo ? navLogo.getAttribute("href") : null;
  });
  console.log("Authenticated navbar logo href:", logoHref);

  // 2. Verify Issue 6: Profile persistence & New Interview pre-filling
  console.log("Navigating to /profile...");
  await page.goto("http://localhost:3000/profile", { waitUntil: "networkidle2" });
  await page.screenshot({ path: "tests/qa_fix_profile_loaded.png" });

  console.log("Updating profile preferences...");
  await page.evaluate(async () => {
    await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetRole: "Staff Distributed Systems Architect",
        experienceLevel: "Staff/Principal",
        githubHandle: "dilip-systems",
        preferredInterviewer: "Marcus Vance",
        defaultDuration: 45,
        defaultDifficulty: "HARD",
        targetCompanies: "Google, Cloudflare, Stripe",
        interviewGoals: "Validate distributed consensus algorithms",
      }),
    });
  });

  console.log("Navigating to /interviews/new to verify automatic pre-filling...");
  await page.goto("http://localhost:3000/interviews/new", { waitUntil: "networkidle2" });
  await new Promise((r) => setTimeout(r, 2500));
  await page.screenshot({ path: "tests/qa_fix_interviews_prefilled_verified.png" });

  const summary = await page.evaluate(() => {
    const text = document.body.innerText;
    return {
      hasRole: text.includes("Staff Distributed Systems Architect"),
      has45m: text.includes("45 mins") || text.includes("45m"),
      hasHard: text.includes("HARD"),
      hasMarcus: text.includes("Marcus Vance"),
      bodySnippet: text.slice(0, 350),
    };
  });

  console.log("Prefill Summary in /interviews/new:", summary);
  await browser.close();
}

testAuthAndProfile();
