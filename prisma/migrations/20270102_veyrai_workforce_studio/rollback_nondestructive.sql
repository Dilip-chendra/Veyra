-- Non-Destructive Rollback Strategy: 20270102_veyrai_workforce_studio
-- Preserves ALL user-generated WorkforceWorkflow, WorkforceSimulationRun,
-- WorkforceApprovalRequest, and WorkforceForkComparison records cleanly without DROP TABLE.
--
-- Step 1 (Worker / Application Layer): Set VEYRAI_MODULE_FLAGS feature flags to false:
--   "aiWorkforceStudio": false, "workforceForkV2": false, "workforceBoundaryV2": false,
--   "workforceRealModelExecution": false
--
-- Step 2 (Database Layer - Non-Destructive Freeze & Archive):
CREATE TABLE IF NOT EXISTS "WorkforceArchiveSnapshot" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sourceTable" TEXT NOT NULL,
  "rowId" TEXT NOT NULL,
  "userId" TEXT,
  "orgId" TEXT,
  "payloadJson" TEXT NOT NULL
);

INSERT INTO "WorkforceArchiveSnapshot" ("id", "sourceTable", "rowId", "userId", "orgId", "payloadJson")
SELECT
  'arc_wf_' || w."id",
  'WorkforceWorkflow',
  w."id",
  w."userId",
  w."orgId",
  row_to_json(w)::text
FROM "WorkforceWorkflow" w
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "WorkforceArchiveSnapshot" ("id", "sourceTable", "rowId", "userId", "orgId", "payloadJson")
SELECT
  'arc_run_' || r."id",
  'WorkforceSimulationRun',
  r."id",
  r."userId",
  r."orgId",
  row_to_json(r)::text
FROM "WorkforceSimulationRun" r
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "WorkforceArchiveSnapshot" ("id", "sourceTable", "rowId", "userId", "orgId", "payloadJson")
SELECT
  'arc_fork_' || f."id",
  'WorkforceForkComparison',
  f."id",
  f."userId",
  f."orgId",
  row_to_json(f)::text
FROM "WorkforceForkComparison" f
ON CONFLICT ("id") DO NOTHING;
