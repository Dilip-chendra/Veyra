-- Additive Migration: Veyrai RECALL, SHIFT & FORK Tables (2026-12-31)
-- Safe idempotent DDL; zero mutation of existing core/assessment/partner tables.

CREATE TABLE IF NOT EXISTS "RecallConceptRecord" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "conceptKey" TEXT NOT NULL,
  "subConcept" TEXT NOT NULL DEFAULT 'general',
  "misunderstandingType" TEXT NOT NULL DEFAULT 'conceptual_gap',
  "masteryStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  "retentionScore" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
  "failureCount" INTEGER NOT NULL DEFAULT 0,
  "successCount" INTEGER NOT NULL DEFAULT 0,
  "contradictionCount" INTEGER NOT NULL DEFAULT 0,
  "decayFactor" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "lastEvidenceAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastRetestedAt" TIMESTAMP(3),
  "nextReviewDueAt" TIMESTAMP(3),
  "evidenceTimelineJson" TEXT NOT NULL DEFAULT '[]',
  "isPrivate" BOOLEAN NOT NULL DEFAULT true,
  "shareWithOrgIdsJson" TEXT NOT NULL DEFAULT '[]',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RecallConceptRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RecallConceptRecord_userId_conceptKey_subConcept_key"
  ON "RecallConceptRecord"("userId", "conceptKey", "subConcept");
CREATE INDEX IF NOT EXISTS "RecallConceptRecord_userId_masteryStatus_idx"
  ON "RecallConceptRecord"("userId", "masteryStatus");
CREATE INDEX IF NOT EXISTS "RecallConceptRecord_userId_lastEvidenceAt_idx"
  ON "RecallConceptRecord"("userId", "lastEvidenceAt");

CREATE TABLE IF NOT EXISTS "RecallDrillAttempt" (
  "id" TEXT NOT NULL,
  "conceptRecordId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "exerciseTitle" TEXT NOT NULL,
  "problemContext" TEXT NOT NULL,
  "candidateResponseSummary" TEXT NOT NULL DEFAULT '',
  "passed" BOOLEAN NOT NULL DEFAULT false,
  "evidenceNote" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RecallDrillAttempt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RecallDrillAttempt_conceptRecordId_fkey"
    FOREIGN KEY ("conceptRecordId") REFERENCES "RecallConceptRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "RecallDrillAttempt_userId_createdAt_idx"
  ON "RecallDrillAttempt"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "ShiftScenarioSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "sourceInterviewId" TEXT,
  "sourceProjectId" TEXT,
  "targetCompetency" TEXT NOT NULL,
  "sourceDomain" TEXT NOT NULL,
  "transformedDomain" TEXT NOT NULL,
  "extractedConceptsJson" TEXT NOT NULL DEFAULT '[]',
  "scenarioSpecJson" TEXT NOT NULL DEFAULT '{}',
  "constraintsJson" TEXT NOT NULL DEFAULT '[]',
  "adaptiveProbesJson" TEXT NOT NULL DEFAULT '[]',
  "transferScore" DOUBLE PRECISION,
  "transferVerdict" TEXT NOT NULL DEFAULT 'NOT_ASSESSED',
  "evidenceSummaryJson" TEXT NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'CREATED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "ShiftScenarioSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ShiftScenarioSession_userId_createdAt_idx"
  ON "ShiftScenarioSession"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ShiftScenarioSession_orgId_status_idx"
  ON "ShiftScenarioSession"("orgId", "status");

CREATE TABLE IF NOT EXISTS "ForkExperiment" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "interviewId" TEXT,
  "taskTitle" TEXT NOT NULL,
  "taskSpecJson" TEXT NOT NULL DEFAULT '{}',
  "workspaceSnapshotJson" TEXT NOT NULL DEFAULT '{}',
  "humanInterventionJson" TEXT NOT NULL DEFAULT '{}',
  "branchAResultJson" TEXT NOT NULL DEFAULT '{}',
  "branchBResultJson" TEXT NOT NULL DEFAULT '{}',
  "validationTestsJson" TEXT NOT NULL DEFAULT '[]',
  "contributionOutcome" TEXT NOT NULL DEFAULT 'PENDING',
  "outcomeDeltaSummary" TEXT NOT NULL DEFAULT '',
  "modelConfigJson" TEXT NOT NULL DEFAULT '{}',
  "executionBudgetJson" TEXT NOT NULL DEFAULT '{}',
  "runsCount" INTEGER NOT NULL DEFAULT 1,
  "reproducibleSeed" TEXT NOT NULL DEFAULT '42',
  "status" TEXT NOT NULL DEFAULT 'CREATED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "ForkExperiment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ForkExperiment_userId_createdAt_idx"
  ON "ForkExperiment"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ForkExperiment_orgId_status_idx"
  ON "ForkExperiment"("orgId", "status");
