-- Veyrai DELTA — Adaptive Skill Verification Infrastructure Migration (2026-12-20)
-- Strictly additive & non-destructive: preserves all existing production tables and records.

CREATE TABLE IF NOT EXISTS "SkillDefinition" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "displayName" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "proficiencyLevelsJson" TEXT NOT NULL DEFAULT '{}',
  "supportedMethodsJson" TEXT NOT NULL DEFAULT '[]',
  "taxonomySource" TEXT NOT NULL DEFAULT 'VEYRAI_INTERNAL',
  "version" INTEGER NOT NULL DEFAULT 1,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "SkillDefinition_category_isActive_idx" ON "SkillDefinition"("category", "isActive");

CREATE TABLE IF NOT EXISTS "SkillRelationship" (
  "id" TEXT PRIMARY KEY,
  "fromSkillId" TEXT NOT NULL,
  "toSkillId" TEXT NOT NULL,
  "relationType" TEXT NOT NULL DEFAULT 'RELATED',
  "weight" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "SkillRelationship_fromSkillId_toSkillId_relationType_key" ON "SkillRelationship"("fromSkillId", "toSkillId", "relationType");
CREATE INDEX IF NOT EXISTS "SkillRelationship_fromSkillId_idx" ON "SkillRelationship"("fromSkillId");
CREATE INDEX IF NOT EXISTS "SkillRelationship_toSkillId_idx" ON "SkillRelationship"("toSkillId");

CREATE TABLE IF NOT EXISTS "AssessmentRubricVersion" (
  "id" TEXT PRIMARY KEY,
  "key" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "criteriaJson" TEXT NOT NULL DEFAULT '[]',
  "passingScore" INTEGER NOT NULL DEFAULT 70,
  "difficulty" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "isReviewed" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "CandidateSkillProfile" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "skillId" TEXT NOT NULL,
  "claimedLevel" TEXT NOT NULL DEFAULT 'NONE',
  "claimedSourcesJson" TEXT NOT NULL DEFAULT '[]',
  "observedLevel" TEXT NOT NULL DEFAULT 'NONE',
  "independentScore" DOUBLE PRECISION,
  "aiAssistedScore" DOUBLE PRECISION,
  "evidenceSufficiency" TEXT NOT NULL DEFAULT 'INSUFFICIENT',
  "verificationStatus" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  "humanReviewStatus" TEXT NOT NULL DEFAULT 'NONE',
  "lastAssessedAt" TIMESTAMP(3),
  "latestEvidenceAt" TIMESTAMP(3),
  "evidenceCount" INTEGER NOT NULL DEFAULT 0,
  "notes" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "CandidateSkillProfile_userId_skillId_key" ON "CandidateSkillProfile"("userId", "skillId");
CREATE INDEX IF NOT EXISTS "CandidateSkillProfile_userId_verificationStatus_idx" ON "CandidateSkillProfile"("userId", "verificationStatus");
CREATE INDEX IF NOT EXISTS "CandidateSkillProfile_skillId_observedLevel_idx" ON "CandidateSkillProfile"("skillId", "observedLevel");

CREATE TABLE IF NOT EXISTS "SkillEvidence" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "profileId" TEXT,
  "skillId" TEXT NOT NULL,
  "orgId" TEXT,
  "sourceType" TEXT NOT NULL,
  "sourceRecordId" TEXT,
  "sourceTable" TEXT,
  "taskTitle" TEXT NOT NULL,
  "collaborationMode" TEXT NOT NULL DEFAULT 'INDEPENDENT',
  "difficulty" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
  "evaluationMethod" TEXT NOT NULL DEFAULT 'DETERMINISTIC_RUBRIC',
  "rubricVersionId" TEXT,
  "observedScore" DOUBLE PRECISION,
  "proficiencyAwarded" TEXT NOT NULL DEFAULT 'NONE',
  "supportingQuotesJson" TEXT NOT NULL DEFAULT '[]',
  "executionArtifactsJson" TEXT NOT NULL DEFAULT '{}',
  "aiCollaborationMetricsJson" TEXT NOT NULL DEFAULT '{}',
  "assessmentConditionsJson" TEXT NOT NULL DEFAULT '{}',
  "limitations" TEXT NOT NULL DEFAULT '',
  "modelAttribution" TEXT,
  "isSelfReported" BOOLEAN NOT NULL DEFAULT false,
  "isVerified" BOOLEAN NOT NULL DEFAULT false,
  "humanReviewStatus" TEXT NOT NULL DEFAULT 'NONE',
  "expiresAt" TIMESTAMP(3),
  "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "SkillEvidence_userId_skillId_capturedAt_idx" ON "SkillEvidence"("userId", "skillId", "capturedAt");
CREATE INDEX IF NOT EXISTS "SkillEvidence_orgId_capturedAt_idx" ON "SkillEvidence"("orgId", "capturedAt");
CREATE INDEX IF NOT EXISTS "SkillEvidence_sourceRecordId_idx" ON "SkillEvidence"("sourceRecordId");

CREATE TABLE IF NOT EXISTS "EvidenceEvaluation" (
  "id" TEXT PRIMARY KEY,
  "evidenceId" TEXT NOT NULL,
  "rubricVersionId" TEXT,
  "evaluatorType" TEXT NOT NULL DEFAULT 'DETERMINISTIC',
  "evaluatorActorId" TEXT,
  "criteriaBreakdownJson" TEXT NOT NULL DEFAULT '[]',
  "score" DOUBLE PRECISION,
  "proficiencyLevel" TEXT NOT NULL DEFAULT 'NONE',
  "reasoning" TEXT NOT NULL DEFAULT '',
  "limitations" TEXT NOT NULL DEFAULT '',
  "modelAttribution" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "EvidenceEvaluation_evidenceId_idx" ON "EvidenceEvaluation"("evidenceId");

CREATE TABLE IF NOT EXISTS "EvidenceVerification" (
  "id" TEXT PRIMARY KEY,
  "evidenceId" TEXT NOT NULL,
  "orgId" TEXT,
  "verifierUserId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "decisionNotes" TEXT NOT NULL DEFAULT '',
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "EvidenceVerification_evidenceId_idx" ON "EvidenceVerification"("evidenceId");
CREATE INDEX IF NOT EXISTS "EvidenceVerification_orgId_status_idx" ON "EvidenceVerification"("orgId", "status");

CREATE TABLE IF NOT EXISTS "RoleSkillRequirement" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL,
  "createdByUserId" TEXT NOT NULL,
  "jobTitle" TEXT NOT NULL,
  "jobDescriptionText" TEXT NOT NULL DEFAULT '',
  "isApproved" BOOLEAN NOT NULL DEFAULT false,
  "approvedByUserId" TEXT,
  "approvedAt" TIMESTAMP(3),
  "requireFullReassessment" BOOLEAN NOT NULL DEFAULT false,
  "allowEvidenceReuse" BOOLEAN NOT NULL DEFAULT true,
  "maxEvidenceAgeDays" INTEGER NOT NULL DEFAULT 180,
  "allowAiAssistedEvidence" BOOLEAN NOT NULL DEFAULT false,
  "mandatoryIndependentSkillsJson" TEXT NOT NULL DEFAULT '[]',
  "requirementsJson" TEXT NOT NULL DEFAULT '[]',
  "rubricPolicyVersion" TEXT NOT NULL DEFAULT 'delta-policy-v1',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "RoleSkillRequirement_orgId_status_idx" ON "RoleSkillRequirement"("orgId", "status");

CREATE TABLE IF NOT EXISTS "ReviewedAssessmentModule" (
  "id" TEXT PRIMARY KEY,
  "slug" TEXT NOT NULL UNIQUE,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "category" TEXT NOT NULL,
  "coveredSkillsJson" TEXT NOT NULL DEFAULT '[]',
  "difficulty" TEXT NOT NULL DEFAULT 'INTERMEDIATE',
  "estimatedMinutes" INTEGER NOT NULL DEFAULT 20,
  "estimatedCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0.05,
  "assessmentMethod" TEXT NOT NULL DEFAULT 'EXECUTABLE_TEST',
  "collaborationMode" TEXT NOT NULL DEFAULT 'INDEPENDENT',
  "transferVariantOfId" TEXT,
  "transferType" TEXT,
  "tasksJson" TEXT NOT NULL DEFAULT '[]',
  "testCasesJson" TEXT NOT NULL DEFAULT '[]',
  "executionLimitsJson" TEXT NOT NULL DEFAULT '{}',
  "rubricVersionId" TEXT,
  "isReviewed" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "ReviewedAssessmentModule_category_isReviewed_idx" ON "ReviewedAssessmentModule"("category", "isReviewed");

CREATE TABLE IF NOT EXISTS "DeltaAssessmentPlan" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL,
  "roleRequirementId" TEXT NOT NULL,
  "candidateUserId" TEXT NOT NULL,
  "createdByUserId" TEXT,
  "idempotencyKey" TEXT,
  "policyDecisionJson" TEXT NOT NULL DEFAULT '[]',
  "acceptedEvidenceIdsJson" TEXT NOT NULL DEFAULT '[]',
  "outstandingSkillsJson" TEXT NOT NULL DEFAULT '[]',
  "selectedModulesJson" TEXT NOT NULL DEFAULT '[]',
  "reasonsJson" TEXT NOT NULL DEFAULT '[]',
  "estimatedMinutes" INTEGER NOT NULL DEFAULT 0,
  "estimatedFullMinutes" INTEGER NOT NULL DEFAULT 0,
  "estimatedCostUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "actualDurationSeconds" INTEGER,
  "actualCostUsd" DOUBLE PRECISION,
  "approvalStatus" TEXT NOT NULL DEFAULT 'DRAFT',
  "approvedByUserId" TEXT,
  "rubricPolicyVersion" TEXT NOT NULL DEFAULT 'delta-policy-v1',
  "status" TEXT NOT NULL DEFAULT 'PLANNED',
  "isPilotGroup" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "DeltaAssessmentPlan_orgId_idempotencyKey_key" ON "DeltaAssessmentPlan"("orgId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "DeltaAssessmentPlan_orgId_candidateUserId_idx" ON "DeltaAssessmentPlan"("orgId", "candidateUserId");
CREATE INDEX IF NOT EXISTS "DeltaAssessmentPlan_roleRequirementId_idx" ON "DeltaAssessmentPlan"("roleRequirementId");

CREATE TABLE IF NOT EXISTS "DeltaAssessmentSession" (
  "id" TEXT PRIMARY KEY,
  "planId" TEXT NOT NULL,
  "orgId" TEXT NOT NULL,
  "candidateUserId" TEXT NOT NULL,
  "partnerSessionId" TEXT,
  "interviewId" TEXT,
  "collaborationMode" TEXT NOT NULL DEFAULT 'INDEPENDENT',
  "moduleProgressJson" TEXT NOT NULL DEFAULT '{}',
  "submissionsJson" TEXT NOT NULL DEFAULT '[]',
  "aiCollaborationLogsJson" TEXT NOT NULL DEFAULT '[]',
  "executionResultsJson" TEXT NOT NULL DEFAULT '[]',
  "evidenceGeneratedIdsJson" TEXT NOT NULL DEFAULT '[]',
  "humanReviewStatus" TEXT NOT NULL DEFAULT 'NONE',
  "humanReviewerId" TEXT,
  "humanDecisionNotes" TEXT NOT NULL DEFAULT '',
  "finalScore" DOUBLE PRECISION,
  "status" TEXT NOT NULL DEFAULT 'CREATED',
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "DeltaAssessmentSession_planId_idx" ON "DeltaAssessmentSession"("planId");
CREATE INDEX IF NOT EXISTS "DeltaAssessmentSession_orgId_candidateUserId_idx" ON "DeltaAssessmentSession"("orgId", "candidateUserId");
CREATE INDEX IF NOT EXISTS "DeltaAssessmentSession_candidateUserId_status_idx" ON "DeltaAssessmentSession"("candidateUserId", "status");

CREATE TABLE IF NOT EXISTS "SkillCredential" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "orgId" TEXT,
  "credentialCode" TEXT NOT NULL UNIQUE,
  "title" TEXT NOT NULL,
  "format" TEXT NOT NULL DEFAULT 'VEYRAI_PORTABLE_V1',
  "skillSnapshotJson" TEXT NOT NULL DEFAULT '[]',
  "evidenceIdsJson" TEXT NOT NULL DEFAULT '[]',
  "signatureHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3)
);
CREATE INDEX IF NOT EXISTS "SkillCredential_userId_status_idx" ON "SkillCredential"("userId", "status");

CREATE TABLE IF NOT EXISTS "EvidenceSharingGrant" (
  "id" TEXT PRIMARY KEY,
  "candidateUserId" TEXT NOT NULL,
  "orgId" TEXT,
  "targetLabel" TEXT NOT NULL DEFAULT 'Authorized Reviewer',
  "grantTokenHash" TEXT NOT NULL UNIQUE,
  "scopeJson" TEXT NOT NULL DEFAULT '{}',
  "consentStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "lastAccessedAt" TIMESTAMP(3),
  "accessCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "EvidenceSharingGrant_candidateUserId_consentStatus_idx" ON "EvidenceSharingGrant"("candidateUserId", "consentStatus");
CREATE INDEX IF NOT EXISTS "EvidenceSharingGrant_orgId_consentStatus_idx" ON "EvidenceSharingGrant"("orgId", "consentStatus");
