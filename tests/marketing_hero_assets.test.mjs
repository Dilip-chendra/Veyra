import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const read = (relativePath) => fs.readFileSync(path.resolve(relativePath), "utf8");

test("Five supplied hero illustrations are optimized WebP assets and mapped to existing routes", async () => {
  const assets = [
    ["partners-resellers.webp", "src/app/partners/page.tsx", "Partner collaboration"],
    ["individual-practice-hub.webp", "src/app/ai-mock-interview/page.tsx", "Learner practicing"],
    ["ai-voice-interviews.webp", "src/app/voice-ai-interviewer/page.tsx", "Candidate speaking"],
    ["coding-system-design.webp", "src/app/coding-interview/page.tsx", "Engineer working"],
    ["online-compilers.webp", "src/app/tools/page.tsx", "Language-independent"],
  ];

  for (const [filename, routeFile, altText] of assets) {
    const assetPath = path.resolve(`public/images/marketing/${filename}`);
    assert.ok(fs.existsSync(assetPath), `${filename} must exist`);
    const bytes = fs.readFileSync(assetPath);
    assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
    assert.ok(bytes.length < 200 * 1024, `${filename} should remain lightweight`);

    const route = read(routeFile);
    assert.ok(route.includes(`/images/marketing/${filename}`), `${routeFile} must use ${filename}`);
    assert.ok(route.includes(altText), `${routeFile} must describe the visual accessibly`);
    const hasInlineDimensions = route.includes("width={") && route.includes("height={");
    const passesDimensionsToSharedLayout = route.includes("width: 1448") && route.includes("height: 1086");
    assert.ok(hasInlineDimensions || passesDimensionsToSharedLayout, `${routeFile} must reserve image dimensions`);

    const metadata = await sharp(bytes).metadata();
    assert.ok(metadata.width > 0 && metadata.height > 0, `${filename} must have valid dimensions`);
  }
});

test("Compiler hero keeps its centered layout and image before the working compiler cards", () => {
  const route = read("src/app/tools/page.tsx");
  assert.ok(route.includes("text-center max-w-3xl mx-auto"));
  assert.ok(route.includes("max-w-5xl"));
  assert.ok(route.indexOf("/images/marketing/online-compilers.webp") < route.indexOf("{/* Feature Badges Row */}"));
  assert.ok(route.indexOf("{/* Feature Badges Row */}") < route.indexOf("{/* 5 Compilers Grid */}"));
  assert.ok(!route.includes("grid grid-cols-1 lg:grid-cols-2"));
});
