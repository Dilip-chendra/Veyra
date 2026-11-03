import assert from "node:assert/strict";
import {
  buildJobPostingLocationSchema,
  isValidPostalCode,
  INDIAN_STATES,
  CITY_REGION_MAP,
} from "../src/lib/data/jobPostalAddress.ts";

console.log("Running Job Location & JobPosting Structured Data Tests...\n");

// Test 1: Remote Job Posting Schema (Google Search Central Telecommute Compliance)
{
  console.log("Test 1: Remote job should emit TELECOMMUTE and applicant requirements, omitting physical jobLocation");
  const remoteResult = buildJobPostingLocationSchema({
    workMode: "REMOTE",
    location: "Remote (Anywhere in India)",
    applicantLocationRequirements: "India",
    company: { name: "Atlassian" },
  });

  assert.equal(remoteResult.jobLocationType, "TELECOMMUTE");
  assert.deepEqual(remoteResult.applicantLocationRequirements, {
    "@type": "Country",
    name: "India",
  });
  // Googlebot flags empty/incomplete jobLocation on remote jobs. jobLocation MUST be omitted.
  assert.equal(remoteResult.jobLocation, undefined, "Remote job without physical site must omit jobLocation");
  console.log("  [PASS] Remote job schema complies with Google Search Central guidelines.");
}

// Test 2: Onsite Job with Verified Physical Campus (GE HealthCare / Google / etc.)
{
  console.log("\nTest 2: Onsite job with verified campus outputs complete PostalAddress with all 5 fields");
  const geResult = buildJobPostingLocationSchema({
    workMode: "ONSITE",
    location: "Bengaluru, India",
    streetAddress: "John F. Welch Technology Centre (JFWTC), EPIP 122, Phase II, Hoodi Village, Whitefield",
    addressLocality: "Bengaluru",
    addressRegion: "Karnataka",
    postalCode: "560066",
    addressCountry: "IN",
    company: { name: "GE HealthCare" },
  });

  assert.ok(geResult.jobLocation, "jobLocation should be defined");
  assert.equal(geResult.jobLocation["@type"], "Place");
  const address = geResult.jobLocation.address;
  assert.equal(address["@type"], "PostalAddress");
  assert.equal(address.streetAddress, "John F. Welch Technology Centre (JFWTC), EPIP 122, Phase II, Hoodi Village, Whitefield");
  assert.equal(address.addressLocality, "Bengaluru");
  assert.equal(address.addressRegion, "Karnataka");
  assert.equal(address.postalCode, "560066");
  assert.equal(address.addressCountry, "IN");
  assert.equal(geResult.jobLocationType, undefined, "Onsite job should not be TELECOMMUTE");
  console.log("  [PASS] Verified campus output contains all required & recommended Google PostalAddress fields.");
}

// Test 3: Fallback from Known Employer Campus Registry (Auto-enrichment if DB fields are blank)
{
  console.log("\nTest 3: Automatic enrichment for known major employer campuses when fields not provided");
  const googleResult = buildJobPostingLocationSchema({
    workMode: "ONSITE",
    location: "Bengaluru, India",
    company: { name: "Google" },
  });

  assert.ok(googleResult.jobLocation);
  const addr = googleResult.jobLocation.address;
  assert.equal(addr.addressLocality, "Bengaluru");
  assert.equal(addr.addressRegion, "Karnataka");
  assert.equal(addr.postalCode, "560016");
  assert.ok(addr.streetAddress.includes("Google Signature Tower"));
  console.log("  [PASS] Auto-enrichment correctly resolves Google Bengaluru campus.");
}

// Test 4: Strict No-Fabrication Constraint (Unverified physical listings)
{
  console.log("\nTest 4: Listings without verified street address must NOT fabricate fake street/PIN");
  const unverifiedResult = buildJobPostingLocationSchema({
    workMode: "ONSITE",
    location: "Mumbai, India",
    company: { name: "Unknown Startup" },
  });

  assert.ok(unverifiedResult.jobLocation);
  const addr = unverifiedResult.jobLocation.address;
  assert.equal(addr.addressLocality, "Mumbai");
  assert.equal(addr.addressRegion, "Maharashtra");
  assert.equal(addr.addressCountry, "IN");
  // Crucial: Must NOT fabricate a street address or PIN code when unverified
  assert.equal(addr.streetAddress, undefined, "Must not fabricate streetAddress");
  assert.equal(addr.postalCode, undefined, "Must not fabricate postalCode");
  console.log("  [PASS] Unverified addresses strictly omit unverified streetAddress and postalCode.");
}

// Test 5: Hybrid Job Posting Schema
{
  console.log("\nTest 5: Hybrid job posting includes physical workplace and appropriate telecommute properties");
  const hybridResult = buildJobPostingLocationSchema({
    workMode: "HYBRID",
    location: "Hyderabad, India",
    streetAddress: "Microsoft India Development Center, G. Narayanamma Institute, Gachibowli",
    addressLocality: "Hyderabad",
    addressRegion: "Telangana",
    postalCode: "500032",
    addressCountry: "IN",
    applicantLocationRequirements: "India",
    company: { name: "Microsoft" },
  });

  assert.ok(hybridResult.jobLocation);
  assert.equal(hybridResult.jobLocation.address.addressLocality, "Hyderabad");
  assert.equal(hybridResult.jobLocation.address.addressRegion, "Telangana");
  assert.equal(hybridResult.jobLocation.address.postalCode, "500032");
  console.log("  [PASS] Hybrid job properly represents physical site.");
}

// Test 6: Indian Postal PIN Code Validation
{
  console.log("\nTest 6: 6-digit Indian PIN Code validation");
  // Valid Indian PINs (starts with 1-9, exactly 6 digits)
  assert.equal(isValidPostalCode("560066", "IN"), true);
  assert.equal(isValidPostalCode("110001", "IN"), true);
  assert.equal(isValidPostalCode("411057", "IN"), true);
  assert.equal(isValidPostalCode(" 560103 ", "IN"), true); // trimmed
  assert.equal(isValidPostalCode("", "IN"), true); // optional
  assert.equal(isValidPostalCode(null, "IN"), true); // optional

  // Invalid PINs
  assert.equal(isValidPostalCode("012345", "IN"), false, "Cannot start with 0");
  assert.equal(isValidPostalCode("56006", "IN"), false, "5 digits is invalid");
  assert.equal(isValidPostalCode("5600661", "IN"), false, "7 digits is invalid");
  assert.equal(isValidPostalCode("56006A", "IN"), false, "Letters invalid");
  assert.equal(isValidPostalCode("ABCDEF", "IN"), false, "Letters invalid");
  console.log("  [PASS] Indian PIN code validation strictly enforces 6-digit format.");
}

// Test 7: Indian States Registry Coverage
{
  console.log("\nTest 7: Indian States & UTs registry coverage");
  assert.ok(INDIAN_STATES.includes("Karnataka"));
  assert.ok(INDIAN_STATES.includes("Telangana"));
  assert.ok(INDIAN_STATES.includes("Maharashtra"));
  assert.ok(INDIAN_STATES.includes("Delhi"));
  assert.ok(INDIAN_STATES.includes("Tamil Nadu"));
  assert.ok(INDIAN_STATES.includes("Uttar Pradesh"));
  assert.ok(INDIAN_STATES.length >= 30);
  console.log(`  [PASS] Indian States registry contains ${INDIAN_STATES.length} valid states and UTs.`);
}

console.log("\n✅ ALL 7 JOB LOCATION STRUCTURED DATA TESTS PASSED!\n");
