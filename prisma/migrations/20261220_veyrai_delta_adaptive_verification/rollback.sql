-- Veyrai DELTA Rollback SQL (strictly drops only the 13 additive DELTA tables)
DROP TABLE IF EXISTS "EvidenceSharingGrant";
DROP TABLE IF EXISTS "SkillCredential";
DROP TABLE IF EXISTS "DeltaAssessmentSession";
DROP TABLE IF EXISTS "DeltaAssessmentPlan";
DROP TABLE IF EXISTS "ReviewedAssessmentModule";
DROP TABLE IF EXISTS "RoleSkillRequirement";
DROP TABLE IF EXISTS "EvidenceVerification";
DROP TABLE IF EXISTS "EvidenceEvaluation";
DROP TABLE IF EXISTS "SkillEvidence";
DROP TABLE IF EXISTS "CandidateSkillProfile";
DROP TABLE IF EXISTS "AssessmentRubricVersion";
DROP TABLE IF EXISTS "SkillRelationship";
DROP TABLE IF EXISTS "SkillDefinition";
