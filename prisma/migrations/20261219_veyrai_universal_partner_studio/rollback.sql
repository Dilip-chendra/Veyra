-- Non-destructive Rollback for Veyrai Universal Partner Studio (2026-12-19)
-- Drops only tables introduced in 20261219_veyrai_universal_partner_studio; leaves core tables & rows intact.

DROP TABLE IF EXISTS "PartnerEmailDraftTemplate" CASCADE;
DROP TABLE IF EXISTS "OrganizationProvisioningBlueprint" CASCADE;
DROP TABLE IF EXISTS "PartnerOnboardingImport" CASCADE;
DROP TABLE IF EXISTS "PartnerWebhookDelivery" CASCADE;
DROP TABLE IF EXISTS "PartnerWebhookEndpoint" CASCADE;
DROP TABLE IF EXISTS "PartnerAssessmentSession" CASCADE;
DROP TABLE IF EXISTS "PartnerCohort" CASCADE;
DROP TABLE IF EXISTS "AssessmentTemplate" CASCADE;
DROP TABLE IF EXISTS "PartnerConfigTemplate" CASCADE;
