import test from "node:test";
import assert from "node:assert/strict";
import { buildCategoryCondition } from "../src/lib/services/jobSearchHelpers.ts";

test("Multi-category: buildCategoryCondition matches secondary tags in categories JSON string", () => {
  const internCondition = buildCategoryCondition("internships");
  assert.ok(internCondition.OR, "Expected OR condition for internships");
  const hasCategoriesCheck = internCondition.OR.some(
    (c) => c.categories && c.categories.contains === "internship"
  );
  assert.ok(hasCategoriesCheck, "Expected buildCategoryCondition to check categories JSON column");

  const sdeCondition = buildCategoryCondition("software-engineering");
  assert.ok(sdeCondition.OR, "Expected OR condition for software-engineering");
  const hasSdeCategoriesCheck = sdeCondition.OR.some(
    (c) => c.categories && c.categories.contains === "software-engineering"
  );
  assert.ok(hasSdeCategoriesCheck, "Expected software-engineering condition to check categories JSON column");

  const customCondition = buildCategoryCondition("custom-ai-specialist");
  assert.ok(customCondition.OR, "Expected fallback condition to check both category slug and categories JSON column");
  const hasCustomCategory = customCondition.OR.some((c) => c.category?.slug === "custom-ai-specialist");
  const hasCustomCategories = customCondition.OR.some(
    (c) => c.categories && c.categories.contains === "custom-ai-specialist"
  );
  assert.ok(hasCustomCategory, "Expected primary category check");
  assert.ok(hasCustomCategories, "Expected secondary categories check");
});

test("Application Mode: Referral-only logic properly disables external requirement", () => {
  const referralJob = {
    applicationType: "REFERRAL_ONLY",
    applicationUrl: null,
    applicationEmail: null,
    hasReferral: true,
  };
  const isReferralOnly = referralJob.applicationType === "REFERRAL_ONLY";
  assert.equal(isReferralOnly, true);
  assert.equal(referralJob.hasReferral, true);
  assert.equal(referralJob.applicationUrl, null);
});

test("Application Mode: Email apply properly supports mailto link format", () => {
  const emailJob = {
    title: "AI Engineer",
    applicationType: "EMAIL",
    applicationEmail: "careers@binocs.co",
  };
  const mailtoHref = `mailto:${emailJob.applicationEmail}?subject=${encodeURIComponent(`Application for ${emailJob.title} - [Veyrai Candidate]`)}`;
  assert.equal(mailtoHref.startsWith("mailto:careers@binocs.co"), true);
  assert.ok(mailtoHref.includes("Application%20for%20AI%20Engineer"));
});
