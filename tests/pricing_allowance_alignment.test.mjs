import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SUBSCRIPTION_PLANS } from "../src/lib/services/entitlementService.ts";

const ROOT = process.cwd();

test("Pricing Card: Annual and Monthly Allowance Alignment in RazorpayPricingCards.tsx", () => {
  const fileContent = fs.readFileSync(
    path.join(ROOT, "src/components/checkout/RazorpayPricingCards.tsx"),
    "utf8"
  );

  // Check that the dynamic feature formatting logic exists
  assert.ok(
    fileContent.includes("isYearly"),
    "Component must check isYearly state"
  );
  assert.ok(
    fileContent.includes("Up to ${allowance} Full-Length Adaptive AI Interviews per year (${tier.interviewAllowance.monthly} / month)"),
    "Annual billing must format bullet to match annual allowance and display monthly allocation"
  );
  assert.ok(
    fileContent.includes("Up to ${allowance} Full-Length Adaptive AI Interviews per month"),
    "Monthly billing must format bullet to match monthly allowance"
  );
});

test("Subscription Plans: SUBSCRIPTION_PLANS reflects both monthly and annual allowances", () => {
  assert.equal(SUBSCRIPTION_PLANS.starter.monthlyInterviews, 8);
  assert.equal(SUBSCRIPTION_PLANS.starter.annualInterviews, 96);
  assert.ok(SUBSCRIPTION_PLANS.starter.features[0].includes("96/year"));

  assert.equal(SUBSCRIPTION_PLANS.pro.monthlyInterviews, 25);
  assert.equal(SUBSCRIPTION_PLANS.pro.annualInterviews, 300);
  assert.ok(SUBSCRIPTION_PLANS.pro.features[0].includes("300/year"));

  assert.equal(SUBSCRIPTION_PLANS.premium.monthlyInterviews, 60);
  assert.equal(SUBSCRIPTION_PLANS.premium.annualInterviews, 720);
  assert.ok(SUBSCRIPTION_PLANS.premium.features[0].includes("720/year"));
});
