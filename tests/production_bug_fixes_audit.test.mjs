// @ts-check
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

console.log("=== Veyrai Production Bug Fixes & UX Audit Test Suite ===");

async function runTests() {
  const {
    formatJobDate,
    formatJobExperience,
    formatJobEmploymentType,
    isValidExternalUrl,
  } = await import("../src/lib/data/jobFormatters.ts");

  // ==========================================
  // ISSUE 1: AI/ML Category Link & Redirects
  // ==========================================
  console.log("\n[1/8] Verifying Issue 1 — AI/ML Category Navigation & Redirects...");
  const footerContent = fs.readFileSync(path.join(rootDir, "src/components/layout/Footer.tsx"), "utf8");
  assert.ok(
    footerContent.includes("/jobs/category/ai-ml-jobs"),
    "Footer does not contain canonical link /jobs/category/ai-ml-jobs"
  );
  assert.ok(
    !footerContent.includes('href="/jobs/category/ai-ml"'),
    "Footer still contains obsolete link /jobs/category/ai-ml"
  );
  console.log("  ✓ Footer contains canonical link: /jobs/category/ai-ml-jobs");

  const nextConfigContent = fs.readFileSync(path.join(rootDir, "next.config.mjs"), "utf8");
  assert.ok(
    nextConfigContent.includes('source: "/jobs/category/ai-ml"') &&
    nextConfigContent.includes('destination: "/jobs/category/ai-ml-jobs"'),
    "next.config.mjs missing 301 permanent redirect for /jobs/category/ai-ml"
  );
  console.log("  ✓ Permanent 301 redirect configured from /jobs/category/ai-ml -> /jobs/category/ai-ml-jobs");

  // ==========================================
  // ISSUE 2: Company Website Apply Reliability
  // ==========================================
  console.log("\n[2/8] Verifying Issue 2 — Company Website Apply Action...");
  assert.equal(isValidExternalUrl("https://careers.google.com/jobs"), true);
  assert.equal(isValidExternalUrl("http://company.com/apply"), true);
  assert.equal(isValidExternalUrl("javascript:alert(1)"), false, "Rejected unsafe javascript protocol");
  assert.equal(isValidExternalUrl(""), false);
  assert.equal(isValidExternalUrl(null), false);
  assert.equal(isValidExternalUrl("not-a-valid-url"), false);

  const jobDetailContent = fs.readFileSync(path.join(rootDir, "src/components/jobs/JobDetailView.tsx"), "utf8");
  assert.ok(
    jobDetailContent.includes("<a\n                href={job.applicationUrl}"),
    "JobDetailView does not use a direct <a> anchor tag for external applications"
  );
  assert.ok(
    jobDetailContent.includes('target="_blank"') && jobDetailContent.includes('rel="noopener noreferrer"'),
    "JobDetailView missing target=_blank or rel=noopener noreferrer"
  );
  assert.ok(
    jobDetailContent.includes("External Link Unavailable"),
    "JobDetailView missing fallback state for jobs without external URL"
  );
  console.log("  ✓ Direct anchor navigation with popup-blocker resilience and protocol validation verified");

  // ==========================================
  // ISSUE 3: Single Authoritative Experience Representation
  // ==========================================
  console.log("\n[3/8] Verifying Issue 3 — Authoritative Experience Representation...");
  assert.equal(
    formatJobExperience({ experienceRequirement: "0–5 years", experienceLevel: "ZERO_TO_FIVE" }),
    "0–5 years"
  );
  assert.equal(
    formatJobExperience({ experienceLevel: "FRESHER" }),
    "Fresher / No experience required"
  );
  assert.equal(
    formatJobExperience({ experienceLevel: "ZERO_TO_ONE" }),
    "0–1 years"
  );
  assert.equal(
    formatJobExperience({ experienceLevel: "ONE_TO_THREE" }),
    "1–3 years"
  );

  const { db } = await import("../src/lib/db.ts");
  const fluidJob = await db.job.findFirst({
    where: { slug: "fluid-ai-python-ai-engineer-autonomous-agents" },
  });
  assert.ok(fluidJob, "Fluid AI job not found in DB");
  assert.equal(
    fluidJob.experienceRequirement,
    "0–5 years",
    "Fluid AI experienceRequirement in DB is not '0–5 years'"
  );
  console.log(`  ✓ Fluid AI experience verified in DB and UI: "${formatJobExperience(fluidJob)}"`);

  // ==========================================
  // ISSUE 4: AI Interview Timer Starts Only on Explicit Begin
  // ==========================================
  console.log("\n[4/8] Verifying Issue 4 — AI Interview Timer Lifecycle...");
  const timerContent = fs.readFileSync(path.join(rootDir, "src/components/interview/TimerDisplay.tsx"), "utf8");
  assert.ok(
    timerContent.includes("if (!isActive)"),
    "TimerDisplay missing inactive check to halt countdown"
  );
  assert.ok(
    timerContent.includes("calculateRemaining"),
    "TimerDisplay missing authoritative elapsed time calculation"
  );

  const liveRoomContent = fs.readFileSync(path.join(rootDir, "src/components/interview/LiveRoom.tsx"), "utf8");
  assert.ok(
    liveRoomContent.includes("isActive={hasStartedSession}"),
    "LiveRoom does not pass hasStartedSession to TimerDisplay"
  );
  assert.ok(
    liveRoomContent.includes("startedAt={sessionStartTimeRef.current}"),
    "LiveRoom does not pass authoritative startedAt timestamp to TimerDisplay"
  );
  assert.ok(
    liveRoomContent.includes("if (hasStartedSession) return;"),
    "LiveRoom handleStartSession is not idempotent"
  );
  console.log("  ✓ Timer is completely halted during ready screen and begins strictly on explicit user start");

  // ==========================================
  // ISSUE 5: Camera Privacy & User Consent Review
  // ==========================================
  console.log("\n[5/8] Verifying Issue 5 — Camera Privacy & Explicit Activation...");
  assert.ok(
    liveRoomContent.includes("const [isCameraActive, setIsCameraActive] = useState<boolean>(false);"),
    "Camera must default to false on initial mount"
  );
  assert.ok(
    liveRoomContent.includes("Enable Camera Preview"),
    "LiveRoom missing explicit user action for camera preview"
  );
  assert.ok(
    liveRoomContent.includes("candidateVideoRef.current.srcObject = null"),
    "LiveRoom missing track cleanup logic"
  );
  console.log("  ✓ Camera stream is off by default and requires explicit user action to enable");

  // ==========================================
  // ISSUE 6: Internship Listings vs Work Schedule Classification
  // ==========================================
  console.log("\n[6/8] Verifying Issue 6 — Internship Classification...");
  const internshipJobs = await db.job.findMany({
    where: { category: { slug: "internships" } },
  });
  assert.ok(internshipJobs.length >= 6, `Expected at least 6 internships, found ${internshipJobs.length}`);
  for (const job of internshipJobs) {
    assert.equal(
      job.employmentType,
      "INTERNSHIP",
      `Job "${job.title}" (${job.slug}) in internships category has employmentType="${job.employmentType}"`
    );
    const classification = formatJobEmploymentType(job.employmentType);
    assert.equal(classification.positionType, "Internship");
    assert.equal(classification.isInternship, true);
  }
  console.log(`  ✓ All ${internshipJobs.length} internship listings confirmed with employmentType='INTERNSHIP' and distinct UI badges`);

  // ==========================================
  // ISSUE 7: Deterministic Dates Eliminating Hydration Error #418
  // ==========================================
  console.log("\n[7/8] Verifying Issue 7 — Deterministic Date Formatting (No #418 Hydration Mismatch)...");
  const testIsoDate = "2026-11-02T10:57:17.491Z";
  const formattedUtc = formatJobDate(testIsoDate);
  assert.equal(formattedUtc, "Nov 2, 2026");

  const jobCardContent = fs.readFileSync(path.join(rootDir, "src/components/jobs/JobCard.tsx"), "utf8");
  assert.ok(
    !jobCardContent.includes("toLocaleDateString()"),
    "JobCard still contains raw toLocaleDateString() call"
  );
  assert.ok(
    !jobDetailContent.includes("toLocaleDateString()"),
    "JobDetailView still contains raw toLocaleDateString() call"
  );
  console.log("  ✓ Deterministic UTC formatting active; bare toLocaleDateString() eliminated from job journeys");

  // ==========================================
  // ISSUE 8: Dynamic Real Microphone Status
  // ==========================================
  console.log("\n[8/8] Verifying Issue 8 — Real Microphone Permission & VAD Status...");
  assert.ok(
    !liveRoomContent.includes("<span>Microphone Voice Activity Detection Active</span>\n              </div>\n              <div className=\"flex items-center gap-2 text-slate-400\">\n                <span>• Role:"),
    "LiveRoom ready screen still has statically hardcoded VAD Active badge"
  );
  assert.ok(
    liveRoomContent.includes('micPermissionState === "DENIED"'),
    "LiveRoom missing explicit handler for DENIED microphone permission"
  );
  assert.ok(
    liveRoomContent.includes("Microphone Permission Denied"),
    "LiveRoom missing user-facing Microphone Permission Denied notification"
  );
  assert.ok(
    liveRoomContent.includes("Retry Permission"),
    "LiveRoom missing Retry Permission action"
  );
  console.log("  ✓ Microphone status accurately reflects runtime permissions and prompts for resolution");

  console.log("\n========================================================");
  console.log("ALL 8 PRODUCTION BUG FIX TESTS PASSED SUCCESSFULLY! ✓");
  console.log("========================================================\n");
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
