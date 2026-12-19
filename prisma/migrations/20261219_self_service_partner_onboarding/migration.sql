-- Veyrai Self-Service Partner Onboarding Additive Migration (2026-12-19)
-- Strictly additive & non-destructive: preserves all existing organizations, users, interviews, jobs, and payments.

ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "websiteUrl" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "country" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "expectedLearners" TEXT;
ALTER TABLE "Organization" ADD COLUMN IF NOT EXISTS "onboardingSource" TEXT NOT NULL DEFAULT 'FOUNDER_PROVISIONED';
