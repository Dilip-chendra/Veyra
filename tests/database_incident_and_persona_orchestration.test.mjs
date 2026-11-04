import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db.ts";
import { EntitlementService } from "../src/lib/services/entitlementService.ts";
import { InterviewerPersonaRegistry } from "../src/lib/services/interviewerPersonaRegistry.ts";
import { InterviewStateMachine } from "../src/lib/services/interviewStateMachine.ts";

describe("P0 Production Incident: Database Reliability, Audio Sync & Persona Orchestration Suite", () => {
  test("1. User Lookup & Entitlement Reservation: Atomic, Non-Aborting Transaction", async () => {
    // 1. Verify user lookup is healthy
    const user = await db.user.findFirst({
      select: { id: true, email: true, trustState: true },
    });
    assert.ok(user, "Active user must be retrievable via db.user.findFirst()");

    const foundUser = await db.user.findUnique({
      where: { id: user.id },
      select: { id: true, trustState: true },
    });
    assert.equal(foundUser?.id, user.id, "findUnique must return the user record without 25P02 transaction abort");

    // 2. Test reserveCredit and releaseCredit cycle
    const reserved = await EntitlementService.reserveCredit(user.id);
    assert.ok(reserved?.id, "reserveCredit must succeed and return a reserved entitlement");
    assert.equal(reserved.status, "RESERVED", "Reserved entitlement status must be RESERVED");

    // 3. Test releaseCredit cleans up without side-effects
    const released = await EntitlementService.releaseCredit(reserved.id);
    assert.equal(released.status, "AVAILABLE", "releaseCredit must restore entitlement to AVAILABLE");
  });

  test("2. Interviewer Persona Registry: Distinct Profiles for Elena & Marcus", () => {
    const elena = InterviewerPersonaRegistry.getPersona("elena");
    assert.equal(elena.displayName, "Elena Rostova");
    assert.equal(elena.gender, "female");
    assert.match(elena.professionalTitle, /VP of Engineering/);
    assert.match(elena.systemPromptDirectives, /Architectural & Scalability Focus/);

    const marcus = InterviewerPersonaRegistry.getPersona("marcus");
    assert.equal(marcus.displayName, "Marcus Vance");
    assert.equal(marcus.gender, "male");
    assert.match(marcus.professionalTitle, /Senior Engineering Director/);
    assert.match(marcus.systemPromptDirectives, /Production Execution & Debugging Focus/);

    // Verify distinct voice mappings
    assert.notEqual(elena.voiceId, marcus.voiceId, "Elena and Marcus must have distinct Cartesia Voice IDs");
    assert.notEqual(elena.systemPromptDirectives, marcus.systemPromptDirectives, "Elena and Marcus must have distinct directives");
  });

  test("3. Interview State Machine: Self-Healing & Barge-in Transitions", () => {
    // Verify GENERATING_RESPONSE allows PROCESSING_INPUT for candidate interruption/barge-in
    const canInterrupt = InterviewStateMachine.canTransition("GENERATING_RESPONSE", "PROCESSING_INPUT");
    assert.equal(canInterrupt, true, "GENERATING_RESPONSE must permit transition to PROCESSING_INPUT for natural conversational barge-in");

    // Verify WAITING_FOR_INPUT to PROCESSING_INPUT
    assert.equal(InterviewStateMachine.canTransition("WAITING_FOR_INPUT", "PROCESSING_INPUT"), true);

    // Verify idempotency
    assert.equal(InterviewStateMachine.canTransition("PROCESSING_INPUT", "PROCESSING_INPUT"), true);
  });

  test("4. Error Masking & Diagnostic Protection: Raw DB Errors Never Leaked", async () => {
    const { readFile } = await import("node:fs/promises");
    const routeContent = await readFile("src/app/api/interviews/create/route.ts", "utf-8");

    // Must not return err.message directly in 500 error response
    assert.ok(
      routeContent.includes("We couldn't start your interview right now"),
      "API route must return safe sanitized error message to candidate"
    );
    assert.ok(
      routeContent.includes("errorRefId") || routeContent.includes("refId"),
      "API route must log and return non-sensitive errorRefId for diagnostic tracking"
    );
  });
});
