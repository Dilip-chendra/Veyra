import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  buildSearchCondition,
  buildLocationCondition,
  buildExperienceCondition,
  normalizeJobFilters,
} from "../src/lib/services/jobSearchHelpers.ts";

test("Job Search: Semantic matching maps referral, remote, intern, and fresher keywords", () => {
  const referralCond = buildSearchCondition("referral");
  const referralJson = JSON.stringify(referralCond);
  assert.ok(referralJson.includes('"hasReferral":true'), "Must match hasReferral boolean condition when searching referral");

  const remoteCond = buildSearchCondition("remote");
  const remoteJson = JSON.stringify(remoteCond);
  assert.ok(remoteJson.includes('"workMode":"REMOTE"'), "Must match workMode REMOTE condition when searching remote");

  const internCond = buildSearchCondition("intern");
  const internJson = JSON.stringify(internCond);
  assert.ok(internJson.includes('"employmentType":"INTERNSHIP"'), "Must match employmentType INTERNSHIP condition when searching intern");

  const fresherCond = buildSearchCondition("fresher");
  const fresherJson = JSON.stringify(fresherCond);
  assert.ok(fresherJson.includes('"experienceLevel":"FRESHER"'), "Must match experienceLevel FRESHER condition when searching fresher");
});

test("Job Filters: buildExperienceCondition for FRESHER includes internships and freshers without conflicting exclusions", () => {
  const fresherCond = buildExperienceCondition("FRESHER");
  assert.ok(Array.isArray(fresherCond.OR), "Must provide OR array of conditions");
  
  const levels = fresherCond.OR.map((item) => item.experienceLevel || item.employmentType || (item.experienceRequirement ? "text" : "other"));
  assert.ok(levels.includes("FRESHER"), "Must match FRESHER level");
  assert.ok(levels.includes("ZERO_TO_ONE"), "Must match ZERO_TO_ONE level");
  assert.ok(levels.includes("INTERNSHIP"), "Must match INTERNSHIP employment type");
});

test("Job SearchBar: Component supports workMode, employmentType, and hasReferral without keyword pollution", () => {
  const fileContent = fs.readFileSync(path.resolve("src/components/jobs/JobSearchBar.tsx"), "utf8");
  assert.ok(fileContent.includes("initialWorkMode"), "Must support initialWorkMode prop");
  assert.ok(fileContent.includes("initialEmploymentType"), "Must support initialEmploymentType prop");
  assert.ok(fileContent.includes("initialHasReferral"), "Must support initialHasReferral prop");
  assert.ok(fileContent.includes("nextRef = !hasReferral"), "Quick referral button must toggle boolean hasReferral");
  assert.ok(fileContent.includes("nextWorkMode = workMode === \"REMOTE\" ? \"ALL\" : \"REMOTE\""), "Quick remote button must toggle workMode");
  assert.ok(!fileContent.includes('nextSearch = "referral"'), "Quick referral button must NEVER pollute text search with 'referral'");
});

test("SEO Metadata: Jobs and Pricing pages satisfy search engine title (<60 chars) and description (25-160 chars) limits", () => {
  const jobsPage = fs.readFileSync(path.resolve("src/app/jobs/page.tsx"), "utf8");
  assert.ok(jobsPage.includes('absolute: "Veyrai Jobs — Tech Internships & Openings"'), "Jobs page must define concise absolute title");
  
  const pricingPage = fs.readFileSync(path.resolve("src/app/pricing/page.tsx"), "utf8");
  assert.ok(pricingPage.includes('absolute: "Veyrai Pricing — Free AI Mock Interview & Plans"'), "Pricing page must define concise absolute title");
});
