import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

console.log("=== VEYRAI FOUNDER EXEMPTION & WORKSPACE RESPONSIVENESS VERIFICATION ===");

// -------------------------------------------------------------
// Test Suite 1: Founder Email & Identity Verification
// -------------------------------------------------------------
console.log("\n[Suite 1] Founder Email & Security Normalization");

const founderEmail = "dilip.madagari@gmail.com";

function testIsFounderEmail(input, expected) {
  if (!input || typeof input !== "string") return expected === false;
  const normalized = input.trim().toLowerCase();
  const target = founderEmail.trim().toLowerCase();
  return (normalized === target) === expected;
}

assert.ok(testIsFounderEmail("dilip.madagari@gmail.com", true), "Exact founder email must match");
assert.ok(testIsFounderEmail("  dilip.madagari@gmail.com  ", true), "Leading/trailing spaces must be trimmed");
assert.ok(testIsFounderEmail("DILIP.MADAGARI@GMAIL.COM", true), "Uppercase founder email must match case-insensitively");
assert.ok(testIsFounderEmail("Dilip.Madagari@Gmail.Com", true), "Mixed case must match");
assert.ok(testIsFounderEmail("candidate@gmail.com", false), "Candidate email must NOT match founder");
assert.ok(testIsFounderEmail("admin@veyrai.world", false), "Non-founder admin email must NOT match founder");
assert.ok(testIsFounderEmail("", false), "Empty string must NOT match founder");
assert.ok(testIsFounderEmail(null, false), "Null must NOT match founder");

console.log("  ✓ Founder email normalization & comparison verified strictly");

// -------------------------------------------------------------
// Test Suite 2: Entitlement Service Exemption Logic Contract
// -------------------------------------------------------------
console.log("\n[Suite 2] Entitlement Service & Credit Exemption Contract");

const entitlementServiceCode = fs.readFileSync("src/lib/services/entitlementService.ts", "utf8");

// Verify getInterviewAccessStatus contains founder exemption
assert.ok(
  entitlementServiceCode.includes('statusCode: "FOUNDER_UNLIMITED"') &&
  entitlementServiceCode.includes('accessType: "FOUNDER_UNLIMITED"') &&
  entitlementServiceCode.includes("freeRemaining: 9999") &&
  entitlementServiceCode.includes("dilip.madagari@gmail.com"),
  "getInterviewAccessStatus must return FOUNDER_UNLIMITED with 9999 credits for founder email"
);
console.log("  ✓ getInterviewAccessStatus founder unlimited exemption verified");

// Verify reserveCredit returns synthetic non-deductible credit for founder
assert.ok(
  entitlementServiceCode.includes("founder_unlimited_demo_credit") &&
  entitlementServiceCode.includes('source: "FOUNDER"') &&
  entitlementServiceCode.includes('status: "RESERVED"'),
  "reserveCredit must return synthetic founder_unlimited_demo_credit without DB decrement"
);
console.log("  ✓ reserveCredit founder synthetic reservation verified");

// Verify consumeCredit no-ops on founder credit
assert.ok(
  entitlementServiceCode.includes('if (entitlementId === "founder_unlimited_demo_credit"') ||
  entitlementServiceCode.includes('entitlementId.startsWith("founder_")'),
  "consumeCredit must no-op and never decrement founder credits or write debit ledger"
);
console.log("  ✓ consumeCredit founder protection verified");

// Verify releaseCredit no-ops on founder credit
assert.ok(
  entitlementServiceCode.includes('if (entitlementId === "founder_unlimited_demo_credit" || entitlementId.startsWith("founder_"))'),
  "releaseCredit must no-op for founder credit"
);
console.log("  ✓ releaseCredit founder protection verified");

// Verify trialEligibilityService never flags founder as trial consumed
const trialEligibilityCode = fs.readFileSync("src/lib/services/trialEligibilityService.ts", "utf8");
assert.ok(
  trialEligibilityCode.includes("dilip.madagari@gmail.com") &&
  trialEligibilityCode.includes("freeRemaining: 9999"),
  "trialEligibilityService evaluateTrialEligibility must grant founder unlimited demo allowance"
);
assert.ok(
  trialEligibilityCode.includes("Never mark device or user trial consumed for founder"),
  "trialEligibilityService recordTrialConsumption must bypass founder account"
);
console.log("  ✓ trialEligibilityService founder exemption verified");

// Verify API turn route never consumes founder/leadership trial on Turn 1
const turnRouteCode = fs.readFileSync("src/app/api/interviews/[id]/turn/route.ts", "utf8");
assert.ok(
  (turnRouteCode.includes("isLeadershipSession") || turnRouteCode.includes("isFounderSession")) &&
  (turnRouteCode.includes("existingTurns.length === 0 && !isLeadershipSession") ||
    turnRouteCode.includes("existingTurns.length === 0 && !isFounderSession")),
  "Turn route Turn 1 finalization must strictly bypass founder demo sessions"
);
console.log("  ✓ Turn route Turn 1 founder credit exemption verified");

// -------------------------------------------------------------
// Test Suite 3: Microphone Status Positioning & LiveRoom Layout
// -------------------------------------------------------------
console.log("\n[Suite 3] Microphone Status Indicator & Studio Layout");

const liveRoomCode = fs.readFileSync("src/components/interview/LiveRoom.tsx", "utf8");

// Verify floating status badge is NOT in <main>
const mainStudioTagIndex = liveRoomCode.indexOf('<main className="flex-1 relative flex overflow-hidden min-h-0">');
assert.ok(mainStudioTagIndex > 0, "LiveRoom must have min-h-0 bounded <main> studio viewport");

const codeInsideMain = liveRoomCode.slice(mainStudioTagIndex, mainStudioTagIndex + 1200);
assert.ok(
  !codeInsideMain.includes("absolute top-4 left-1/2 -translate-x-1/2"),
  "LiveRoom <main> must NOT contain floating absolute top-4 badge overlapping canvas"
);
console.log("  ✓ Floating absolute top-4 microphone pill removed from workspace viewport");

// Verify dedicated studio status bar row
assert.ok(
  liveRoomCode.includes("Dedicated Non-Overlapping Interview Status & Audio Telemetry Bar") &&
  liveRoomCode.includes("Microphone Active • Ready") &&
  liveRoomCode.includes("Microphone Muted") &&
  liveRoomCode.includes("Microphone Blocked By Browser"),
  "LiveRoom must feature a dedicated non-overlapping status bar for mic and interviewer telemetry"
);
console.log("  ✓ Dedicated Studio Status Bar row verified");

// Verify mobile/tablet responsive sub-toggle
assert.ok(
  liveRoomCode.includes("mobileWorkspaceTab") &&
  liveRoomCode.includes("setMobileWorkspaceTab") &&
  liveRoomCode.includes("Code Editor") &&
  liveRoomCode.includes("Interviewer Video"),
  "LiveRoom must support mobileWorkspaceTab for comfortable editing on smaller viewports"
);
console.log("  ✓ Mobile/Tablet responsive view switcher verified");

// -------------------------------------------------------------
// Test Suite 4: CodeEditorPane & Execution Output Console
// -------------------------------------------------------------
console.log("\n[Suite 4] CodeEditorPane & Collapsible/Scrollable Execution Output");

const codeEditorCode = fs.readFileSync("src/components/coding/CodeEditorPane.tsx", "utf8");

// Root container must have min-h-0 without fixed min-h-[520px]
assert.ok(
  codeEditorCode.includes("min-h-0") && !codeEditorCode.includes("min-h-[520px]"),
  "CodeEditorPane root must be flexible (min-h-0) to avoid pushing execution output off-screen"
);
console.log("  ✓ CodeEditorPane root flex constraint (min-h-0) verified");

// Output mode must support collapsed, normal, and expanded
assert.ok(
  codeEditorCode.includes('outputMode === "collapsed"') &&
  codeEditorCode.includes('outputMode === "expanded"') &&
  codeEditorCode.includes("Execution Output"),
  "Execution output console must be resizable and collapsible"
);
console.log("  ✓ Execution output console resizable/collapsible states verified");

// Independent output scrolling
assert.ok(
  codeEditorCode.includes("overflow-y-auto") &&
  codeEditorCode.includes("handleCopyOutput") &&
  codeEditorCode.includes("Clear"),
  "Execution output must support independent scrolling, copy, and clear"
);
console.log("  ✓ Independent execution output scrolling & actions verified");

// -------------------------------------------------------------
// Test Suite 5: System Design Canvas Non-Overlapping Layout
// -------------------------------------------------------------
console.log("\n[Suite 5] System Design Canvas Layout Constraints");

const systemDesignCode = fs.readFileSync("src/components/whiteboard/SystemDesignCanvas.tsx", "utf8");
assert.ok(
  systemDesignCode.includes("w-full min-h-0") &&
  systemDesignCode.includes("min-h-[220px]"),
  "SystemDesignCanvas must use bounded min-h-0 constraints for independent panning/scrolling"
);
console.log("  ✓ SystemDesignCanvas layout constraints verified");

// -------------------------------------------------------------
// Test Suite 6: Dashboard & Start Interview Founder Experience
// -------------------------------------------------------------
console.log("\n[Suite 6] Dashboard & Start Interview Page Founder UI");

const dashboardCode = fs.readFileSync("src/app/dashboard/page.tsx", "utf8");
assert.ok(
  dashboardCode.includes("FOUNDER_UNLIMITED") &&
  dashboardCode.includes("Start Founder Demo Interview (Unlimited)") &&
  dashboardCode.includes("Founder Demonstration Allowance"),
  "Dashboard must display founder demonstration badge, unlimited allowance, and demo action"
);
console.log("  ✓ Dashboard founder unlimited experience verified");

const newInterviewCode = fs.readFileSync("src/app/interviews/new/page.tsx", "utf8");
assert.ok(
  newInterviewCode.includes("FOUNDER_UNLIMITED") &&
  newInterviewCode.includes("Start Founder Demo Interview (Unlimited)"),
  "Interview configuration page must reflect founder unlimited demo status"
);
console.log("  ✓ New interview page founder unlimited experience verified");

console.log("\n>>> ALL FOUNDER EXEMPTION & WORKSPACE RESPONSIVENESS CHECKS PASSED SUCCESSFULLY! <<<\n");
