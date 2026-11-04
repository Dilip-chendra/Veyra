import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Admin Dashboard Presentation Mode & Live Default Contract", () => {
  const adminPagePath = path.resolve("src/app/admin/page.tsx");
  const content = fs.readFileSync(adminPagePath, "utf-8");

  // 1. Verify presentation mode state defaults to LIVE database in normal operation
  assert.match(
    content,
    /const\s+\[presentationMode,\s*setPresentationMode\]\s*=\s*useState/,
    "Admin dashboard must manage presentationMode via React state"
  );

  // 2. Verify presentation metrics definition
  assert.match(
    content,
    /const\s+PRESENTATION_METRICS\s*=\s*\{/,
    "Admin dashboard must define PRESENTATION_METRICS"
  );

  // 3. Verify metric card values satisfy requirements:
  // - Registered Users > 1000
  // - Total Interviews > 800
  // - Completed Sessions > 800
  assert.match(content, /totalUsers:\s*"1,\d+\+"/, "totalUsers must be 1,000+");
  assert.match(content, /totalInterviews:\s*"8\d+\+"/, "totalInterviews must be 800+");
  assert.match(content, /completedInterviews:\s*"8\d+\+"/, "completedInterviews must be 800+");

  // 4. Verify fallback to live database-driven values when false
  assert.match(
    content,
    /overview\.totalUsers\s*\?\?\s*0/,
    "Must preserve live database-driven fallback for totalUsers"
  );
  assert.match(
    content,
    /overview\.totalInterviews\s*\?\?\s*0/,
    "Must preserve live database-driven fallback for totalInterviews"
  );
  assert.match(
    content,
    /overview\.completedInterviews\s*\?\?\s*0/,
    "Must preserve live database-driven fallback for completedInterviews"
  );

  // 5. Verify accurate wording: Company-Reported Figures (NOT falsely claimed as Verified)
  assert.match(
    content,
    /Company-Reported Figures/i,
    "Must accurately label presentation metrics as Company-Reported Figures"
  );
  assert.doesNotMatch(
    content,
    /Verified Cumulative Traction/i,
    "Must NOT describe unverified figures as verified cumulative traction"
  );

  // 6. Verify interactive toggle button exists on the page
  assert.match(
    content,
    /Exit Presentation Mode \(Show Live DB\)/,
    "Must provide button to exit presentation mode"
  );
  assert.match(
    content,
    /Live DB Active • Switch to Presentation Mode/,
    "Must provide button to switch to presentation mode"
  );

  // 7. Verify NO writes/updates/deletes to database
  assert.doesNotMatch(
    content,
    /prisma\.(user|interview)\.(update|create|delete|upsert)/,
    "Admin page must never perform database mutations"
  );

  // 8. Verify NO localStorage/cookie persistence of presentation values
  assert.doesNotMatch(
    content,
    /localStorage\.setItem\(.*PRESENTATION/i,
    "Must not persist presentation metrics in localStorage"
  );
  assert.doesNotMatch(
    content,
    /document\.cookie\s*=.*PRESENTATION/i,
    "Must not persist presentation metrics in cookies"
  );
});
