import puppeteer from "puppeteer-core";
import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "public", "brand", "linkedin");

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

// Find Chrome or Edge executable
const edgePath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const executablePath = fs.existsSync(edgePath) ? edgePath : chromePath;

console.log("Using browser executable:", executablePath);

const V_SVG_CONTENT = `
<svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="vLeftGrad" x1="15%" y1="0%" x2="65%" y2="100%">
      <stop offset="0%" stop-color="#9EB4FD" />
      <stop offset="45%" stop-color="#8296F8" />
      <stop offset="100%" stop-color="#6072DE" />
    </linearGradient>
    <linearGradient id="vRightGrad" x1="80%" y1="0%" x2="20%" y2="100%">
      <stop offset="0%" stop-color="#B2ABFB" />
      <stop offset="45%" stop-color="#9488EE" />
      <stop offset="100%" stop-color="#6F5FD4" />
    </linearGradient>
    <linearGradient id="vFoldGrad" x1="10%" y1="0%" x2="90%" y2="100%">
      <stop offset="0%" stop-color="#4B539A" />
      <stop offset="100%" stop-color="#2D3367" />
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="6" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>
  <path
    d="M 16 22
       C 13 25 12 30 14 36
       C 18 48 27 68 37 83
       C 41 89 45 92 49 91
       C 53 90 56 86 55.5 80
       C 55 74 51.5 67 47 61
       C 40 51 31 35 26 23
       C 24 19 19 19 16 22 Z"
    fill="url(#vLeftGrad)"
  />
  <path
    d="M 39 84
       C 43 90 46.5 92.5 49.5 91
       C 52.5 89.5 56 85 55.5 80
       C 55 74 51.5 67 47 61
       C 44 67 41 76 39 84 Z"
    fill="url(#vFoldGrad)"
  />
  <rect
    x="57"
    y="17"
    width="17.5"
    height="45"
    rx="8.75"
    transform="rotate(20 65.75 39.5)"
    fill="url(#vRightGrad)"
  />
</svg>
`;

async function renderAssets() {
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();

  // 1. Logo - Dark Obsidian (800x800)
  console.log("Generating Logo Dark (800x800)...");
  await page.setViewport({ width: 800, height: 800, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: 800px;
            height: 800px;
            background: #06070d;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            overflow: hidden;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          }
          .glow-bg {
            position: absolute;
            width: 500px;
            height: 500px;
            background: radial-gradient(circle, rgba(130, 150, 248, 0.18) 0%, rgba(111, 95, 212, 0.08) 50%, transparent 70%);
            border-radius: 50%;
            filter: blur(40px);
          }
          .ring {
            position: absolute;
            width: 620px;
            height: 620px;
            border-radius: 50%;
            border: 1px solid rgba(255, 255, 255, 0.05);
            background: radial-gradient(circle, rgba(255,255,255,0.02) 0%, transparent 80%);
          }
          .icon-wrap {
            position: relative;
            width: 440px;
            height: 440px;
            z-index: 10;
            filter: drop-shadow(0 20px 40px rgba(96, 114, 222, 0.35));
          }
        </style>
      </head>
      <body>
        <div class="ring"></div>
        <div class="glow-bg"></div>
        <div class="icon-wrap">${V_SVG_CONTENT}</div>
      </body>
    </html>
  `);
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_logo_dark.png"),
    type: "png",
  });

  // 2. Logo - Clean White / Light (800x800)
  console.log("Generating Logo Light (800x800)...");
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: 800px;
            height: 800px;
            background: #ffffff;
            display: flex;
            align-items: center;
            justify-content: center;
            position: relative;
            overflow: hidden;
          }
          .icon-wrap {
            width: 460px;
            height: 460px;
            filter: drop-shadow(0 16px 32px rgba(96, 114, 222, 0.25));
          }
        </style>
      </head>
      <body>
        <div class="icon-wrap">${V_SVG_CONTENT}</div>
      </body>
    </html>
  `);
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_logo_light.png"),
    type: "png",
  });

  // 3. Logo - Transparent (800x800)
  console.log("Generating Logo Transparent (800x800)...");
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: 800px;
            height: 800px;
            background: transparent;
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .icon-wrap {
            width: 460px;
            height: 460px;
            filter: drop-shadow(0 16px 36px rgba(96, 114, 222, 0.3));
          }
        </style>
      </head>
      <body>
        <div class="icon-wrap">${V_SVG_CONTENT}</div>
      </body>
    </html>
  `);
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_logo_transparent.png"),
    type: "png",
    omitBackground: true,
  });

  // 4. Banner - Official Executive 1128x191 (Standard LinkedIn Company Banner)
  console.log("Generating Official Banner 1128x191...");
  await page.setViewport({ width: 1128, height: 191, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap');
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: 1128px;
            height: 191px;
            background: #06070d;
            position: relative;
            overflow: hidden;
            font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
            color: #ffffff;
            display: flex;
            align-items: center;
          }
          /* Background Grid & Aurora Glow */
          .grid-bg {
            position: absolute;
            inset: 0;
            background-image: 
              linear-gradient(to right, rgba(255, 255, 255, 0.03) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
            background-size: 32px 32px;
          }
          .glow-left {
            position: absolute;
            left: -100px;
            top: -100px;
            width: 400px;
            height: 400px;
            background: radial-gradient(circle, rgba(130, 150, 248, 0.22) 0%, transparent 70%);
            filter: blur(50px);
          }
          .glow-right {
            position: absolute;
            right: 0px;
            top: -50px;
            width: 500px;
            height: 300px;
            background: radial-gradient(circle, rgba(158, 180, 253, 0.2) 0%, rgba(111, 95, 212, 0.12) 40%, transparent 70%);
            filter: blur(40px);
          }
          /* Audio Waves Graphic */
          .wave-container {
            position: absolute;
            right: 40px;
            top: 50%;
            transform: translateY(-50%);
            display: flex;
            align-items: center;
            gap: 4px;
            opacity: 0.35;
          }
          .wave-bar {
            width: 3px;
            background: linear-gradient(to top, #6072DE, #9EB4FD);
            border-radius: 2px;
          }
          /* Safe Area Content (Shifted center/right to avoid overlapping the bottom-left profile picture on LinkedIn) */
          .content-wrap {
            position: relative;
            z-index: 10;
            margin-left: 240px; /* Safe margin for avatar cutout */
            display: flex;
            flex-direction: column;
            gap: 6px;
          }
          .top-row {
            display: flex;
            align-items: center;
            gap: 14px;
          }
          .brand-lockup {
            display: flex;
            align-items: center;
            gap: 10px;
          }
          .v-mark {
            width: 36px;
            height: 36px;
            filter: drop-shadow(0 4px 12px rgba(130, 150, 248, 0.5));
          }
          .brand-name {
            font-size: 28px;
            font-weight: 900;
            letter-spacing: -0.04em;
            color: #ffffff;
            display: flex;
            align-items: baseline;
          }
          .dot {
            width: 6px;
            height: 6px;
            background: #8194F8;
            border-radius: 50%;
            margin-left: 3px;
            box-shadow: 0 0 10px rgba(129, 148, 248, 0.8);
          }
          .badge {
            font-size: 11px;
            font-weight: 700;
            letter-spacing: 0.08em;
            text-transform: uppercase;
            padding: 4px 10px;
            border-radius: 20px;
            background: rgba(130, 150, 248, 0.12);
            border: 1px solid rgba(130, 150, 248, 0.3);
            color: #C5D1FD;
          }
          .tagline {
            font-size: 15px;
            font-weight: 600;
            color: #E2E8F0;
            letter-spacing: -0.01em;
          }
          .subtext {
            font-size: 11px;
            font-weight: 500;
            color: #94A3B8;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .domain-tag {
            font-family: monospace;
            font-weight: 600;
            color: #8194F8;
            background: rgba(129, 148, 248, 0.1);
            padding: 2px 7px;
            border-radius: 6px;
            border: 1px solid rgba(129, 148, 248, 0.2);
          }
          .separator {
            color: #475569;
          }
        </style>
      </head>
      <body>
        <div class="grid-bg"></div>
        <div class="glow-left"></div>
        <div class="glow-right"></div>

        <!-- Ambient Waveform Graphic -->
        <div class="wave-container">
          <div class="wave-bar" style="height: 18px;"></div>
          <div class="wave-bar" style="height: 34px;"></div>
          <div class="wave-bar" style="height: 52px;"></div>
          <div class="wave-bar" style="height: 78px;"></div>
          <div class="wave-bar" style="height: 96px;"></div>
          <div class="wave-bar" style="height: 120px;"></div>
          <div class="wave-bar" style="height: 85px;"></div>
          <div class="wave-bar" style="height: 135px;"></div>
          <div class="wave-bar" style="height: 100px;"></div>
          <div class="wave-bar" style="height: 60px;"></div>
          <div class="wave-bar" style="height: 110px;"></div>
          <div class="wave-bar" style="height: 140px;"></div>
          <div class="wave-bar" style="height: 90px;"></div>
          <div class="wave-bar" style="height: 45px;"></div>
          <div class="wave-bar" style="height: 20px;"></div>
        </div>

        <div class="content-wrap">
          <div class="top-row">
            <div class="brand-lockup">
              <div class="v-mark">${V_SVG_CONTENT}</div>
              <div class="brand-name">VEYRA<span class="dot"></span></div>
            </div>
            <div class="badge">The AI Human Interviewer</div>
          </div>
          <div class="tagline">
            Autonomous Voice Turn-Taking • Multi-Turn Memory • Live Code Execution
          </div>
          <div class="subtext">
            <span>Adaptive Technical &amp; Behavioral Assessment</span>
            <span class="separator">•</span>
            <span>Zero Fake Feedback</span>
            <span class="separator">•</span>
            <span class="domain-tag">veyrai.world</span>
          </div>
        </div>
      </body>
    </html>
  `);
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_banner_official_1128x191.png"),
    type: "png",
  });

  // 5. Banner - Official 2x Retina (2256x382)
  console.log("Generating Official Banner Retina 2256x382...");
  await page.setViewport({ width: 1128, height: 191, deviceScaleFactor: 2 });
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_banner_official_2256x382.png"),
    type: "png",
  });

  // 6. Banner - Centered Editorial Edition (1128x191)
  console.log("Generating Editorial Banner 1128x191...");
  await page.setViewport({ width: 1128, height: 191, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap');
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: 1128px;
            height: 191px;
            background: #040509;
            position: relative;
            overflow: hidden;
            font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: flex-end;
            padding-right: 80px;
          }
          .glow-orb {
            position: absolute;
            left: 280px;
            top: -60px;
            width: 450px;
            height: 300px;
            background: radial-gradient(circle, rgba(130, 150, 248, 0.25) 0%, rgba(96, 114, 222, 0.1) 50%, transparent 70%);
            filter: blur(45px);
          }
          .wave-lines {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            height: 100%;
            opacity: 0.15;
            background: repeating-linear-gradient(
              45deg,
              transparent,
              transparent 10px,
              rgba(158, 180, 253, 0.2) 10px,
              rgba(158, 180, 253, 0.2) 11px
            );
          }
          .text-col {
            position: relative;
            z-index: 10;
            text-align: right;
            display: flex;
            flex-direction: column;
            gap: 6px;
          }
          .brand-title {
            font-size: 32px;
            font-weight: 900;
            letter-spacing: -0.04em;
            color: #ffffff;
            display: flex;
            align-items: center;
            justify-content: flex-end;
            gap: 12px;
          }
          .icon-s {
            width: 38px;
            height: 38px;
          }
          .subtitle {
            font-size: 15px;
            font-weight: 600;
            color: #C5D1FD;
            letter-spacing: -0.01em;
          }
          .metrics {
            font-size: 11px;
            font-weight: 500;
            color: #94A3B8;
            letter-spacing: 0.04em;
            text-transform: uppercase;
          }
        </style>
      </head>
      <body>
        <div class="wave-lines"></div>
        <div class="glow-orb"></div>

        <div class="text-col">
          <div class="brand-title">
            <div class="icon-s">${V_SVG_CONTENT}</div>
            <span>VEYRA AI</span>
          </div>
          <div class="subtitle">The Autonomous AI Human Interviewer</div>
          <div class="metrics">Realistic Turn-Taking • Live Code Verification • veyrai.world</div>
        </div>
      </body>
    </html>
  `);
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_banner_minimal_1128x191.png"),
    type: "png",
  });

  // 7. Banner - Editorial 2x Retina (2256x382)
  await page.setViewport({ width: 1128, height: 191, deviceScaleFactor: 2 });
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_banner_minimal_2256x382.png"),
    type: "png",
  });

  // 8. Banner - Artistic Neon Wave Composite (1128x191)
  console.log("Generating Artistic Wave Composite Banner 1128x191...");
  const bgImgPath = path.join(OUT_DIR, "veyra_linkedin_cover_artistic.jpg");
  let bgBase64 = "";
  if (fs.existsSync(bgImgPath)) {
    bgBase64 = "data:image/jpeg;base64," + fs.readFileSync(bgImgPath).toString("base64");
  }

  await page.setViewport({ width: 1128, height: 191, deviceScaleFactor: 1 });
  await page.setContent(`
    <!DOCTYPE html>
    <html>
      <head>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&display=swap');
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            width: 1128px;
            height: 191px;
            background: #06070d;
            position: relative;
            overflow: hidden;
            font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
            color: #ffffff;
            display: flex;
            align-items: center;
          }
          .artistic-bg {
            position: absolute;
            inset: 0;
            background: url('${bgBase64}') no-repeat center center;
            background-size: cover;
            filter: brightness(0.9) contrast(1.05);
          }
          .gradient-overlay {
            position: absolute;
            inset: 0;
            background: linear-gradient(90deg, rgba(6,7,13,0.92) 0%, rgba(6,7,13,0.7) 35%, rgba(6,7,13,0.3) 70%, rgba(6,7,13,0.85) 100%);
          }
          .content-wrap {
            position: relative;
            z-index: 10;
            margin-left: 240px; /* Safe padding for avatar cutout */
            display: flex;
            flex-direction: column;
            gap: 5px;
          }
          .brand-row {
            display: flex;
            align-items: center;
            gap: 12px;
          }
          .v-mark {
            width: 34px;
            height: 34px;
            filter: drop-shadow(0 4px 14px rgba(130, 150, 248, 0.6));
          }
          .brand-name {
            font-size: 27px;
            font-weight: 900;
            letter-spacing: -0.04em;
            color: #ffffff;
            display: flex;
            align-items: baseline;
          }
          .dot {
            width: 6px;
            height: 6px;
            background: #8194F8;
            border-radius: 50%;
            margin-left: 3px;
            box-shadow: 0 0 10px rgba(129, 148, 248, 0.9);
          }
          .pill {
            font-size: 10px;
            font-weight: 800;
            letter-spacing: 0.1em;
            text-transform: uppercase;
            padding: 3px 9px;
            border-radius: 12px;
            background: rgba(130, 150, 248, 0.15);
            border: 1px solid rgba(130, 150, 248, 0.35);
            color: #C5D1FD;
          }
          .tagline {
            font-size: 14px;
            font-weight: 600;
            color: #F1F5F9;
          }
          .features {
            font-size: 11px;
            font-weight: 500;
            color: #94A3B8;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .domain-badge {
            font-family: monospace;
            font-weight: 600;
            color: #8194F8;
            background: rgba(6, 7, 13, 0.6);
            padding: 1px 6px;
            border-radius: 4px;
            border: 1px solid rgba(129, 148, 248, 0.3);
          }
        </style>
      </head>
      <body>
        <div class="artistic-bg"></div>
        <div class="gradient-overlay"></div>

        <div class="content-wrap">
          <div class="brand-row">
            <div class="v-mark">${V_SVG_CONTENT}</div>
            <div class="brand-name">VEYRA<span class="dot"></span></div>
            <div class="pill">The AI Human Interviewer</div>
          </div>
          <div class="tagline">
            Autonomous Voice Turn-Taking • Multi-Turn Memory • Live Code Execution
          </div>
          <div class="features">
            <span>Adaptive Candidate Evaluation</span>
            <span>•</span>
            <span>Zero Fake Feedback</span>
            <span>•</span>
            <span class="domain-badge">https://veyrai.world</span>
          </div>
        </div>
      </body>
    </html>
  `);
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_banner_artistic_1128x191.png"),
    type: "png",
  });

  // 9. Banner - Artistic 2x Retina (2256x382)
  console.log("Generating Artistic Wave Composite Banner Retina 2256x382...");
  await page.setViewport({ width: 1128, height: 191, deviceScaleFactor: 2 });
  await page.screenshot({
    path: path.join(OUT_DIR, "veyra_linkedin_banner_artistic_2256x382.png"),
    type: "png",
  });

  await browser.close();
  console.log("All LinkedIn brand assets generated successfully in:", OUT_DIR);
}

renderAssets().catch((err) => {
  console.error("Asset generation error:", err);
  process.exit(1);
});
