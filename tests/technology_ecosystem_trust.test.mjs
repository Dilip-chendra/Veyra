/**
 * tests/technology_ecosystem_trust.test.mjs
 *
 * Automated verification suite for Veyrai's Premium Enterprise Technology
 * Ecosystem and Trust Section featuring Cartesia and Sarvam AI.
 *
 * Validates:
 * 1. Official logo asset files exist in public/ecosystem/ and are non-empty
 * 2. TechnologyEcosystemSection component hierarchy, typography, and provider cards
 * 3. Exact messaging and descriptions for Cartesia and Sarvam AI
 * 4. Distinct recognition: "Selected for the Cartesia Startup Program"
 * 5. Strict legal compliance: NO prohibited partner/investor/sponsor claims
 * 6. CompactTechnologyTrust component for in-app credibility
 * 7. Landing page, Footer, About page, and Dashboard page placements
 * 8. Candidate focus preservation: LiveRoom does not contain provider marketing logos
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("ECOSYSTEM ASSETS: Official logo assets exist in public/ecosystem/", () => {
  const cartesiaPath = path.join(ROOT, "public", "ecosystem", "cartesia.png");
  const sarvamPath = path.join(ROOT, "public", "ecosystem", "sarvam-ai.png");

  assert.ok(fs.existsSync(cartesiaPath), "public/ecosystem/cartesia.png must exist");
  assert.ok(fs.existsSync(sarvamPath), "public/ecosystem/sarvam-ai.png must exist");

  const cartesiaStats = fs.statSync(cartesiaPath);
  const sarvamStats = fs.statSync(sarvamPath);

  assert.ok(cartesiaStats.size > 1000, `Cartesia logo should be a valid file, got ${cartesiaStats.size} bytes`);
  assert.ok(sarvamStats.size > 1000, `Sarvam AI logo should be a valid file, got ${sarvamStats.size} bytes`);
});

test("ECOSYSTEM SECTION: Component content hierarchy & provider specifications", () => {
  const componentPath = path.join(ROOT, "src", "components", "landing", "TechnologyEcosystemSection.tsx");
  assert.ok(fs.existsSync(componentPath), "TechnologyEcosystemSection.tsx must exist");

  const content = fs.readFileSync(componentPath, "utf-8");

  // Eyebrow
  assert.match(
    content,
    /OUR\s+TECHNOLOGY\s+ECOSYSTEM/i,
    "Must feature exact eyebrow 'OUR TECHNOLOGY ECOSYSTEM'"
  );

  // Heading
  assert.match(
    content,
    /Powered\s+by\s+Leading\s+AI\s+Technologies/i,
    "Must feature heading 'Powered by Leading AI Technologies'"
  );

  // Description
  assert.match(
    content,
    /Veyrai\s+integrates\s+advanced\s+AI,\s+voice\s+and\s+language\s+technologies\s+to\s+deliver\s+intelligent\s+interview,\s+assessment\s+and\s+career\s+experiences\./i,
    "Must feature exact required description text"
  );

  // Cartesia Provider Card
  assert.ok(content.includes("Cartesia"), "Must include Cartesia provider");
  assert.match(
    content,
    /Voice\s+AI\s+infrastructure\s+supporting\s+Veyrai(?:'|&apos;)s\s+conversational\s+voice\s+experiences\./i,
    "Must feature exact required Cartesia description"
  );
  assert.match(
    content,
    /Selected\s+for\s+the\s+Cartesia\s+Startup\s+Program/i,
    "Must feature distinct Cartesia Startup Program recognition"
  );

  // Sarvam AI Provider Card
  assert.ok(content.includes("Sarvam AI"), "Must include Sarvam AI provider");
  assert.match(
    content,
    /AI\s+and\s+language\s+technologies\s+integrated\s+into\s+Veyrai(?:'|&apos;)s\s+platform\./i,
    "Must feature exact required Sarvam AI description"
  );

  // Logo sources referenced
  assert.ok(content.includes("/ecosystem/cartesia.png"), "Must reference /ecosystem/cartesia.png");
  assert.ok(content.includes("/ecosystem/sarvam-ai.png"), "Must reference /ecosystem/sarvam-ai.png");
});

test("LEGAL & BRAND COMPLIANCE: No prohibited sponsor/partner claims in ecosystem section", () => {
  const componentPath = path.join(ROOT, "src", "components", "landing", "TechnologyEcosystemSection.tsx");
  const content = fs.readFileSync(componentPath, "utf-8").toLowerCase();

  const prohibitedPhrases = [
    "official partner",
    "official corporate partner",
    "strategic partner",
    "backed by",
    "sponsored by",
    "trusted by",
  ];

  for (const phrase of prohibitedPhrases) {
    assert.equal(
      content.includes(phrase),
      false,
      `TechnologyEcosystemSection must NOT use prohibited phrase: "${phrase}"`
    );
  }

  // Permitted terminology confirmation
  assert.ok(
    content.includes("technology integration") || content.includes("powered by") || content.includes("integrates"),
    "Must use approved terminology (technology integration, powered by, integrates)"
  );
});

test("IN-APP TRUST: CompactTechnologyTrust component specification", () => {
  const trustPath = path.join(ROOT, "src", "components", "trust", "CompactTechnologyTrust.tsx");
  assert.ok(fs.existsSync(trustPath), "CompactTechnologyTrust.tsx must exist");

  const content = fs.readFileSync(trustPath, "utf-8");

  // Core trust statement
  assert.match(
    content,
    /Veyrai\s+integrates\s+advanced\s+AI\s+and\s+voice\s+technologies\s+from\s+leading\s+infrastructure\s+providers\./i,
    "Must feature exact trust statement: 'Veyrai integrates advanced AI and voice technologies from leading infrastructure providers.'"
  );

  // Startup badge support
  assert.ok(
    content.includes("Selected for the Cartesia Startup Program"),
    "CompactTechnologyTrust must support Cartesia Startup Program recognition"
  );

  // Logo references
  assert.ok(content.includes("/ecosystem/cartesia.png"), "Must reference Cartesia logo");
  assert.ok(content.includes("/ecosystem/sarvam-ai.png"), "Must reference Sarvam AI logo");

  // Legal compliance
  const lower = content.toLowerCase();
  assert.equal(lower.includes("official partner"), false, "Compact trust must NOT claim official partner");
  assert.equal(lower.includes("backed by"), false, "Compact trust must NOT claim backed by");
});

test("PLACEMENT INTEGRITY: Landing Page, Footer, About, and Dashboard integration", () => {
  // 1. Landing page
  const landingPath = path.join(ROOT, "src", "app", "page.tsx");
  const landingContent = fs.readFileSync(landingPath, "utf-8");
  assert.ok(
    landingContent.includes("TechnologyEcosystemSection"),
    "Landing page must import and render TechnologyEcosystemSection"
  );
  assert.ok(
    landingContent.includes("<TechnologyEcosystemSection />"),
    "Landing page must render <TechnologyEcosystemSection />"
  );

  // 2. Footer
  const footerPath = path.join(ROOT, "src", "components", "layout", "Footer.tsx");
  const footerContent = fs.readFileSync(footerPath, "utf-8");
  assert.ok(
    footerContent.includes("CompactTechnologyTrust"),
    "Footer must import and render CompactTechnologyTrust"
  );

  // 3. About page
  const aboutPath = path.join(ROOT, "src", "app", "about", "page.tsx");
  const aboutContent = fs.readFileSync(aboutPath, "utf-8");
  assert.ok(
    aboutContent.includes("CompactTechnologyTrust"),
    "About page must import and render CompactTechnologyTrust"
  );

  // 4. Dashboard page
  const dashboardPath = path.join(ROOT, "src", "app", "dashboard", "page.tsx");
  const dashboardContent = fs.readFileSync(dashboardPath, "utf-8");
  assert.ok(
    dashboardContent.includes("CompactTechnologyTrust"),
    "Dashboard page must import and render CompactTechnologyTrust"
  );
});

test("INTERVIEW FOCUS PRESERVATION: LiveRoom does not contain provider marketing logos", () => {
  const liveRoomPath = path.join(ROOT, "src", "components", "interview", "LiveRoom.tsx");
  const liveRoomContent = fs.readFileSync(liveRoomPath, "utf-8");

  assert.equal(
    liveRoomContent.includes("TechnologyEcosystemSection"),
    false,
    "LiveRoom must NOT include TechnologyEcosystemSection"
  );
  assert.equal(
    liveRoomContent.includes("/ecosystem/cartesia.png"),
    false,
    "LiveRoom must NOT display Cartesia marketing logo"
  );
  assert.equal(
    liveRoomContent.includes("/ecosystem/sarvam-ai.png"),
    false,
    "LiveRoom must NOT display Sarvam AI marketing logo"
  );
});
