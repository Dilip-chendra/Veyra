import puppeteer from "puppeteer-core";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const ROUTES_TO_TEST = [
  "https://veyrai.world/",
  "https://veyrai.world/jobs",
  "https://veyrai.world/jobs/ge-healthcare-ai-enabled-engineering-internship",
  "https://veyrai.world/login",
  "https://veyrai.world/signup",
  "https://veyrai.world/tools/online-python-compiler",
  "https://veyrai.world/ai-mock-interview",
  "https://veyrai.world/pricing",
];

async function testRoute(browser, url) {
  console.log(`\n======================================================`);
  console.log(`Testing Route: ${url}`);
  console.log(`======================================================`);
  
  const page = await browser.newPage();
  const consoleMessages = [];
  const pageErrors = [];
  const failedRequests = [];

  page.on("console", (msg) => {
    const text = msg.text();
    const type = msg.type();
    consoleMessages.push({ type, text, location: msg.location() });
    if (type === "error") {
      console.error(`  [CONSOLE ERROR] ${text}`);
    }
  });

  page.on("pageerror", (err) => {
    pageErrors.push({
      message: err.message,
      stack: err.stack,
      name: err.name,
    });
    console.error(`  [PAGE ERROR EXCEPTION] ${err.name}: ${err.message}`);
    console.error(`  Stack:\n${err.stack}`);
  });

  page.on("requestfailed", (request) => {
    failedRequests.push({
      url: request.url(),
      failure: request.failure()?.errorText,
    });
    console.warn(`  [REQUEST FAILED] ${request.url()} - ${request.failure()?.errorText}`);
  });

  try {
    const response = await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });
    console.log(`  HTTP Status: ${response?.status()}`);

    // Wait 3 seconds to let React hydration and asynchronous client components run
    await new Promise((r) => setTimeout(r, 3000));

    // Check DOM for application error banner
    const bodyText = await page.evaluate(() => document.body.innerText);
    const hasAppError = bodyText.includes("Application error: a client-side exception has occurred");
    
    if (hasAppError) {
      console.error(`  ❌ REPRODUCED CLIENT CRASH on ${url}!`);
      console.error(`  Body snippet:\n${bodyText.substring(0, 300)}`);
    } else {
      console.log(`  ✅ Page rendered without Next.js fatal error screen.`);
    }

    return {
      url,
      hasAppError,
      pageErrors,
      failedRequests,
      consoleErrors: consoleMessages.filter((m) => m.type === "error"),
    };
  } catch (err) {
    console.error(`  [NAVIGATION TIMEOUT/ERROR] ${err.message}`);
    return {
      url,
      navigationError: err.message,
      pageErrors,
      failedRequests,
    };
  } finally {
    await page.close();
  }
}

async function main() {
  console.log("Launching Chrome via puppeteer-core...");
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  });

  console.log("Testing production routes on https://veyrai.world...");
  const results = [];

  for (const url of ROUTES_TO_TEST) {
    const res = await testRoute(browser, url);
    results.push(res);
  }

  await browser.close();

  console.log("\n================ SUMMARY ================");
  results.forEach((r) => {
    console.log(`Route: ${r.url}`);
    console.log(`  Fatal Crash Screen: ${r.hasAppError ? "YES ❌" : "NO ✅"}`);
    console.log(`  Exceptions: ${r.pageErrors?.length || 0}`);
    console.log(`  Console Errors: ${r.consoleErrors?.length || 0}`);
    console.log(`  Failed Requests: ${r.failedRequests?.length || 0}`);
  });
}

main().catch(console.error);
