import dotenv from "dotenv";
dotenv.config();

import { db } from "../src/lib/db.ts";

async function main() {
  const jobs = await db.job.findMany({
    select: {
      id: true,
      title: true,
      slug: true,
      location: true,
      workMode: true,
      streetAddress: true,
      addressLocality: true,
      addressRegion: true,
      postalCode: true,
      addressCountry: true,
      applicantLocationRequirements: true,
      company: {
        select: {
          name: true,
          slug: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  console.log(`Total jobs in DB: ${jobs.length}`);
  jobs.forEach((j, i) => {
    console.log(`\n[${i + 1}] ${j.slug}`);
    console.log(`     Title: ${j.title}`);
    console.log(`     Company: ${j.company.name}`);
    console.log(`     WorkMode: ${j.workMode} | Location: ${j.location}`);
    console.log(`     Locality: ${j.addressLocality} | Region: ${j.addressRegion} | Street: ${j.streetAddress || "(none)"} | PIN: ${j.postalCode || "(none)"}`);
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
