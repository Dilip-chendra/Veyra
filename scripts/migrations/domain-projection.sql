-- Apply independently on the dedicated Analytics and Assessments databases only.
-- Never run this script through the application Worker.
CREATE TABLE IF NOT EXISTS "VeyraiDomainProjection" (
  "key" text PRIMARY KEY,
  "sourceAt" timestamptz NOT NULL,
  "payload" jsonb NOT NULL,
  "refreshedAt" timestamptz NOT NULL DEFAULT now()
);

-- A point-in-time observation from authenticated provider metrics or recovery verification.
CREATE TABLE IF NOT EXISTS "VeyraiInfrastructureObservation" (
  "projectId" text PRIMARY KEY,
  "observedAt" timestamptz NOT NULL,
  "metrics" jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS "VeyraiInfrastructureDaily" (
  "projectId" text NOT NULL,
  "day" date NOT NULL,
  "observedAt" timestamptz NOT NULL,
  "metrics" jsonb NOT NULL,
  PRIMARY KEY ("projectId", "day")
);
