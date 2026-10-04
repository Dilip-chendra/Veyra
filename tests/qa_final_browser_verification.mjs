// tests/qa_final_browser_verification.mjs
import puppeteer from 'puppeteer-core';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const APP_URL = 'http://localhost:3000';

async function main() {
  console.log('=== LAUNCHING CHROME FOR FINAL BROWSER QA ===');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  try {
    // 1. Login
    console.log('1. Logging in as dilip.madagari@gmail.com...');
    await page.goto(`${APP_URL}/login`, { waitUntil: 'networkidle2' });
    await page.type('input[type="email"]', 'dilip.madagari@gmail.com');
    await page.type('input[type="password"]', 'Password123!');
    await page.click('button[type="submit"]');

    await page.waitForFunction(() => window.location.pathname.includes('/dashboard'), { timeout: 10000 });
    console.log('2. Landed on Dashboard successfully!');

    // 2. Check Dashboard
    await page.screenshot({ path: 'tests/qa_final_dashboard.png' });
    console.log('📸 Dashboard screenshot saved: tests/qa_final_dashboard.png');

    // 3. Check Sessions
    console.log('3. Navigating to Sessions tab...');
    await page.goto(`${APP_URL}/sessions`, { waitUntil: 'networkidle2' });
    await page.screenshot({ path: 'tests/qa_final_sessions.png' });
    console.log('📸 Sessions screenshot saved: tests/qa_final_sessions.png');

    // 4. Check Configure Interview Session
    console.log('4. Navigating to /interviews/new...');
    await page.goto(`${APP_URL}/interviews/new`, { waitUntil: 'networkidle2' });
    await page.screenshot({ path: 'tests/qa_final_configure.png' });
    console.log('📸 Configure interview screenshot saved: tests/qa_final_configure.png');

    console.log('🎉 Browser verification finished cleanly!');
  } catch (err) {
    console.error('Browser QA error:', err);
  } finally {
    await browser.close();
  }
}

main();
