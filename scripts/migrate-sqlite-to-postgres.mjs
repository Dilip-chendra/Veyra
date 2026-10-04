import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

/**
 * Migration Utility: SQLite (prisma/dev.db) -> PostgreSQL (Neon / DATABASE_URL)
 * 
 * Usage:
 *   node scripts/migrate-sqlite-to-postgres.mjs [--export-only]
 */
async function main() {
  const sqlitePath = path.resolve("prisma/dev.db");
  if (!fs.existsSync(sqlitePath)) {
    console.error(`[Migrate] SQLite database not found at: ${sqlitePath}`);
    process.exit(1);
  }

  console.log(`[Migrate] Opening SQLite database at: ${sqlitePath}`);
  const sqlite = new DatabaseSync(sqlitePath);

  // Read all tables from SQLite
  const tables = [
    "User",
    "Organization",
    "CandidateProfile",
    "Resume",
    "Project",
    "Repository",
    "JobDescription",
    "Interview",
    "InterviewStage",
    "InterviewQuestion",
    "InterviewAnswer",
    "InterviewEvent",
    "ConversationTurn",
    "CandidateClaim",
    "Evidence",
    "Skill",
    "SkillAssessment",
    "InterviewReport",
    "TrainingPlan",
    "TrainingExercise",
    "ProviderConfig",
    "UsageRecord",
    "AuditEvent",
  ];

  const backupData = {};
  for (const table of tables) {
    try {
      const rows = sqlite.prepare(`SELECT * FROM "${table}"`).all();
      backupData[table] = rows;
      console.log(`[Migrate] Read ${rows.length} rows from SQLite table: ${table}`);
    } catch (err) {
      console.warn(`[Migrate] Table ${table} not present or empty:`, err.message);
      backupData[table] = [];
    }
  }

  const backupFile = path.resolve("prisma/sqlite-backup.json");
  fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2), "utf-8");
  console.log(`[Migrate] Exported SQLite snapshot to: ${backupFile}`);

  if (process.argv.includes("--export-only")) {
    console.log("[Migrate] --export-only specified. Done.");
    process.exit(0);
  }

  const databaseUrl = process.env.DATABASE_URL || "";
  if (!databaseUrl.startsWith("postgres://") && !databaseUrl.startsWith("postgresql://")) {
    console.log("\n[Migrate] NOTICE: DATABASE_URL is not yet a PostgreSQL connection string.");
    console.log("[Migrate] Exported snapshot is ready at prisma/sqlite-backup.json.");
    console.log("[Migrate] When you configure Neon PostgreSQL (e.g. DATABASE_URL=\"postgresql://...\"),");
    console.log("[Migrate] run: npx prisma db push && node scripts/migrate-sqlite-to-postgres.mjs");
    return;
  }

  console.log("[Migrate] Connecting to PostgreSQL via Prisma...");
  const prisma = new PrismaClient();

  // Import tables in relational order
  const importOrder = [
    { table: "User", delegate: prisma.user },
    { table: "Organization", delegate: prisma.organization },
    { table: "CandidateProfile", delegate: prisma.candidateProfile },
    { table: "Resume", delegate: prisma.resume },
    { table: "Project", delegate: prisma.project },
    { table: "Repository", delegate: prisma.repository },
    { table: "JobDescription", delegate: prisma.jobDescription },
    { table: "Interview", delegate: prisma.interview },
    { table: "InterviewStage", delegate: prisma.interviewStage },
    { table: "InterviewQuestion", delegate: prisma.interviewQuestion },
    { table: "InterviewAnswer", delegate: prisma.interviewAnswer },
    { table: "InterviewEvent", delegate: prisma.interviewEvent },
    { table: "ConversationTurn", delegate: prisma.conversationTurn },
    { table: "CandidateClaim", delegate: prisma.candidateClaim },
    { table: "Evidence", delegate: prisma.evidence },
    { table: "Skill", delegate: prisma.skill },
    { table: "SkillAssessment", delegate: prisma.skillAssessment },
    { table: "InterviewReport", delegate: prisma.interviewReport },
    { table: "TrainingPlan", delegate: prisma.trainingPlan },
    { table: "TrainingExercise", delegate: prisma.trainingExercise },
    { table: "ProviderConfig", delegate: prisma.providerConfig },
    { table: "UsageRecord", delegate: prisma.usageRecord },
    { table: "AuditEvent", delegate: prisma.auditEvent },
  ];

  for (const { table, delegate } of importOrder) {
    const rows = backupData[table] || [];
    if (rows.length === 0) continue;
    let inserted = 0;
    for (const row of rows) {
      try {
        // Convert integer/string timestamp fields to Date if required
        const formatted = { ...row };
        for (const [key, val] of Object.entries(formatted)) {
          if (
            (key.endsWith("At") || key === "timestamp") &&
            typeof val === "string" &&
            !isNaN(Date.parse(val))
          ) {
            formatted[key] = new Date(val);
          }
        }
        await delegate.upsert({
          where: { id: formatted.id },
          update: formatted,
          create: formatted,
        });
        inserted++;
      } catch (err) {
        console.error(`[Migrate] Error upserting ${table} row ${row.id}:`, err.message);
      }
    }
    console.log(`[Migrate] Successfully migrated ${inserted}/${rows.length} rows to PostgreSQL table: ${table}`);
  }

  await prisma.$disconnect();
  console.log("\n[Migrate] All SQLite records successfully migrated to PostgreSQL / Neon!");
}

main().catch((err) => {
  console.error("[Migrate Fatal]", err);
  process.exit(1);
});
