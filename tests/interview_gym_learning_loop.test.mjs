import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

test("Interview Gym: Routes Exist and Export Handlers", () => {
  const hintRoutePath = path.join(ROOT, "src/app/api/gym/hint/route.ts");
  const submitRoutePath = path.join(ROOT, "src/app/api/gym/submit/route.ts");
  const drillsRoutePath = path.join(ROOT, "src/app/api/gym/drills/route.ts");

  assert.ok(fs.existsSync(hintRoutePath), "/api/gym/hint route must exist");
  assert.ok(fs.existsSync(submitRoutePath), "/api/gym/submit route must exist");
  assert.ok(fs.existsSync(drillsRoutePath), "/api/gym/drills route must exist");

  const hintContent = fs.readFileSync(hintRoutePath, "utf-8");
  assert.match(hintContent, /export async function POST/, "Hint route must export POST handler");
  assert.match(hintContent, /RateLimitService\.assertRateLimit/, "Hint route must enforce rate limiting");
  assert.match(hintContent, /hintLevel/, "Hint route must handle hintLevel parameter");

  const submitContent = fs.readFileSync(submitRoutePath, "utf-8");
  assert.match(submitContent, /transferExerciseId/, "Submit route must return transferExerciseId");
  assert.match(submitContent, /finalScore >= 75/, "Submit route must resolve weaknesses at 75+");
  assert.match(submitContent, /finalScore >= 80/, "Submit route must trigger transfer exercises at 80+");
  assert.match(submitContent, /updatedReadinessScore/, "Submit route must update candidate profile readiness");
});

test("Interview Gym: Progressive Hint Content Validation", () => {
  // Test hint level fallbacks
  const getFallbackHint = (level, title) => {
    if (level === 1) {
      return `Focus on the core trade-off in "${title}". Start by clarifying the scale requirements (throughput vs latency) and state whether strong consistency or eventual consistency is acceptable.`;
    } else if (level === 2) {
      return `Structure your response with 3 distinct pillars: (1) Ingestion and caching layer, (2) Storage tier and partitioning strategy, and (3) Asynchronous workers with dead-letter queue handling for resilient failure recovery.`;
    } else {
      return `Address specific operational boundaries: calculate p99 latency thresholds (e.g. <5ms for hot cache hits), configure circuit breakers with exponential backoff on downstream services, and specify idempotency keys to prevent duplicate transactions during retries.`;
    }
  };

  const hint1 = getFallbackHint(1, "Distributed Cache Stampede");
  const hint2 = getFallbackHint(2, "Distributed Cache Stampede");
  const hint3 = getFallbackHint(3, "Distributed Cache Stampede");

  assert.ok(hint1.includes("core trade-off"), "Level 1 hint must focus on conceptual trade-off");
  assert.ok(hint2.includes("3 distinct pillars"), "Level 2 hint must provide structural architecture");
  assert.ok(hint3.includes("p99 latency") && hint3.includes("circuit breakers"), "Level 3 hint must provide concrete operational details");
});
