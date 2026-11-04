import assert from "node:assert";
import test from "node:test";
import { CompanyBrandingService } from "../src/lib/services/companyBrandingService.ts";

test("CompanyBrandingService discovers logo for Carousell Group with careers subdomain", async () => {
  const result = await CompanyBrandingService.discoverBranding({
    companyName: "Carousell Group",
    websiteUrl: "https://careers.carousell.com/",
  });
  assert.strictEqual(result.company.logoStatus, "FOUND");
  assert.ok(result.company.logoUrl);
  assert.ok(result.company.logoUrl.startsWith("data:image/"));
});

test("CompanyBrandingService discovers logo for Amazon with amazon.jobs", async () => {
  const result = await CompanyBrandingService.discoverBranding({
    companyName: "Amazon",
    websiteUrl: "https://www.amazon.jobs/",
  });
  assert.strictEqual(result.company.logoStatus, "FOUND");
  assert.ok(result.company.logoUrl);
  assert.ok(result.company.logoUrl.startsWith("data:image/"));
});

test("CompanyBrandingService discovers logo from company name only", async () => {
  const result = await CompanyBrandingService.discoverBranding({
    companyName: "Razorpay",
  });
  assert.strictEqual(result.company.logoStatus, "FOUND");
  assert.ok(result.company.logoUrl);
  assert.ok(result.company.logoUrl.startsWith("data:image/"));
});
