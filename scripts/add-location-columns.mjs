import { db } from "../src/lib/db.ts";

async function main() {
  try {
    console.log("Adding location columns to Job table...");
    await db.$executeRawUnsafe(`ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "streetAddress" TEXT;`);
    await db.$executeRawUnsafe(`ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "addressLocality" TEXT;`);
    await db.$executeRawUnsafe(`ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "addressRegion" TEXT;`);
    await db.$executeRawUnsafe(`ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "postalCode" TEXT;`);
    await db.$executeRawUnsafe(`ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "addressCountry" TEXT DEFAULT 'IN';`);
    await db.$executeRawUnsafe(`ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "applicantLocationRequirements" TEXT DEFAULT 'India';`);

    console.log("Successfully verified/added location columns in PostgreSQL!");
    
    const result = await db.$queryRawUnsafe(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'Job' AND column_name IN ('streetAddress', 'addressLocality', 'addressRegion', 'postalCode', 'addressCountry', 'applicantLocationRequirements');
    `);
    console.log("Location columns verified:", result);
  } catch (err) {
    console.error("Migration error:", err);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

main();
