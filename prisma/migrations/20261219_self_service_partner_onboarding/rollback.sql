-- Non-destructive rollback for Veyrai Self-Service Partner Onboarding (optional)
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "onboardingSource";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "expectedLearners";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "country";
ALTER TABLE "Organization" DROP COLUMN IF EXISTS "websiteUrl";
