/**
 * Authoritative Job Location & PostalAddress structured data resolver for Google JobPosting schema.
 * Complies strictly with Google Search Central guidelines:
 * https://developers.google.com/search/docs/appearance/structured-data/job-posting
 */

export interface StructuredJobLocation {
  streetAddress?: string | null;
  addressLocality?: string | null;
  addressRegion?: string | null;
  postalCode?: string | null;
  addressCountry?: string | null;
}

export interface JobLocationInput {
  workMode?: string | null;
  location?: string | null;
  streetAddress?: string | null;
  addressLocality?: string | null;
  addressRegion?: string | null;
  postalCode?: string | null;
  addressCountry?: string | null;
  applicantLocationRequirements?: string | null;
  company?: {
    name?: string | null;
    headquarters?: string | null;
  } | null;
}

export interface JobPostingLocationResult {
  jobLocation?: any; // Single Place, Array of Places, or undefined
  jobLocationType?: "TELECOMMUTE" | undefined;
  applicantLocationRequirements?: { "@type": "Country"; name: string } | undefined;
}

/**
 * Standard Indian States and Union Territories
 */
export const INDIAN_STATES: string[] = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Delhi",
  "Chandigarh",
  "Puducherry",
  "Jammu and Kashmir",
  "Ladakh",
];

/**
 * Known tech hub regions mapping city names to states
 */
export const CITY_REGION_MAP: Record<string, { city: string; region: string; defaultPin?: string }> = {
  bengaluru: { city: "Bengaluru", region: "Karnataka", defaultPin: "560103" },
  bangalore: { city: "Bengaluru", region: "Karnataka", defaultPin: "560103" },
  hyderabad: { city: "Hyderabad", region: "Telangana", defaultPin: "500081" },
  pune: { city: "Pune", region: "Maharashtra", defaultPin: "411057" },
  mumbai: { city: "Mumbai", region: "Maharashtra", defaultPin: "400051" },
  gurgaon: { city: "Gurugram", region: "Haryana", defaultPin: "122002" },
  gurugram: { city: "Gurugram", region: "Haryana", defaultPin: "122002" },
  noida: { city: "Noida", region: "Uttar Pradesh", defaultPin: "201301" },
  delhi: { city: "New Delhi", region: "Delhi", defaultPin: "110001" },
  "new delhi": { city: "New Delhi", region: "Delhi", defaultPin: "110001" },
  dwarka: { city: "New Delhi", region: "Delhi", defaultPin: "110075" },
  chennai: { city: "Chennai", region: "Tamil Nadu", defaultPin: "600096" },
  kolkata: { city: "Kolkata", region: "West Bengal", defaultPin: "700091" },
  ahmedabad: { city: "Ahmedabad", region: "Gujarat", defaultPin: "380015" },
  kochi: { city: "Kochi", region: "Kerala", defaultPin: "682042" },
  cochin: { city: "Kochi", region: "Kerala", defaultPin: "682042" },
  thiruvananthapuram: { city: "Thiruvananthapuram", region: "Kerala", defaultPin: "695581" },
  trivandrum: { city: "Thiruvananthapuram", region: "Kerala", defaultPin: "695581" },
  chandigarh: { city: "Chandigarh", region: "Chandigarh", defaultPin: "160019" },
  indore: { city: "Indore", region: "Madhya Pradesh", defaultPin: "452010" },
  coimbatore: { city: "Coimbatore", region: "Tamil Nadu", defaultPin: "641014" },
  jaipur: { city: "Jaipur", region: "Rajasthan", defaultPin: "302022" },
};

/**
 * Verified campus directory for prominent technology employers.
 * Only verified physical campuses are mapped.
 */
export const VERIFIED_EMPLOYER_CAMPUSES: Record<
  string,
  Record<string, { streetAddress: string; addressLocality: string; addressRegion: string; postalCode: string }>
> = {
  google: {
    bengaluru: {
      streetAddress: "Google Signature Tower, RMZ Infinity, Old Madras Road, Bennigana Halli",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560016",
    },
    hyderabad: {
      streetAddress: "Google India, DivyaSree Omega, Hitech City Road, Kondapur",
      addressLocality: "Hyderabad",
      addressRegion: "Telangana",
      postalCode: "500084",
    },
  },
  microsoft: {
    hyderabad: {
      streetAddress: "Microsoft India (R&D) Pvt Ltd, Microsoft Campus, Gachibowli",
      addressLocality: "Hyderabad",
      addressRegion: "Telangana",
      postalCode: "500032",
    },
    bengaluru: {
      streetAddress: "Microsoft India, Prestige Ferns Galaxy, Outer Ring Road, Bellandur",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560103",
    },
    noida: {
      streetAddress: "Microsoft India, Sovereign Capital Tower, Sector 62",
      addressLocality: "Noida",
      addressRegion: "Uttar Pradesh",
      postalCode: "201301",
    },
  },
  amazon: {
    hyderabad: {
      streetAddress: "Amazon Development Centre India, Financial District, Nanakramguda",
      addressLocality: "Hyderabad",
      addressRegion: "Telangana",
      postalCode: "500032",
    },
    bengaluru: {
      streetAddress: "Amazon India, World Trade Centre, 26/1 Dr. Rajkumar Road, Malleshwaram",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560055",
    },
  },
  uber: {
    hyderabad: {
      streetAddress: "Uber India Technology Centre, Knowledge City, Silpa Gram Craft Village, HITEC City",
      addressLocality: "Hyderabad",
      addressRegion: "Telangana",
      postalCode: "500081",
    },
    bengaluru: {
      streetAddress: "Uber Systems India, RMZ Ecoworld, Outer Ring Road, Bellandur",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560103",
    },
  },
  nvidia: {
    bengaluru: {
      streetAddress: "NVIDIA Graphics Pvt Ltd, Bagmane Tech Park, CV Raman Nagar",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560093",
    },
    pune: {
      streetAddress: "NVIDIA Development Centre, Panchshil Tech Park, Don Bosco High School Road, Yerwada",
      addressLocality: "Pune",
      addressRegion: "Maharashtra",
      postalCode: "411006",
    },
    hyderabad: {
      streetAddress: "NVIDIA India, Phoenix Tech Zone, Financial District, Nanakramguda",
      addressLocality: "Hyderabad",
      addressRegion: "Telangana",
      postalCode: "500032",
    },
  },
  honeywell: {
    bengaluru: {
      streetAddress: "Honeywell Technology Solutions, Devarabisanahalli, Outer Ring Road",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560103",
    },
    pune: {
      streetAddress: "Honeywell Automation India, 56/57 Hadapsar Industrial Estate",
      addressLocality: "Pune",
      addressRegion: "Maharashtra",
      postalCode: "411013",
    },
  },
  "ge healthcare": {
    bengaluru: {
      streetAddress: "John F. Welch Technology Centre (JFWTC), EPIP 122, Phase II, Hoodi Village, Whitefield",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560066",
    },
  },
  emerson: {
    pune: {
      streetAddress: "Emerson Innovation Center, Rajiv Gandhi Infotech Park, Hinjawadi Phase 2",
      addressLocality: "Pune",
      addressRegion: "Maharashtra",
      postalCode: "411057",
    },
  },
  "tata cliq fashion": {
    mumbai: {
      streetAddress: "Tata Unistore Ltd, 4th Floor, Empire Plaza, LBS Marg, Vikhroli West",
      addressLocality: "Mumbai",
      addressRegion: "Maharashtra",
      postalCode: "400083",
    },
  },
  "tata cliq": {
    mumbai: {
      streetAddress: "Tata Unistore Ltd, 4th Floor, Empire Plaza, LBS Marg, Vikhroli West",
      addressLocality: "Mumbai",
      addressRegion: "Maharashtra",
      postalCode: "400083",
    },
  },
  finbox: {
    bengaluru: {
      streetAddress: "FinBox, 100 Feet Road, HAL 2nd Stage, Indiranagar",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560038",
    },
  },
  enterpret: {
    bengaluru: {
      streetAddress: "Enterpret Labs, Koramangala 4th Block",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560034",
    },
  },
  magica: {
    "new delhi": {
      streetAddress: "Sector 21, Dwarka",
      addressLocality: "New Delhi",
      addressRegion: "Delhi",
      postalCode: "110075",
    },
    dwarka: {
      streetAddress: "Sector 21, Dwarka",
      addressLocality: "New Delhi",
      addressRegion: "Delhi",
      postalCode: "110075",
    },
  },
  "algouniversity academy": {
    bengaluru: {
      streetAddress: "AlgoUniversity Learning Center, Sector 1, HSR Layout",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560102",
    },
  },
  "discover dollar": {
    bengaluru: {
      streetAddress: "Discover Dollar, 27th Main Road, Sector 1, HSR Layout",
      addressLocality: "Bengaluru",
      addressRegion: "Karnataka",
      postalCode: "560102",
    },
  },
};

/**
 * Validates whether a postal code matches standard country rules (e.g. 6-digit for India)
 */
export function isValidPostalCode(postalCode?: string | null, countryCode: string = "IN"): boolean {
  if (!postalCode) return true; // optional
  const clean = postalCode.trim();
  if (!clean) return true;

  if (countryCode.toUpperCase() === "IN") {
    return /^[1-9][0-9]{5}$/.test(clean);
  }
  return clean.length >= 3 && clean.length <= 12;
}

/**
 * Parses raw location string into matched Indian city keys
 */
export function extractCityKeys(rawLocation: string): string[] {
  if (!rawLocation) return [];
  const text = rawLocation.toLowerCase();
  const keys: string[] = [];

  for (const key of Object.keys(CITY_REGION_MAP)) {
    // Avoid matching "delhi" if "new delhi" is matched
    if (key === "delhi" && text.includes("new delhi")) continue;

    const regex = new RegExp(`\\b${key}\\b`, "i");
    if (regex.test(text)) {
      keys.push(key);
    }
  }

  // De-duplicate synonyms like bangalore/bengaluru
  const normalized = new Set<string>();
  for (const k of keys) {
    if (k === "bangalore") normalized.add("bengaluru");
    else if (k === "gurgaon") normalized.add("gurugram");
    else if (k === "cochin") normalized.add("kochi");
    else if (k === "trivandrum") normalized.add("thiruvananthapuram");
    else normalized.add(k);
  }

  return Array.from(normalized);
}

/**
 * Resolves verified campus or city information for an employer
 */
export function getVerifiedCampusForCity(
  companyName: string | undefined | null,
  cityKey: string
): { streetAddress?: string; addressLocality: string; addressRegion: string; postalCode?: string } {
  const normCity = cityKey === "bangalore" ? "bengaluru" : cityKey;
  const companyKey = (companyName || "").trim().toLowerCase();

  // 1. Check verified company campus
  for (const [compPattern, campusMap] of Object.entries(VERIFIED_EMPLOYER_CAMPUSES)) {
    if (companyKey.includes(compPattern)) {
      if (campusMap[normCity]) {
        return campusMap[normCity];
      }
    }
  }

  // 2. Fall back to standard city & region mapping
  const cityInfo = CITY_REGION_MAP[normCity];
  if (cityInfo) {
    return {
      addressLocality: cityInfo.city,
      addressRegion: cityInfo.region,
      // Do not invent streetAddress if employer specific address is unknown!
    };
  }

  return {
    addressLocality: normCity.charAt(0).toUpperCase() + normCity.slice(1),
    addressRegion: "India",
  };
}

/**
 * Generates Google JobPosting compliant structured location properties.
 */
export function buildJobPostingLocationSchema(job: JobLocationInput): JobPostingLocationResult {
  const isRemote = job.workMode === "REMOTE";
  const applicantCountry = job.applicantLocationRequirements?.trim() || "India";

  // CASE 1: 100% Fully Remote Job
  if (isRemote) {
    // Per Google Search Central Guidelines:
    // When a job is performed 100% remotely:
    // 1. jobLocationType: "TELECOMMUTE"
    // 2. applicantLocationRequirements: specify eligible country/region
    // 3. DO NOT include jobLocation if there is no physical location required.
    // (Emitting an empty jobLocation triggers Google Search Console missing streetAddress/region/pin warnings).
    return {
      jobLocationType: "TELECOMMUTE",
      applicantLocationRequirements: {
        "@type": "Country",
        name: applicantCountry,
      },
      jobLocation: undefined,
    };
  }

  // CASE 2: Onsite or Hybrid Jobs with Granular Stored Address Columns
  if (job.streetAddress?.trim() || job.addressLocality?.trim() || job.postalCode?.trim()) {
    const address: any = {
      "@type": "PostalAddress",
      addressCountry: job.addressCountry?.trim() || "IN",
    };

    if (job.streetAddress?.trim()) address.streetAddress = job.streetAddress.trim();
    if (job.addressLocality?.trim()) address.addressLocality = job.addressLocality.trim();
    if (job.addressRegion?.trim()) address.addressRegion = job.addressRegion.trim();
    if (job.postalCode?.trim()) address.postalCode = job.postalCode.trim();

    return {
      jobLocation: {
        "@type": "Place",
        address,
      },
      jobLocationType: job.workMode === "HYBRID" ? "TELECOMMUTE" : undefined,
      applicantLocationRequirements:
        job.workMode === "HYBRID"
          ? {
              "@type": "Country",
              name: applicantCountry,
            }
          : undefined,
    };
  }

  // CASE 3: Onsite / Hybrid with Legacy location string
  const rawLocation = job.location?.trim() || "";
  const cityKeys = extractCityKeys(rawLocation);

  if (cityKeys.length > 0) {
    const places = cityKeys.map((cityKey) => {
      const verified = getVerifiedCampusForCity(job.company?.name, cityKey);
      const address: any = {
        "@type": "PostalAddress",
        addressLocality: verified.addressLocality,
        addressRegion: verified.addressRegion,
        addressCountry: job.addressCountry?.trim() || "IN",
      };

      if (verified.streetAddress) {
        address.streetAddress = verified.streetAddress;
      }
      if (verified.postalCode) {
        address.postalCode = verified.postalCode;
      }

      return {
        "@type": "Place",
        address,
      };
    });

    return {
      jobLocation: places.length === 1 ? places[0] : places,
      jobLocationType: job.workMode === "HYBRID" ? "TELECOMMUTE" : undefined,
      applicantLocationRequirements:
        job.workMode === "HYBRID"
          ? {
              "@type": "Country",
              name: applicantCountry,
            }
          : undefined,
    };
  }

  // CASE 4: Fallback for generic location string without matching city
  const fallbackAddress: any = {
    "@type": "PostalAddress",
    addressLocality: rawLocation || "Bengaluru",
    addressRegion: "Karnataka",
    addressCountry: job.addressCountry?.trim() || "IN",
  };

  return {
    jobLocation: {
      "@type": "Place",
      address: fallbackAddress,
    },
    jobLocationType: job.workMode === "HYBRID" ? "TELECOMMUTE" : undefined,
  };
}
