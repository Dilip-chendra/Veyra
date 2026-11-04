const { PrismaClient } = require('@prisma/client');

function getDatabaseUrl() {
  const original = process.env.DATABASE_URL;
  if (!original) {
    throw new Error("DATABASE_URL is not set");
  }
  if (process.platform === "win32" && original.includes("ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech")) {
    return original
      .replace("ep-green-tree-b50u9l0u-pooler.c-7.us-east-2.aws.neon.tech", "3.141.122.14")
      + (original.includes("options=") ? "" : "&options=endpoint%3Dep-green-tree-b50u9l0u-pooler");
  }
  return original;
}

const db = new PrismaClient({
  datasources: { db: { url: getDatabaseUrl() } }
});

async function main() {
  console.log("Applying column additions on Neon PostgreSQL...");
  await db.$executeRawUnsafe(`ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "logoBackground" TEXT NOT NULL DEFAULT 'LIGHT'`);
  console.log("Job.logoBackground added.");
  
  await db.$executeRawUnsafe(`ALTER TABLE "Company" ADD COLUMN IF NOT EXISTS "logoBackground" TEXT DEFAULT 'LIGHT'`);
  console.log("Company.logoBackground added.");

  await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "LaunchOfferConfig" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'FOUNDER_LAUNCH_OFFER',
    "campaignName" TEXT NOT NULL DEFAULT 'VEYRAI FOUNDER''S LAUNCH OFFER',
    "primaryHeadline" TEXT NOT NULL DEFAULT 'Your Next Opportunity Shouldn''t Come With a Price Tag.',
    "supportingCopy" TEXT NOT NULL DEFAULT 'We''re building Veyrai to make career opportunities more accessible. As part of our early launch, explore eligible referral opportunities without paying referral access fees.',
    "badgeText" TEXT NOT NULL DEFAULT '100% FREE — LAUNCH OFFER',
    "ctaText" TEXT NOT NULL DEFAULT 'Explore Free Referrals',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endDate" TIMESTAMP(3),
    "excludedJobIds" TEXT NOT NULL DEFAULT '[]',
    "excludedCompanyIds" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  console.log("LaunchOfferConfig table verified.");

  const count = await db.job.count();
  console.log("Total active jobs in database:", count);

  const sample = await db.job.findFirst({
    select: {
      id: true,
      title: true,
      slug: true,
      logoBackground: true,
      company: {
        select: {
          name: true,
          logoBackground: true,
        }
      }
    }
  });
  console.log("Sample job query success:", sample);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Migration error:", err);
    process.exit(1);
  });
