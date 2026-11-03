import { db } from "../src/lib/db.ts";

async function main() {
  try {
    await db.$executeRawUnsafe(`ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "customSections" TEXT NOT NULL DEFAULT '[]';`);
    console.log("Successfully verified/added 'customSections' column in PostgreSQL!");
    
    // Also let's check columns
    const result = await db.$queryRawUnsafe(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'Job' AND column_name = 'customSections';
    `);
    console.log("Column verification:", result);
  } catch (err) {
    console.error("Migration error:", err);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

main();
