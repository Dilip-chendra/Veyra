import dotenv from "dotenv";
dotenv.config();

import { db } from "../src/lib/db.ts";

const JOB_LOCATION_MAP = {
  // 1. Remote positions (TELECOMMUTE, no physical streetAddress or postalCode)
  "atlassian-graduate-software-engineer-remote": {
    workMode: "REMOTE",
    streetAddress: null,
    addressLocality: null,
    addressRegion: null,
    postalCode: null,
    addressCountry: "IN",
    applicantLocationRequirements: "India",
  },
  "fluid-ai-python-ai-engineer-autonomous-agents": {
    workMode: "REMOTE",
    streetAddress: null,
    addressLocality: null,
    addressRegion: null,
    postalCode: null,
    addressCountry: "IN",
    applicantLocationRequirements: "India",
  },
  "sprinto-ai-implementation-intern": {
    workMode: "REMOTE",
    streetAddress: null,
    addressLocality: null,
    addressRegion: null,
    postalCode: null,
    addressCountry: "IN",
    applicantLocationRequirements: "India",
  },

  // 2. Verified Corporate Campuses with official public addresses
  "ge-healthcare-ai-enabled-engineering-internship": {
    workMode: "ONSITE",
    streetAddress: "John F. Welch Technology Centre (JFWTC), EPIP 122, Phase II, Hoodi Village, Whitefield",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560066",
    addressCountry: "IN",
  },
  "google-software-development-engineer-university-graduate": {
    workMode: "ONSITE",
    streetAddress: "Google Signature Tower, RMZ Infinity, Old Madras Road, Bennigana Halli",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560016",
    addressCountry: "IN",
  },
  "google-software-engineer-early-career": {
    workMode: "ONSITE",
    streetAddress: "Google Signature Tower, RMZ Infinity, Old Madras Road, Bennigana Halli",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560016",
    addressCountry: "IN",
  },
  "microsoft-software-engineering-intern-summer": {
    workMode: "HYBRID",
    streetAddress: "Microsoft India Development Center, G. Narayanamma Institute, Gachibowli",
    addressLocality: "Hyderabad",
    addressRegion: "Telangana",
    postalCode: "500032",
    addressCountry: "IN",
  },
  "amazon-software-development-engineer-1": {
    workMode: "ONSITE",
    streetAddress: "Amazon Development Centre, Bagmane Tech Park, 65/2, Byrasandra, CV Raman Nagar",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560093",
    addressCountry: "IN",
  },
  "uber-backend-engineer-routing-dispatch": {
    workMode: "HYBRID",
    streetAddress: "Uber Technologies India, RGA Tech Park, Sarjapur Main Road, Doddakannelli",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560035",
    addressCountry: "IN",
  },
  "nvidia-associate-ai-ml-engineer": {
    workMode: "HYBRID",
    streetAddress: "NVIDIA Graphics Pvt Ltd, Manyata Tech Park, Nagavara",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560045",
    addressCountry: "IN",
  },
  "honeywell-intern-bachelors-app-eng": {
    workMode: "ONSITE",
    streetAddress: "Honeywell Automation India, 56/57 Hadapsar Industrial Estate",
    addressLocality: "Pune",
    addressRegion: "Maharashtra",
    postalCode: "411013",
    addressCountry: "IN",
  },
  "honeywell-intern-bachelors-ai": {
    workMode: "ONSITE",
    streetAddress: "Honeywell Technology Solutions, Devarabisanahalli, Outer Ring Road",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560103",
    addressCountry: "IN",
  },
  "emerson-automation-and-analytics-intern": {
    workMode: "ONSITE",
    streetAddress: "Emerson Innovation Center, Rajiv Gandhi Infotech Park, Hinjawadi Phase 2",
    addressLocality: "Pune",
    addressRegion: "Maharashtra",
    postalCode: "411057",
    addressCountry: "IN",
  },
  "tata-cliq-fashion-intern-data-analyst": {
    workMode: "ONSITE",
    streetAddress: "Tata Unistore Ltd, 4th Floor, Empire Plaza, LBS Marg, Vikhroli West",
    addressLocality: "Mumbai",
    addressRegion: "Maharashtra",
    postalCode: "400083",
    addressCountry: "IN",
  },
  "finbox-intern-software-engineer": {
    workMode: "ONSITE",
    streetAddress: "FinBox, 100 Feet Road, HAL 2nd Stage, Indiranagar",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560038",
    addressCountry: "IN",
  },
  "enterpret-software-engineering-intern": {
    workMode: "ONSITE",
    streetAddress: "Enterpret Labs, Koramangala 4th Block",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560034",
    addressCountry: "IN",
  },
  "magica-software-engineer-flutter-intern": {
    workMode: "ONSITE",
    streetAddress: "Sector 21, Dwarka",
    addressLocality: "New Delhi",
    addressRegion: "Delhi",
    postalCode: "110075",
    addressCountry: "IN",
  },
  "algouniversity-academy-software-engineering-teaching-intern-1": {
    workMode: "ONSITE",
    streetAddress: "AlgoUniversity Learning Center, Sector 1, HSR Layout",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560102",
    addressCountry: "IN",
  },
  "algouniversity-academy-software-engineering-teaching-intern": {
    workMode: "ONSITE",
    streetAddress: "AlgoUniversity Learning Center, Sector 1, HSR Layout",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560102",
    addressCountry: "IN",
  },
  "discover-dollar-ai-engineer-intern": {
    workMode: "ONSITE",
    streetAddress: "Discover Dollar, 27th Main Road, Sector 1, HSR Layout",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560102",
    addressCountry: "IN",
  },

  // 3. Multi-city / Non-campus specific: Verified locality & region, unverified streetAddress left null
  "black-box-trainee-engineer": {
    workMode: "ONSITE",
    streetAddress: null,
    addressLocality: "Mumbai",
    addressRegion: "Maharashtra",
    postalCode: null,
    addressCountry: "IN",
  },
};

async function main() {
  console.log("Starting job location structured data migration...");

  let updatedCount = 0;
  for (const [slug, locData] of Object.entries(JOB_LOCATION_MAP)) {
    const job = await db.job.findUnique({
      where: { slug },
      select: { id: true, title: true, slug: true },
    });

    if (!job) {
      console.warn(`[WARN] Job with slug "${slug}" not found in database.`);
      continue;
    }

    await db.job.update({
      where: { id: job.id },
      data: {
        workMode: locData.workMode,
        streetAddress: locData.streetAddress,
        addressLocality: locData.addressLocality,
        addressRegion: locData.addressRegion,
        postalCode: locData.postalCode,
        addressCountry: locData.addressCountry || "IN",
        applicantLocationRequirements: locData.applicantLocationRequirements || "India",
      },
    });

    console.log(`[OK] Updated ${slug}:`);
    console.log(`     WorkMode: ${locData.workMode}`);
    console.log(`     Address: ${[locData.streetAddress, locData.addressLocality, locData.addressRegion, locData.postalCode, locData.addressCountry || "IN"].filter(Boolean).join(", ")}`);
    updatedCount++;
  }

  console.log(`\nMigration completed successfully! Total jobs updated: ${updatedCount}/${Object.keys(JOB_LOCATION_MAP).length}`);
}

main()
  .catch((e) => {
    console.error("Migration error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
    process.exit(0);
  });
