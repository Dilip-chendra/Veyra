-- Non-destructive rollback for P0 HA coordination & assessment checkpoints.
-- Does not alter existing User, Interview, InterviewReport, Organization, Job, or PaymentOrder tables.

DROP TABLE IF EXISTS "AssessmentCheckpoint";
DROP TABLE IF EXISTS "VeyraiHaIncidentLog";
DROP TABLE IF EXISTS "VeyraiHaAuthorityState";
