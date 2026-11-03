import puppeteer from "puppeteer-core";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-gpu"],
  });

  const page = await browser.newPage();
  
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.push({ type: "console.error", text: msg.text(), loc: msg.location() });
      console.error(`[CONSOLE ERROR]`, msg.text());
    }
  });

  page.on("pageerror", (err) => {
    errors.push({ type: "pageerror", message: err.message, stack: err.stack });
    console.error(`[PAGE ERROR]`, err.message);
  });

  console.log("1. Navigating to https://veyrai.world/ ...");
  await page.goto("https://veyrai.world/", { waitUntil: "domcontentloaded" });
  await new Promise((r) => setTimeout(r, 4000));

  console.log("Checking for errors on initial load...");
  let text = await page.evaluate(() => document.body.innerText);
  console.log("Contains app error:", text.includes("Application error: a client-side exception has occurred"));

  console.log("2. Clicking on navigation links client-side...");
  // Let's click on Jobs link
  try {
    const jobsLink = await page.$('a[href="/jobs"]');
    if (jobsLink) {
      console.log("Clicking /jobs link...");
      await jobsLink.click();
      await new Promise((r) => setTimeout(r, 4000));
      text = await page.evaluate(() => document.body.innerText);
      console.log("Current URL:", page.url());
      console.log("Jobs page contains app error:", text.includes("Application error: a client-side exception has occurred"));
    }
  } catch (e) {
    console.error("Click error:", e.message);
  }

  // Let's test going to an individual job
  try {
    const jobDetailLink = await page.$('a[href*="/jobs/"]');
    if (jobDetailLink) {
      console.log("Clicking individual job link...");
      await jobDetailLink.click();
      await new Promise((r) => setTimeout(r, 4000));
      text = await page.evaluate(() => document.body.innerText);
      console.log("Current URL:", page.url());
      console.log("Job detail page contains app error:", text.includes("Application error: a client-side exception has occurred"));
    }
  } catch (e) {
    console.error("Job click error:", e.message);
  }

  // Let's test Tools / Compiler
  try {
    await page.goto("https://veyrai.world/tools/online-python-compiler", { waitUntil: "domcontentloaded" });
    await new Promise((r) => setTimeout(r, 4000));
    text = await page.evaluate(() => document.body.innerText);
    console.log("Current URL:", page.url());
    console.log("Compiler page contains app error:", text.includes("Application error: a client-side exception has occurred"));
  } catch (e) {
    console.error("Tools error:", e.message);
  }

  // Let's test Login page
  try {
    await page.goto("https://veyrai.world/login", { waitUntil: "domcontentloaded" });
    await new Promise((r) => setTimeout(r, 4000));
    text = await page.evaluate(() => document.body.innerText);
    console.log("Current URL:", page.url());
    console.log("Login page contains app error:", text.includes("Application error: a client-side exception has occurred"));
  } catch (e) {
    console.error("Login error:", e.message);
  }

  console.log("\nTotal logged errors during full session:", errors.length);
  errors.forEach((e, i) => console.log(`[Error ${i+1}]`, e));

  await browser.close();
}

main().catch(console.error);
