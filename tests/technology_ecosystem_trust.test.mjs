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
  for (const fname of [
    "cartesia.png",
    "sarvam-ai.png",
    "backblaze.png",
    "livekit.png",
    "mongodb.png",
    "mongodb-dark.png",
    "yandex-cloud.png",
  ]) {
    const fpath = path.join(ROOT, "public", "ecosystem", fname);
    assert.ok(fs.existsSync(fpath), `public/ecosystem/${fname} must exist`);
    const stats = fs.statSync(fpath);
    assert.ok(stats.size > 1000, `${fname} should be a valid file, got ${stats.size} bytes`);
  }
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
    /StartupProgramSupporters/,
    "TechnologyEcosystemSection must render StartupProgramSupporters for Cartesia & Backblaze startup program recognition"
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

test("IN-APP TRUST: CompactTechnologyTrust & StartupProgramSupporters specification", () => {
  const trustPath = path.join(ROOT, "src", "components", "trust", "CompactTechnologyTrust.tsx");
  assert.ok(fs.existsSync(trustPath), "CompactTechnologyTrust.tsx must exist");
  const supportersPath = path.join(ROOT, "src", "components", "trust", "StartupProgramSupporters.tsx");
  assert.ok(fs.existsSync(supportersPath), "StartupProgramSupporters.tsx must exist");

  const content = fs.readFileSync(trustPath, "utf-8");
  const supportersContent = fs.readFileSync(supportersPath, "utf-8");

  // Core trust statement
  assert.match(
    content,
    /Veyrai\s+integrates\s+advanced\s+AI\s+and\s+voice\s+technologies\s+from\s+leading\s+infrastructure\s+providers\./i,
    "Must feature exact trust statement: 'Veyrai integrates advanced AI and voice technologies from leading infrastructure providers.'"
  );

  // Global Startup Program Supporters component verification
  assert.ok(
    content.includes("StartupProgramSupporters"),
    "CompactTechnologyTrust must delegate supporter recognition to StartupProgramSupporters"
  );
  assert.ok(
    supportersContent.includes("Supported by"),
    "StartupProgramSupporters must display 'Supported by'"
  );
  assert.equal(
    supportersContent.toLowerCase().includes("supported through global startup programs"),
    false,
    "Old heading 'Supported through Global Startup Programs' must be removed"
  );
  assert.ok(supportersContent.includes("LiveKit"), "Must display LiveKit");
  assert.ok(supportersContent.includes("MongoDB"), "Must display MongoDB");
  assert.ok(supportersContent.includes("Yandex Cloud"), "Must display Yandex Cloud");
  assert.ok(supportersContent.includes("Cartesia"), "Must display Cartesia");
  assert.ok(supportersContent.includes("Startup Program"), "Must display Cartesia Startup Program");
  assert.ok(supportersContent.includes("Backblaze"), "Must display Backblaze");
  assert.ok(
    supportersContent.includes("Flamethrower Startup Program"),
    "Must display Backblaze Flamethrower Startup Program"
  );
  assert.ok(supportersContent.includes("/ecosystem/livekit.png"), "Must reference local LiveKit logo");
  assert.ok(supportersContent.includes("/ecosystem/mongodb.png"), "Must reference local MongoDB light logo");
  assert.ok(supportersContent.includes("/ecosystem/mongodb-dark.png"), "Must reference local MongoDB dark logo");
  assert.ok(supportersContent.includes("/ecosystem/yandex-cloud.png"), "Must reference local Yandex Cloud logo");
  assert.ok(supportersContent.includes("/ecosystem/cartesia.png"), "Must reference local Cartesia logo");
  assert.ok(supportersContent.includes("/ecosystem/backblaze.png"), "Must reference local Backblaze logo");
  assert.ok(supportersContent.includes("https://cartesia.ai"), "Must link to Cartesia official site");
  assert.ok(supportersContent.includes("https://www.backblaze.com"), "Must link to Backblaze official site");
  assert.ok(supportersContent.includes("https://livekit.io"), "Must link to LiveKit official site");
  assert.ok(supportersContent.includes("https://www.mongodb.com"), "Must link to MongoDB official site");
  assert.ok(supportersContent.includes("https://yandex.cloud"), "Must link to Yandex Cloud official site");

  // Strict financial confidentiality & legal compliance
  const lower = (content + "\n" + supportersContent).toLowerCase();
  for (const forbidden of [
    "official partner",
    "strategic partner",
    "investor",
    "backed by",
    "endorsed",
    "endorser",
    "sponsored by",
    "credits",
    "$299",
    "$598",
  ]) {
    assert.equal(lower.includes(forbidden), false, `Supporters component must NOT contain '${forbidden}'`);
  }
  assert.equal(/[$₹]\s*\d/.test(supportersContent), false, "StartupProgramSupporters must NOT expose financial amounts");

  // Logo references in CompactTechnologyTrust
  assert.ok(content.includes("/ecosystem/cartesia.png"), "Must reference Cartesia logo");
  assert.ok(content.includes("/ecosystem/sarvam-ai.png"), "Must reference Sarvam AI logo");
});

test("BOUNDARY CHECK: Infrastructure/supporter brands must not appear in AI Voice or LLM provider registry", () => {
  const registrySrc = fs.readFileSync(path.join(ROOT, "src", "lib", "ai", "providerRegistry.ts"), "utf-8").toLowerCase();
  for (const excluded of ["backblaze", "livekit", "mongodb", "yandex"]) {
    assert.equal(registrySrc.includes(excluded), false, `${excluded} must NOT be registered as an AI/voice/LLM provider`);
  }
});

test("PLACEMENT INTEGRITY: Landing Hero, Ecosystem, Footer, About, Dashboard, and Auth integration", () => {
  // 1. Landing page & Hero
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

  const heroContent = fs.readFileSync(path.join(ROOT, "src", "components", "landing", "HeroExperience.tsx"), "utf-8");
  assert.ok(heroContent.includes("StartupProgramSupporters"), "HeroExperience must render StartupProgramSupporters");

  // 2. Footer
  const footerPath = path.join(ROOT, "src", "components", "layout", "Footer.tsx");
  const footerContent = fs.readFileSync(footerPath, "utf-8");
  assert.ok(
    footerContent.includes("CompactTechnologyTrust") && footerContent.includes("StartupProgramSupporters"),
    "Footer must import and render CompactTechnologyTrust and StartupProgramSupporters"
  );

  // 3. About page
  const aboutPath = path.join(ROOT, "src", "app", "about", "page.tsx");
  const aboutContent = fs.readFileSync(aboutPath, "utf-8");
  assert.ok(
    aboutContent.includes("CompactTechnologyTrust") && aboutContent.includes("StartupProgramSupporters"),
    "About page must import and render CompactTechnologyTrust and StartupProgramSupporters"
  );

  // 4. Dashboard page
  const dashboardPath = path.join(ROOT, "src", "app", "dashboard", "page.tsx");
  const dashboardContent = fs.readFileSync(dashboardPath, "utf-8");
  assert.ok(
    dashboardContent.includes("CompactTechnologyTrust") && dashboardContent.includes("StartupProgramSupporters"),
    "Dashboard page must import and render CompactTechnologyTrust and StartupProgramSupporters"
  );

  // 5. Auth pages
  for (const authFile of ["src/app/login/page.tsx", "src/app/signup/page.tsx"]) {
    const authContent = fs.readFileSync(path.join(ROOT, authFile), "utf-8");
    assert.ok(authContent.includes("StartupProgramSupporters"), `${authFile} must render StartupProgramSupporters`);
  }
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

test("SOLUTION HERO ASSETS: Four optimized WebP visuals map cleanly to the four solution routes", () => {
  const routes = [
    ["src/app/solutions/education/page.tsx", "public/images/solutions/universities.webp", "/images/solutions/universities.webp"],
    ["src/app/solutions/training/page.tsx", "public/images/solutions/coaching-academies.webp", "/images/solutions/coaching-academies.webp"],
    ["src/app/solutions/recruitment/page.tsx", "public/images/solutions/recruitment-staffing.webp", "/images/solutions/recruitment-staffing.webp"],
    ["src/app/solutions/enterprise/page.tsx", "public/images/solutions/enterprise-engineering.webp", "/images/solutions/enterprise-engineering.webp"],
  ];
  for (const [pageRel, imgRel, publicUrl] of routes) {
    assert.ok(fs.existsSync(path.join(ROOT, imgRel)), `${imgRel} must exist`);
    const src = fs.readFileSync(path.join(ROOT, pageRel), "utf-8");
    assert.ok(src.includes(publicUrl), `${pageRel} must reference ${publicUrl}`);
  }
  const layoutSrc = fs.readFileSync(path.join(ROOT, "src/components/marketing/CommercialPageLayout.tsx"), "utf-8");
  assert.ok(layoutSrc.includes("heroVisual"), "CommercialPageLayout must support heroVisual");
  assert.ok(layoutSrc.includes("motion-reduce:"), "Hero visual animation must support prefers-reduced-motion");
  assert.equal(layoutSrc.includes("Sub-200ms Turn Response"), false, "CommercialPageLayout must not present unverified Sub-200ms Turn Response SLA");
});

test("SUPPORTED BY CENTERING & LANDING MILESTONE PROTECTION: Immutable traction config and centered placement", () => {
  const configPath = path.join(ROOT, "src/lib/config/publicTractionMilestones.ts");
  assert.ok(fs.existsSync(configPath), "publicTractionMilestones.ts must exist");
  const cfg = fs.readFileSync(configPath, "utf-8");
  assert.ok(cfg.includes('display: "700+"') && cfg.includes('display: "140+"'), "Must preserve verified DB floor milestones");
  assert.ok(cfg.includes('registrations: "1,000+"') && cfg.includes('interviews: "800+"'), "Must configure unverified figures strictly as growth targets");

  const socialSrc = fs.readFileSync(path.join(ROOT, "src/components/landing/SocialProofSection.tsx"), "utf-8");
  assert.ok(socialSrc.includes("PUBLIC_TRACTION_MILESTONES"), "SocialProofSection must read from immutable PUBLIC_TRACTION_MILESTONES");
  assert.equal(/fetch\(["']\/api/.test(socialSrc), false, "SocialProofSection must never overwrite milestones from live DB API queries");

  const heroSrc = fs.readFileSync(path.join(ROOT, "src/components/landing/HeroExperience.tsx"), "utf-8");
  assert.ok(heroSrc.includes('flex justify-center w-full') && heroSrc.includes("StartupProgramSupporters"), "HeroExperience Supported by section must be centered");

  const suppSrc = fs.readFileSync(path.join(ROOT, "src/components/trust/StartupProgramSupporters.tsx"), "utf-8");
  assert.ok(suppSrc.includes("veyrai-supporters-container") && suppSrc.includes("flex flex-col items-center justify-center"), "Supporter cards must center logo above name in responsive container grid");
  assert.equal(suppSrc.includes("Technology &amp; Startup Support Programs"), false, "Must display only the 'Supported by' heading without redundant descriptions");
});
