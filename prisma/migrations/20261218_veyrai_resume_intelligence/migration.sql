-- Veyrai Non-Destructive Additive Migration: Resume Intelligence, Cartesia AI Control Plane & Partner API
-- Strictly additive; preserves all existing tables, users, interviews, jobs, organizations, and Codex ResumeReview rows.

CREATE TABLE IF NOT EXISTS "ResumeIntelligenceDocument" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "legacyResumeId" TEXT,
  "title" TEXT NOT NULL DEFAULT 'Untitled Resume',
  "filename" TEXT NOT NULL DEFAULT 'resume.txt',
  "mimeType" TEXT NOT NULL DEFAULT 'text/plain',
  "fileSizeBytes" INTEGER NOT NULL DEFAULT 0,
  "extractionMethod" TEXT NOT NULL DEFAULT 'MANUAL_PASTE',
  "extractionQuality" INTEGER NOT NULL DEFAULT 100,
  "rawText" TEXT NOT NULL,
  "sanitizedText" TEXT NOT NULL,
  "promptInjectionFlagsJson" TEXT NOT NULL DEFAULT '[]',
  "parsedSectionsJson" TEXT NOT NULL DEFAULT '{}',
  "sourceHash" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "ResumeIntelligenceDocument_user_created_idx"
  ON "ResumeIntelligenceDocument"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ResumeIntelligenceDocument_org_created_idx"
  ON "ResumeIntelligenceDocument"("orgId", "createdAt");

CREATE TABLE IF NOT EXISTS "ResumeIntelligenceAnalysis" (
  "id" TEXT PRIMARY KEY,
  "documentId" TEXT NOT NULL REFERENCES "ResumeIntelligenceDocument"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "mode" TEXT NOT NULL DEFAULT 'GENERAL',
  "targetRoleKey" TEXT,
  "targetRoleTitle" TEXT,
  "jobTitle" TEXT,
  "companyName" TEXT,
  "jdText" TEXT,
  "overallScore" INTEGER NOT NULL DEFAULT 0,
  "gradeLabel" TEXT NOT NULL DEFAULT 'Needs Work',
  "atsCompatibilityScore" INTEGER NOT NULL DEFAULT 0,
  "dimensionScoresJson" TEXT NOT NULL DEFAULT '{}',
  "matchedKeywordsJson" TEXT NOT NULL DEFAULT '[]',
  "missingKeywordsJson" TEXT NOT NULL DEFAULT '[]',
  "weakBulletRewritesJson" TEXT NOT NULL DEFAULT '[]',
  "verificationSummaryJson" TEXT NOT NULL DEFAULT '{}',
  "roadmapJson" TEXT NOT NULL DEFAULT '{}',
  "recommendedRolesJson" TEXT NOT NULL DEFAULT '[]',
  "evaluationSource" TEXT NOT NULL DEFAULT 'DETERMINISTIC_RUBRIC',
  "evaluationProvider" TEXT NOT NULL DEFAULT 'VeyraiResumeEngine',
  "evaluationModel" TEXT NOT NULL DEFAULT 'deterministic-ats-rubric-v2',
  "rubricVersion" TEXT NOT NULL DEFAULT '2026-12-18-v2',
  "promptInjectionDetected" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "ResumeIntelligenceAnalysis_user_created_idx"
  ON "ResumeIntelligenceAnalysis"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ResumeIntelligenceAnalysis_doc_created_idx"
  ON "ResumeIntelligenceAnalysis"("documentId", "createdAt");
CREATE INDEX IF NOT EXISTS "ResumeIntelligenceAnalysis_org_created_idx"
  ON "ResumeIntelligenceAnalysis"("orgId", "createdAt");

CREATE TABLE IF NOT EXISTS "ResumeVersionSnapshot" (
  "id" TEXT PRIMARY KEY,
  "documentId" TEXT NOT NULL REFERENCES "ResumeIntelligenceDocument"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "versionNumber" INTEGER NOT NULL DEFAULT 1,
  "label" TEXT NOT NULL DEFAULT 'Draft v1',
  "templateId" TEXT NOT NULL DEFAULT 'EXECUTIVE_GOLD',
  "structuredDataJson" TEXT NOT NULL DEFAULT '{}',
  "renderedText" TEXT NOT NULL,
  "scoreSnapshot" INTEGER,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "ResumeVersionSnapshot_doc_version_idx"
  ON "ResumeVersionSnapshot"("documentId", "versionNumber");
CREATE INDEX IF NOT EXISTS "ResumeVersionSnapshot_user_created_idx"
  ON "ResumeVersionSnapshot"("userId", "createdAt");

CREATE TABLE IF NOT EXISTS "ResumeAdvisorSession" (
  "id" TEXT PRIMARY KEY,
  "documentId" TEXT NOT NULL REFERENCES "ResumeIntelligenceDocument"("id") ON DELETE CASCADE,
  "analysisId" TEXT,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "agentId" TEXT,
  "agentName" TEXT NOT NULL DEFAULT 'Veyrai Resume Advisor',
  "callId" TEXT,
  "llmModel" TEXT NOT NULL DEFAULT 'gpt-5.4-mini',
  "transportMode" TEXT NOT NULL DEFAULT 'CARTESIA_MANAGED_AGENT',
  "consentAccepted" BOOLEAN NOT NULL DEFAULT FALSE,
  "redactionMode" BOOLEAN NOT NULL DEFAULT TRUE,
  "status" TEXT NOT NULL DEFAULT 'INITIALIZING',
  "transcriptJson" TEXT NOT NULL DEFAULT '[]',
  "summaryJson" TEXT NOT NULL DEFAULT '{}',
  "durationSeconds" INTEGER NOT NULL DEFAULT 0,
  "startedAt" TIMESTAMPTZ,
  "endedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "ResumeAdvisorSession_user_created_idx"
  ON "ResumeAdvisorSession"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "ResumeAdvisorSession_doc_created_idx"
  ON "ResumeAdvisorSession"("documentId", "createdAt");

CREATE TABLE IF NOT EXISTS "AIPolicyConfig" (
  "id" TEXT PRIMARY KEY,
  "scopeKey" TEXT NOT NULL UNIQUE,
  "cartesiaOnlyMode" BOOLEAN NOT NULL DEFAULT TRUE,
  "allowExternalInference" BOOLEAN NOT NULL DEFAULT FALSE,
  "emergencyKillSwitch" BOOLEAN NOT NULL DEFAULT FALSE,
  "defaultVoiceModel" TEXT NOT NULL DEFAULT 'gpt-5.4-mini',
  "taskRoutingJson" TEXT NOT NULL DEFAULT '{}',
  "approvedExternalProvidersJson" TEXT NOT NULL DEFAULT '[]',
  "dailySoftBudgetUsd" DOUBLE PRECISION NOT NULL DEFAULT 10.0,
  "monthlyHardCapUsd" DOUBLE PRECISION NOT NULL DEFAULT 100.0,
  "updatedByUserId" TEXT,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO "AIPolicyConfig" (
  "id",
  "scopeKey",
  "cartesiaOnlyMode",
  "allowExternalInference",
  "emergencyKillSwitch",
  "defaultVoiceModel",
  "taskRoutingJson"
) VALUES (
  'global',
  'global',
  TRUE,
  FALSE,
  FALSE,
  'gpt-5.4-mini',
  '{"LIVE_VOICE_TURN":"gpt-5.4-mini","TECHNICAL_DEEP_DIVE":"claude-sonnet-5","LOW_LATENCY_FOLLOWUP":"gemini-3.5-flash-lite","RESUME_ADVISOR_VOICE":"gpt-5.4-mini","TEXT_RESUME_SCORING":"deterministic-ats-rubric-v2","TEXT_EVALUATION":"deterministic-rubric-v4"}'
)
ON CONFLICT ("scopeKey") DO NOTHING;

CREATE TABLE IF NOT EXISTS "AIExecutionTrace" (
  "id" TEXT PRIMARY KEY,
  "traceId" TEXT NOT NULL UNIQUE,
  "taskType" TEXT NOT NULL,
  "workflow" TEXT NOT NULL,
  "userId" TEXT,
  "orgId" TEXT,
  "entityId" TEXT,
  "requestedProvider" TEXT NOT NULL,
  "actualProvider" TEXT NOT NULL,
  "actualModel" TEXT NOT NULL,
  "evaluationSource" TEXT NOT NULL,
  "policyOutcome" TEXT NOT NULL,
  "blockedReason" TEXT,
  "promptVersion" TEXT NOT NULL DEFAULT 'v1',
  "rubricVersion" TEXT,
  "latencyMs" INTEGER NOT NULL DEFAULT 0,
  "estimatedCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "AIExecutionTrace_workflow_created_idx"
  ON "AIExecutionTrace"("workflow", "createdAt");
CREATE INDEX IF NOT EXISTS "AIExecutionTrace_outcome_created_idx"
  ON "AIExecutionTrace"("policyOutcome", "createdAt");
CREATE INDEX IF NOT EXISTS "AIExecutionTrace_org_created_idx"
  ON "AIExecutionTrace"("orgId", "createdAt");

CREATE TABLE IF NOT EXISTS "PartnerApiKey" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "keyPrefix" TEXT NOT NULL,
  "keyHash" TEXT NOT NULL UNIQUE,
  "scopesJson" TEXT NOT NULL DEFAULT '["interviews:read","resume:analyze"]',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "webhookUrl" TEXT,
  "webhookSecretHash" TEXT,
  "monthlyQuota" INTEGER NOT NULL DEFAULT 1000,
  "monthlyUsed" INTEGER NOT NULL DEFAULT 0,
  "lastUsedAt" TIMESTAMPTZ,
  "rotatedFromId" TEXT,
  "createdByUserId" TEXT NOT NULL,
  "revokedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS "PartnerApiKey_org_status_idx"
  ON "PartnerApiKey"("orgId", "status");
