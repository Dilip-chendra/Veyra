-- Rollback: 20270102_veyrai_workforce_studio
-- Cleanly removes ONLY the AI Workforce Studio tables in reverse dependency order.
-- Historical ForkExperiment, Interview, InterviewReport, AssessmentTemplate, and DELTA tables remain untouched.

DROP TABLE IF EXISTS "WorkforceForkComparison";
DROP TABLE IF EXISTS "WorkforceApprovalRequest";
DROP TABLE IF EXISTS "WorkforceSimulationRun";
DROP TABLE IF EXISTS "WorkforceWorkflowRevision";
DROP TABLE IF EXISTS "WorkforceWorkflow";
DROP TABLE IF EXISTS "WorkforceScenarioTemplate";
