import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { CandidateIntelligenceService } from "../src/lib/services/candidateIntelligenceService.ts";
import { GapAnalysisService } from "../src/lib/services/gapAnalysisService.ts";
import { JobDescriptionService } from "../src/lib/services/jobDescriptionService.ts";
import { ConversationalResponseGenerator } from "../src/lib/services/conversationalResponseGenerator.ts";

const db = new PrismaClient();

test("Veyra AI — Candidate Intelligence, Gap Analysis & Gym Test Suite", async (t) => {
  const timestamp = Date.now();
  const testEmail = `test_candidate_intel_${timestamp}@example.com`;
  let testUser = null;

  t.after(async () => {
    if (testUser?.id) {
      // Clean up test data
      await db.drillAttempt.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await db.microDrill.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await db.gapAnalysis.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await db.jobTarget.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await db.candidateWeakness.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await db.candidateStrength.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await db.interview.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await db.candidateProfile.deleteMany({ where: { userId: testUser.id } }).catch(() => {});
      await db.user.delete({ where: { id: testUser.id } }).catch(() => {});
    }
    await db.$disconnect();
  });

  await t.test("1. Create candidate and verify baseline profile", async () => {
    testUser = await db.user.create({
      data: {
        email: testEmail,
        passwordHash: "fake_hash_for_testing_123456",
        name: "Test Candidate",
        role: "CANDIDATE",
        profile: {
          create: {
            targetRole: "Senior Backend Engineer",
            experienceLevel: "Senior",
            overallReadinessScore: 0,
          },
        },
      },
      include: { profile: true },
    });

    assert.ok(testUser.id, "User should be created");
    assert.equal(testUser.profile.targetRole, "Senior Backend Engineer");
    assert.equal(testUser.profile.overallReadinessScore, 0);
  });

  await t.test("2. GapAnalysisService: Compare candidate against real Job Description", async () => {
    // Create a mock Job Description
    const jd = await db.jobDescription.create({
      data: {
        userId: testUser.id,
        title: "Senior Distributed Systems Engineer",
        company: "Stripe Caliber",
        rawText: `Role: Senior Distributed Systems Engineer
Required Skills: Go, PostgreSQL, Kafka, Kubernetes, Distributed Tracing
Technical Competencies: High-throughput ingestion, zero-downtime database migrations, consensus algorithms (Raft)
Behavioral: Incident commander experience under major customer outage`,
        requiredSkills: JSON.stringify(["Go", "PostgreSQL", "Kafka", "Kubernetes", "Distributed Tracing"]),
        technicalCompetencies: JSON.stringify(["High-throughput ingestion", "Zero-downtime migrations", "Consensus algorithms"]),
        seniority: "Senior",
      },
    });

    // Add candidate resume containing partial overlap (Go, PostgreSQL)
    await db.resume.create({
      data: {
        userId: testUser.id,
        filename: "resume.pdf",
        rawText: "Senior engineer with 5 years experience in Go and PostgreSQL systems.",
        parsedData: JSON.stringify({
          technologies: ["Go", "PostgreSQL"],
          skills: ["Backend Development", "SQL Optimization"],
        }),
      },
    });

    const gapResult = await GapAnalysisService.analyzeCandidateForJob(testUser.id, jd.id);

    assert.ok(gapResult.matchPercentage > 0, "Match percentage should be calculated");
    assert.ok(gapResult.coveredSkills.some((s) => /go|postgresql/i.test(s)), "Covered skills should include Go/PostgreSQL");
    assert.ok(gapResult.missingSkills.some((s) => /kafka|kubernetes/i.test(s)), "Missing skills should include Kafka/Kubernetes");
    assert.ok(gapResult.probeObjectives.length > 0, "Probe objectives should be generated for missing skills");

    // Verify GapAnalysis persisted in DB
    const savedGap = await db.gapAnalysis.findFirst({
      where: { userId: testUser.id, jobDescriptionId: jd.id },
    });
    assert.ok(savedGap, "GapAnalysis entity should be persisted in database");

    // Verify JobTarget persisted in DB
    const savedTarget = await db.jobTarget.findFirst({
      where: { userId: testUser.id, targetRole: jd.title },
    });
    assert.ok(savedTarget, "JobTarget should be created for candidate");

    // Verify gap-informed stages generation
    const stages = GapAnalysisService.generateGapInformedStages("Senior Distributed Systems Engineer", gapResult, 30);
    assert.ok(stages.length >= 4, "Should generate structured blueprint stages");
    assert.ok(
      stages.some((s) => s.name.includes("Gap Deep Dive")),
      "Stages should include Targeted Competency & Gap Deep Dive stage"
    );
  });

  await t.test("3. CandidateIntelligenceService: Record interview outcome and update intelligence graph", async () => {
    // Create an interview with report
    const interview = await db.interview.create({
      data: {
        userId: testUser.id,
        role: "Senior Distributed Systems Engineer",
        status: "COMPLETED",
        durationMinutes: 30,
        blueprint: JSON.stringify({ initialQuestion: "Walk me through your database failover strategy." }),
      },
    });

    // Create a mock report with gaps and technical evidence
    await db.interviewReport.create({
      data: {
        interviewId: interview.id,
        overallSummary: "Candidate showed strong foundational knowledge of Go and PostgreSQL, but hesitated on Kafka partition rebalancing and consensus protocols.",
        technicalEvidence: JSON.stringify([
          {
            competency: "PostgreSQL Indexing & MVCC",
            evidenceQuote: "We used partial indexes and tuned autovacuum to reduce write amplification.",
          },
        ]),
        gaps: JSON.stringify([
          {
            area: "Distributed Partition Rebalancing",
            reason: "Did not explain how consumer group rebalancing affects tail latency.",
          },
        ]),
        questionBreakdown: JSON.stringify([
          {
            stage: "Technical Deep Dive",
            question: "How do you handle consumer rebalances?",
            demonstratedCompetency: "General conceptual familiarity",
          },
        ]),
      },
    });

    // Create training plan with exercises
    const plan = await db.trainingPlan.create({
      data: {
        userId: testUser.id,
        interviewId: interview.id,
        title: "Personalized Remediation Plan: Distributed Partition Rebalancing",
        summary: "Tailored drills to master Kafka consumer group protocol.",
        targetGaps: JSON.stringify(["Distributed Partition Rebalancing"]),
        status: "ACTIVE",
      },
    });

    await db.trainingExercise.create({
      data: {
        trainingPlanId: plan.id,
        title: "Kafka Consumer Rebalance Edge Cases",
        exerciseType: "TARGETED_DRILL",
        content: "Explain cooperative sticky assignors vs eager rebalancing.",
      },
    });

    // Run CandidateIntelligenceService.recordInterviewOutcome
    await CandidateIntelligenceService.recordInterviewOutcome(interview.id);

    // Verify CandidateWeakness recorded
    const weakness = await db.candidateWeakness.findFirst({
      where: { userId: testUser.id, area: "Distributed Partition Rebalancing" },
    });
    assert.ok(weakness, "CandidateWeakness should be created in DB");
    assert.equal(weakness.frequency, 1);
    assert.equal(weakness.isResolved, false);

    // Verify CandidateStrength recorded
    const strength = await db.candidateStrength.findFirst({
      where: { userId: testUser.id, area: "PostgreSQL Indexing & MVCC" },
    });
    assert.ok(strength, "CandidateStrength should be created in DB");
    assert.ok(strength.evidenceQuote.includes("partial indexes"), "Strength evidence quote should be saved");

    // Verify CandidateProfile scores updated
    const updatedProfile = await db.candidateProfile.findUnique({
      where: { userId: testUser.id },
    });
    assert.ok(updatedProfile.overallReadinessScore > 0, "Overall readiness score should be updated");
    assert.ok(updatedProfile.technicalDepthScore > 0, "Technical depth score should be updated");

    // Verify MicroDrill generated
    const drills = await db.microDrill.findMany({
      where: { userId: testUser.id },
    });
    assert.ok(drills.length > 0, "MicroDrill should be generated for the training plan");
    assert.ok(drills[0].prompt.includes("cooperative sticky assignors"), "Drill prompt should match exercise content");
  });

  await t.test("4. CandidateIntelligenceService: Inject longitudinal memory into Turn Context", async () => {
    const memory = await CandidateIntelligenceService.getInterviewPrepMemory(testUser.id);

    assert.ok(memory.recurringWeaknesses.includes("Distributed Partition Rebalancing"), "Should return active recurring weaknesses");
    assert.ok(memory.establishedStrengths.includes("PostgreSQL Indexing & MVCC"), "Should return established strengths");
    assert.equal(memory.previousInterviewsCount, 1, "Should count 1 previous completed interview");
  });

  await t.test("5. ConversationalResponseGenerator: Sanitizes text and suppresses echoes", () => {
    const candidateUtterance = "I used Redis to cache user profiles";
    const unresolvedQ = "What invalidation policy did you enforce?";

    // Echo suppression test
    const echoedResponse = ConversationalResponseGenerator.sanitizeSpokenText(
      "I used Redis to cache user profiles",
      candidateUtterance,
      unresolvedQ
    );
    assert.ok(!echoedResponse.includes("I used Redis to cache user profiles"), "Echo of candidate utterance should be suppressed");

    // JSON stripping test
    const rawJsonResponse = '{"spokenResponse": "That makes sense. How did you handle cache invalidation?", "action": "PROBE"}';
    const cleanSpoken = ConversationalResponseGenerator.sanitizeSpokenText(
      rawJsonResponse,
      candidateUtterance,
      unresolvedQ
    );
    assert.ok(!cleanSpoken.includes("{") && !cleanSpoken.includes("spokenResponse"), "JSON metadata should be stripped");
    assert.ok(cleanSpoken.includes("How did you handle cache invalidation?"), "Spoken question should be extracted cleanly");
  });
});
