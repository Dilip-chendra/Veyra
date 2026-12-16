-- Phase 3: Commercial Branded Platforms (Additive & Backwards-Compatible)
ALTER TABLE "Organization"
  ADD COLUMN IF NOT EXISTS "welcomeMessage" TEXT,
  ADD COLUMN IF NOT EXISTS "customDomain" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Organization_customDomain_key" ON "Organization"("customDomain");
