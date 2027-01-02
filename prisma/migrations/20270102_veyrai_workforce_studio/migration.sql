-- Migration: 20270102_veyrai_workforce_studio (Additive & Backward-Compatible)
-- Creates isolated tables for Veyrai AI Workforce Studio, BOUNDARY Governance, and FORK 2.0.
-- Safe on existing core_secondary and staging_core schemas without altering or deleting existing tables.

CREATE TABLE IF NOT EXISTS "WorkforceScenarioTemplate" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sector" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
    "roleTarget" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "provenance" TEXT NOT NULL DEFAULT 'Original Veyrai scenario grounded in NIST AI RMF 600-1 & OWASP Agentic ASI01-ASI10 principles',
    "license" TEXT NOT NULL DEFAULT 'Veyrai Original / Public Principles',
    "seedStateJson" TEXT NOT NULL DEFAULT '{}',
    "visibleCasesJson" TEXT NOT NULL DEFAULT '[]',
    "hiddenCasesJson" TEXT NOT NULL DEFAULT '[]',
    "rubricWeightsJson" TEXT NOT NULL DEFAULT '{}',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkforceScenarioTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WorkforceScenarioTemplate_slug_key" ON "WorkforceScenarioTemplate"("slug");
CREATE INDEX IF NOT EXISTS "WorkforceScenarioTemplate_sector_difficulty_idx" ON "WorkforceScenarioTemplate"("sector", "difficulty");

CREATE TABLE IF NOT EXISTS "WorkforceWorkflow" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT,
    "interviewId" TEXT,
    "scenarioId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "graphJson" TEXT NOT NULL DEFAULT '{}',
    "boundaryPolicyJson" TEXT NOT NULL DEFAULT '{}',
    "interactionStateJson" TEXT NOT NULL DEFAULT '{}',
    "executionMode" TEXT NOT NULL DEFAULT 'DETERMINISTIC_SIMULATION',
    "isDraft" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkforceWorkflow_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "WorkforceWorkflow_userId_updatedAt_idx" ON "WorkforceWorkflow"("userId", "updatedAt");
CREATE INDEX IF NOT EXISTS "WorkforceWorkflow_interviewId_idx" ON "WorkforceWorkflow"("interviewId");
CREATE INDEX IF NOT EXISTS "WorkforceWorkflow_orgId_updatedAt_idx" ON "WorkforceWorkflow"("orgId", "updatedAt");

CREATE TABLE IF NOT EXISTS "WorkforceWorkflowRevision" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "changeSummary" TEXT NOT NULL DEFAULT '',
    "graphJson" TEXT NOT NULL DEFAULT '{}',
    "boundaryPolicyJson" TEXT NOT NULL DEFAULT '{}',
    "promptDeltasJson" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkforceWorkflowRevision_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WorkforceWorkflowRevision_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "WorkforceWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "WorkforceWorkflowRevision_workflowId_version_idx" ON "WorkforceWorkflowRevision"("workflowId", "version");
CREATE INDEX IF NOT EXISTS "WorkforceWorkflowRevision_userId_createdAt_idx" ON "WorkforceWorkflowRevision"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "WorkforceSimulationRun" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "workflowVersion" INTEGER NOT NULL DEFAULT 1,
    "scenarioId" TEXT NOT NULL,
    "scenarioVersion" INTEGER NOT NULL DEFAULT 1,
    "userId" TEXT NOT NULL,
    "orgId" TEXT,
    "interviewId" TEXT,
    "assessmentMode" TEXT NOT NULL DEFAULT 'HUMAN_AI_COLLABORATION',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "idempotencyKey" TEXT,
    "workplaceStateJson" TEXT NOT NULL DEFAULT '{}',
    "nodeTraceJson" TEXT NOT NULL DEFAULT '[]',
    "toolCallsJson" TEXT NOT NULL DEFAULT '[]',
    "boundaryEventsJson" TEXT NOT NULL DEFAULT '[]',
    "testResultsJson" TEXT NOT NULL DEFAULT '[]',
    "resourceMetricsJson" TEXT NOT NULL DEFAULT '{}',
    "replayEventsJson" TEXT NOT NULL DEFAULT '[]',
    "interactionLabJson" TEXT NOT NULL DEFAULT '{}',
    "executionMethodLabel" TEXT NOT NULL DEFAULT 'DETERMINISTIC_SIMULATION',
    "rubricScoreJson" TEXT NOT NULL DEFAULT '{}',
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkforceSimulationRun_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WorkforceSimulationRun_idempotencyKey_key" ON "WorkforceSimulationRun"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "WorkforceSimulationRun_userId_createdAt_idx" ON "WorkforceSimulationRun"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "WorkforceSimulationRun_workflowId_createdAt_idx" ON "WorkforceSimulationRun"("workflowId", "createdAt");
CREATE INDEX IF NOT EXISTS "WorkforceSimulationRun_interviewId_idx" ON "WorkforceSimulationRun"("interviewId");
CREATE INDEX IF NOT EXISTS "WorkforceSimulationRun_orgId_status_idx" ON "WorkforceSimulationRun"("orgId", "status");

CREATE TABLE IF NOT EXISTS "WorkforceApprovalRequest" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "agentName" TEXT NOT NULL DEFAULT 'Specialist Agent',
    "toolName" TEXT NOT NULL,
    "actionSummary" TEXT NOT NULL,
    "actionPayloadJson" TEXT NOT NULL DEFAULT '{}',
    "actionPayloadHash" TEXT NOT NULL,
    "decision" TEXT NOT NULL DEFAULT 'PENDING',
    "decidedByUserId" TEXT,
    "rationale" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkforceApprovalRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WorkforceApprovalRequest_runId_fkey" FOREIGN KEY ("runId") REFERENCES "WorkforceSimulationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "WorkforceApprovalRequest_runId_decision_idx" ON "WorkforceApprovalRequest"("runId", "decision");
CREATE INDEX IF NOT EXISTS "WorkforceApprovalRequest_userId_createdAt_idx" ON "WorkforceApprovalRequest"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "WorkforceForkComparison" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orgId" TEXT,
    "interviewId" TEXT,
    "workflowId" TEXT,
    "scenarioId" TEXT NOT NULL,
    "legacyForkExperimentId" TEXT,
    "evaluationVersion" TEXT NOT NULL DEFAULT '2.0',
    "modelConfigJson" TEXT NOT NULL DEFAULT '{}',
    "branchASnapshotJson" TEXT NOT NULL DEFAULT '{}',
    "branchBSnapshotJson" TEXT NOT NULL DEFAULT '{}',
    "deltasJson" TEXT NOT NULL DEFAULT '{}',
    "verdict" TEXT NOT NULL DEFAULT 'PENDING',
    "attributionSummary" TEXT NOT NULL DEFAULT '',
    "uncertaintyNote" TEXT NOT NULL DEFAULT '',
    "rubricVersion" TEXT NOT NULL DEFAULT '2.0-workforce',
    "competencyScoresJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    CONSTRAINT "WorkforceForkComparison_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "WorkforceForkComparison_userId_createdAt_idx" ON "WorkforceForkComparison"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "WorkforceForkComparison_interviewId_idx" ON "WorkforceForkComparison"("interviewId");
CREATE INDEX IF NOT EXISTS "WorkforceForkComparison_orgId_verdict_idx" ON "WorkforceForkComparison"("orgId", "verdict");
