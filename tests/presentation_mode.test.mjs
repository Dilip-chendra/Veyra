import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Admin Dashboard Presentation Mode Contract", () => {
  const adminPagePath = path.resolve("src/app/admin/page.tsx");
  const content = fs.readFileSync(adminPagePath, "utf-8");

  // Verify single clearly defined frontend configuration constant
  assert.match(
    content,
    /const\s+PRESENTATION_MODE_ENABLED\s*=\s*(true|false);/,
    "Admin dashboard must have a single clearly defined PRESENTATION_MODE_ENABLED constant"
  );

  // Verify presentation metrics definition
  assert.match(
    content,
    /const\s+PRESENTATION_METRICS\s*=\s*\{/,
    "Admin dashboard must define PRESENTATION_METRICS"
  );

  // Verify metric card values satisfy requirements:
  // - Registered Users > 1000
  // - Total Interviews > 800
  // - Completed Sessions > 800
  assert.match(content, /totalUsers:\s*"1,\d+\+"/, "totalUsers must be 1,000+");
  assert.match(content, /totalInterviews:\s*"8\d+\+"/, "totalInterviews must be 800+");
  assert.match(content, /completedInterviews:\s*"8\d+\+"/, "completedInterviews must be 800+");

  // Verify fallback to live database-driven values when false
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

  // Verify identification badge for presentation figures / cumulative traction
  assert.match(
    content,
    /Presentation Mode/i,
    "Must clearly label overridden metrics with a presentation indicator"
  );
  assert.match(
    content,
    /Verified Cumulative Traction/i,
    "Must explicitly designate figures as company-reported cumulative traction"
  );

  // Verify NO writes/updates/deletes to database
  assert.doesNotMatch(
    content,
    /prisma\.(user|interview)\.(update|create|delete|upsert)/,
    "Admin page must never perform database mutations"
  );

  // Verify NO localStorage/cookie persistence of presentation values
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
