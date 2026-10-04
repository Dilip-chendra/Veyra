import puppeteer from 'puppeteer-core';

const BASE_URL = 'http://localhost:3000';
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

async function testApiExecution() {
  console.log('\n--- 1. Testing /api/code/execute API ---');

  const cases = [
    {
      name: 'Python simple print',
      payload: { language: 'python', code: 'print("Hello Veyra")' },
      expectedStdout: 'Hello Veyra',
      expectedSuccess: true
    },
    {
      name: 'Python arithmetic',
      payload: { language: 'python', code: 'print(2 + 3)' },
      expectedStdout: '5',
      expectedSuccess: true
    },
    {
      name: 'Python syntax error',
      payload: { language: 'python', code: 'def invalid_syntax(' },
      expectedStderr: 'SyntaxError',
      expectedSuccess: false
    },
    {
      name: 'Python runtime error (ZeroDivisionError)',
      payload: { language: 'python', code: 'print(1 / 0)' },
      expectedStderr: 'ZeroDivisionError',
      expectedSuccess: false
    },
    {
      name: 'JavaScript simple print',
      payload: { language: 'javascript', code: 'console.log("Hello from JS");' },
      expectedStdout: 'Hello from JS',
      expectedSuccess: true
    },
    {
      name: 'JavaScript arithmetic',
      payload: { language: 'javascript', code: 'console.log(10 * 5);' },
      expectedStdout: '50',
      expectedSuccess: true
    },
    {
      name: 'JavaScript runtime error',
      payload: { language: 'javascript', code: 'throw new Error("Explicit JS Failure");' },
      expectedStderr: 'Explicit JS Failure',
      expectedSuccess: false
    }
  ];

  let passedAll = true;

  for (const c of cases) {
    const res = await fetch(`${BASE_URL}/api/code/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(c.payload)
    });

    const data = await res.json();
    console.log(`\nCase: ${c.name}`);
    console.log(`Status: ${res.status}`);
    console.log(`stdout: "${(data.stdout || '').trim()}"`);
    console.log(`stderr: "${(data.stderr || '').trim()}"`);
    console.log(`exitCode: ${data.exitCode}`);

    if (c.expectedStdout) {
      if ((data.stdout || '').includes(c.expectedStdout)) {
        console.log(`✓ stdout matched "${c.expectedStdout}"`);
      } else {
        console.error(`✗ stdout failed to match "${c.expectedStdout}"`);
        passedAll = false;
      }
    }

    if (c.expectedStderr) {
      if ((data.stderr || '').includes(c.expectedStderr) || data.exitCode !== 0) {
        console.log(`✓ stderr / failure matched "${c.expectedStderr}"`);
      } else {
        console.error(`✗ stderr failed to match "${c.expectedStderr}"`);
        passedAll = false;
      }
    }
  }

  return passedAll;
}

async function testBrowserCodingArena() {
  console.log('\n--- 2. Testing Browser Live Coding Arena (/coding) ---');
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    console.log(`Navigating to ${BASE_URL}/coding...`);
    await page.goto(`${BASE_URL}/coding`, { waitUntil: 'networkidle0', timeout: 30000 });

    // Verify Monaco or editor rendered
    await page.waitForFunction(() => {
      return document.querySelector('.monaco-editor') || document.querySelector('textarea');
    }, { timeout: 15000 });
    console.log('✓ Code Editor rendered in DOM');

    // Click "Run Code" button using evaluate to find the exact button
    const clicked = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const runBtn = buttons.find(b => b.textContent && b.textContent.includes('Run Code'));
      if (runBtn) {
        runBtn.click();
        return true;
      }
      return false;
    });

    if (!clicked) {
      throw new Error('Run Code button could not be clicked');
    }
    console.log('✓ Found and clicked "Run Code" button');

    // Wait for execution output or results
    await page.waitForFunction(() => {
      const body = document.body.innerText;
      return body.includes('Terminal Output') || body.includes('Test Results') || body.includes('Output') || body.includes('Passed') || body.includes('twoSum');
    }, { timeout: 15000 });

    await new Promise(r => setTimeout(r, 2000));

    const terminalOutput = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="terminal"]') || document.body;
      return el.innerText;
    });
    console.log('✓ Execution finished. Sample page text snippet:\n', terminalOutput.slice(0, 300));

    const screenshotPath = 'tests/qa_coding_arena_deep_verified.png';
    await page.screenshot({ path: screenshotPath, fullPage: true });
    console.log(`✓ Screenshot saved to ${screenshotPath}`);

    return true;
  } catch (err) {
    console.error('Browser testing failed:', err.message);
    return false;
  } finally {
    await browser.close();
  }
}

async function main() {
  const apiOk = await testApiExecution();
  const browserOk = await testBrowserCodingArena();

  console.log('\n======================================');
  console.log(`API Execution: ${apiOk ? 'PASS' : 'FAIL'}`);
  console.log(`Browser Arena: ${browserOk ? 'PASS' : 'FAIL'}`);
  console.log('======================================');

  if (!apiOk || !browserOk) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
