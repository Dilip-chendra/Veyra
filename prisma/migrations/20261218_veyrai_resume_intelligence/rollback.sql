-- Rollback for 20261218_veyrai_resume_intelligence (Staging recovery only; drops newly added tables)
DROP TABLE IF EXISTS "PartnerApiKey";
DROP TABLE IF EXISTS "AIExecutionTrace";
DROP TABLE IF EXISTS "AIPolicyConfig";
DROP TABLE IF EXISTS "ResumeAdvisorSession";
DROP TABLE IF EXISTS "ResumeVersionSnapshot";
DROP TABLE IF EXISTS "ResumeIntelligenceAnalysis";
DROP TABLE IF EXISTS "ResumeIntelligenceDocument";
