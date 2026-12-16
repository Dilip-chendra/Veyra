import { test } from "node:test";
import assert from "node:assert/strict";
import { InterviewStateMachine } from "../src/lib/services/interviewStateMachine.ts";
import { db } from "../src/lib/db.ts";

test("InterviewStateMachine: Transition Graph Validation", () => {
  // Permitted transitions
  assert.equal(InterviewStateMachine.canTransition("SCHEDULED", "READY"), true);
  assert.equal(InterviewStateMachine.canTransition("SCHEDULED", "STARTING_ASSESSMENT"), true);
  assert.equal(InterviewStateMachine.canTransition("SCHEDULED", "PROCESSING_INPUT"), false);
  assert.equal(InterviewStateMachine.canTransition("STARTING_ASSESSMENT", "ACTIVE_INTERVIEW"), true);
  assert.equal(InterviewStateMachine.canTransition("ACTIVE_INTERVIEW", "PROCESSING_INPUT"), true);
  assert.equal(InterviewStateMachine.canTransition("READY", "WAITING_FOR_INPUT"), true);
  assert.equal(InterviewStateMachine.canTransition("WAITING_FOR_INPUT", "PROCESSING_INPUT"), true);
  assert.equal(InterviewStateMachine.canTransition("PROCESSING_INPUT", "WAITING_FOR_INPUT"), true);
  assert.equal(InterviewStateMachine.canTransition("PROCESSING_INPUT", "COMPLETED"), true);
  assert.equal(InterviewStateMachine.canTransition("WAITING_FOR_INPUT", "COMPLETED"), true);

  // Idempotent transitions
  assert.equal(InterviewStateMachine.canTransition("PROCESSING_INPUT", "PROCESSING_INPUT"), true);
  assert.equal(InterviewStateMachine.canTransition("WAITING_FOR_INPUT", "WAITING_FOR_INPUT"), true);
  assert.equal(InterviewStateMachine.canTransition("COMPLETED", "COMPLETED"), true);

  // Illegal transitions
  assert.equal(InterviewStateMachine.canTransition("COMPLETED", "IN_PROGRESS"), false);
  assert.equal(InterviewStateMachine.canTransition("COMPLETED", "PROCESSING_INPUT"), false);
  assert.equal(InterviewStateMachine.canTransition("COMPLETED", "SCHEDULED"), false);
  assert.equal(InterviewStateMachine.canTransition("ABANDONED", "READY"), false);
  assert.equal(InterviewStateMachine.canTransition("ABANDONED", "IN_PROGRESS"), false);
});

test("InterviewStateMachine: Non-Existent Interview Protection", async () => {
  try {
    const notFoundResult = await InterviewStateMachine.transition("non_existent_id_12345", "IN_PROGRESS");
    assert.equal(notFoundResult.success, false);
    assert.match(notFoundResult.error || "", /not found/);
  } catch (err) {
    if (err.message?.includes("database credentials") || err.message?.includes("Can't reach database")) {
      console.warn("[InterviewStateMachine] Skipped DB probe: Database credentials unavailable in environment.");
      return;
    }
    throw err;
  }
});

test("InterviewStateMachine: Live DB Concurrency, Stale Auto-Recovery & Terminal States", async () => {
  // 1. Check if Neon DB is reachable
  let testUser;
  let testInterview;
  try {
    testUser = await db.user.create({
      data: {
        email: `sm_test_${Date.now()}@veyrai.world`,
        name: "SM Test User",
        passwordHash: "hash123",
      },
    });
    testInterview = await db.interview.create({
      data: {
        userId: testUser.id,
        title: "State Machine Concurrency Test",
        role: "Distributed Systems Lead",
        status: "SCHEDULED",
      },
    });
  } catch (err) {
    if (err.message?.includes("database credentials") || err.message?.includes("Can't reach database")) {
      console.warn("[InterviewStateMachine] Skipped live DB test: Database credentials unavailable in environment.");
      return;
    }
    throw err;
  }

  try {
    // 2. Initial state transitions through STARTING_ASSESSMENT -> ACTIVE_INTERVIEW -> atomic startedAt assignment
    const prepRes = await InterviewStateMachine.transition(testInterview.id, "STARTING_ASSESSMENT");
    assert.equal(prepRes.success, true);
    const activeRes = await InterviewStateMachine.transition(testInterview.id, "ACTIVE_INTERVIEW");
    assert.equal(activeRes.success, true);
    const startRes = await InterviewStateMachine.transition(testInterview.id, "PROCESSING_INPUT");
    assert.equal(startRes.success, true);
    assert.equal(startRes.currentState, "PROCESSING_INPUT");

    const updated1 = await db.interview.findUnique({ where: { id: testInterview.id } });
    assert.equal(updated1?.status, "PROCESSING_INPUT");
    assert.ok(updated1?.startedAt, "startedAt must be set upon moving to active state");

    // 3. Concurrent duplicate transitions: verify thread-safety & idempotency
    const [concurrent1, concurrent2] = await Promise.all([
      InterviewStateMachine.transition(testInterview.id, "WAITING_FOR_INPUT"),
      InterviewStateMachine.transition(testInterview.id, "WAITING_FOR_INPUT"),
    ]);

    assert.equal(concurrent1.success, true);
    assert.equal(concurrent2.success, true);
    assert.equal(concurrent1.currentState, "WAITING_FOR_INPUT");
    assert.equal(concurrent2.currentState, "WAITING_FOR_INPUT");

    // 4. Stale recovery: simulate interrupted turn stuck in PROCESSING_INPUT
    await InterviewStateMachine.transition(testInterview.id, "PROCESSING_INPUT");
    
    // Clear recent transition event and insert past event (>30s ago)
    await db.interviewEvent.deleteMany({ where: { interviewId: testInterview.id } });
    await db.interviewEvent.create({
      data: {
        interviewId: testInterview.id,
        eventType: "STATE_PROCESSING_INPUT",
        timestamp: new Date(Date.now() - 45000), // 45 seconds ago
        payload: JSON.stringify({ note: "simulated_hang" }),
      },
    });

    const recovered = await InterviewStateMachine.recoverStaleState(testInterview.id);
    assert.equal(recovered, "WAITING_FOR_INPUT", "Must auto-recover stuck session to WAITING_FOR_INPUT");

    const recoveredDb = await db.interview.findUnique({ where: { id: testInterview.id } });
    assert.equal(recoveredDb?.status, "WAITING_FOR_INPUT");

    // 5. Terminal State Enforcement: once COMPLETED, cannot regress
    const completeRes = await InterviewStateMachine.transition(testInterview.id, "COMPLETED");
    assert.equal(completeRes.success, true);

    const completedDb = await db.interview.findUnique({ where: { id: testInterview.id } });
    assert.equal(completedDb?.status, "COMPLETED");
    assert.ok(completedDb?.completedAt, "completedAt must be populated");

    // Attempt invalid regression out of COMPLETED
    const illegalTurn = await InterviewStateMachine.transition(testInterview.id, "PROCESSING_INPUT");
    assert.equal(illegalTurn.success, false);
    assert.match(illegalTurn.error || "", /terminal state/);

    const illegalRestart = await InterviewStateMachine.transition(testInterview.id, "SCHEDULED");
    assert.equal(illegalRestart.success, false);
    assert.match(illegalRestart.error || "", /terminal state/);
  } finally {
    // Clean up test data
    if (testInterview) {
      await db.interviewEvent.deleteMany({ where: { interviewId: testInterview.id } }).catch(() => {});
      await db.interview.delete({ where: { id: testInterview.id } }).catch(() => {});
    }
    if (testUser) {
      await db.user.delete({ where: { id: testUser.id } }).catch(() => {});
    }
  }
});
