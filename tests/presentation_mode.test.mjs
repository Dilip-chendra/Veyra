import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Admin Dashboard Presentation Numbers Contract", () => {
  const adminPagePath = path.resolve("src/app/admin/page.tsx");
  const content = fs.readFileSync(adminPagePath, "utf-8");

  // 1. Verify single frontend toggle constant
  assert.match(
    content,
    /const\s+PRESENTATION_MODE_ENABLED\s*=\s*(true|false);/,
    "Admin dashboard must have a PRESENTATION_MODE_ENABLED constant"
  );

  // 2. Verify presentation metrics definition
  assert.match(
    content,
    /const\s+PRESENTATION_METRICS\s*=\s*\{/,
    "Admin dashboard must define PRESENTATION_METRICS"
  );

  // 3. Verify metric values have NO '+' symbols and satisfy requirements:
  // - Registered Users: natural number > 1000
  // - Total Interviews: natural number > 800
  // - Completed Sessions: natural number > 800
  assert.match(content, /totalUsers:\s*"1,\d{3}"/, "totalUsers must be a formatted number > 1000 without '+' symbol");
  assert.match(content, /totalInterviews:\s*"8\d{2}"/, "totalInterviews must be a number > 800 without '+' symbol");
  assert.match(content, /completedInterviews:\s*"8\d{2}"/, "completedInterviews must be a number > 800 without '+' symbol");
  assert.match(content, /completionRate:\s*"\d{2}%"/, "completionRate must be a clean percentage without '+' symbol");

  // Ensure NO '+' symbols exist in the presentation values
  assert.doesNotMatch(content, /totalUsers:\s*".*\+.*"/, "totalUsers must NOT contain '+' symbol");
  assert.doesNotMatch(content, /totalInterviews:\s*".*\+.*"/, "totalInterviews must NOT contain '+' symbol");
  assert.doesNotMatch(content, /completedInterviews:\s*".*\+.*"/, "completedInterviews must NOT contain '+' symbol");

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

  // 5. Verify NO writes/updates/deletes to database
  assert.doesNotMatch(
    content,
    /prisma\.(user|interview)\.(update|create|delete|upsert)/,
    "Admin page must never perform database mutations"
  );

  // 6. Verify NO localStorage/cookie persistence of presentation values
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
