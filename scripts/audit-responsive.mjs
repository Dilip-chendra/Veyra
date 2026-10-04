import puppeteer from "puppeteer-core";
import { SignJWT } from "jose";

const JWT_SECRET = new TextEncoder().encode(
  process.env.AUTH_SECRET || "veyra_jwt_auth_secret_key_production_grade_32_chars"
);

const VIEWPORTS = [
  { width: 390, height: 844, name: "iPhone 12/13/14 (390px)" },
  { width: 430, height: 932, name: "iPhone 14/15 Pro Max (430px)" },
  { width: 768, height: 1024, name: "iPad Portrait (768px)" },
  { width: 1024, height: 768, name: "iPad Landscape (1024px)" },
  { width: 1280, height: 800, name: "Laptop Small (1280px)" },
  { width: 1440, height: 900, name: "Desktop Medium (1440px)" },
  { width: 1920, height: 1080, name: "Desktop Large (1920px)" },
];

const ROUTES = [
  "/dashboard",
  "/sessions",
  "/coding",
  "/system-design",
  "/panel",
  "/progress",
  "/company",
  "/interviews/new",
];

async function runResponsiveAudit() {
  console.log("=== VEYRA RESPONSIVE & LAYOUT AUDIT ===");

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
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();

  // Set auth cookie
  await page.setCookie({
    name: "veyra_session",
    value: token,
    domain: "localhost",
    path: "/",
  });

  const results = [];

  for (const route of ROUTES) {
    console.log(`\nAuditing route: ${route}`);
    for (const vp of VIEWPORTS) {
      await page.setViewport({ width: vp.width, height: vp.height });
      try {
        await page.goto(`http://localhost:3000${route}`, { waitUntil: "networkidle2", timeout: 10000 });

        // Measure if there is any horizontal overflow
        const overflow = await page.evaluate(() => {
          const docWidth = document.documentElement.scrollWidth;
          const bodyWidth = document.body.scrollWidth;
          const winWidth = window.innerWidth;
          const hasHorizontalScroll = docWidth > winWidth || bodyWidth > winWidth;
          return {
            hasHorizontalScroll,
            scrollWidth: Math.max(docWidth, bodyWidth),
            windowWidth: winWidth,
            diff: Math.max(docWidth, bodyWidth) - winWidth,
          };
        });

        const status = overflow.hasHorizontalScroll ? `FAIL (+${overflow.diff}px overflow)` : "PASS";
        console.log(`  [${vp.name}]: ${status}`);
        results.push({ route, vp: vp.name, passed: !overflow.hasHorizontalScroll, diff: overflow.diff });
      } catch (err) {
        console.error(`  [${vp.name}]: ERROR (${err.message})`);
        results.push({ route, vp: vp.name, passed: false, error: err.message });
      }
    }
  }

  await browser.close();

  const failures = results.filter(r => !r.passed);
  console.log(`\n=== AUDIT COMPLETE: ${results.length - failures.length}/${results.length} PASSED ===`);
  if (failures.length > 0) {
    console.log("FAILURES DETECTED:");
    failures.forEach(f => console.log(`  - ${f.route} at ${f.vp}: ${f.diff ? `+${f.diff}px` : f.error}`));
  } else {
    console.log("ALL VIEWPORTS AND ROUTES PASSED WITH ZERO HORIZONTAL OVERFLOW!");
  }
}

runResponsiveAudit();
