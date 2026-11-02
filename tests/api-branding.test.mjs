import test from "node:test";
import assert from "node:assert/strict";
import { CompanyBrandingService } from "../src/lib/services/companyBrandingService.ts";

test("Discovery with non-existent or invalid domain returns NOT_FOUND status gracefully", async () => {
  const result = await CompanyBrandingService.discoverBranding({
    jobUrl: "https://invalid-non-existent-domain-xyz-12345.com/job/1",
    companyName: "Acme Corporation",
  });

  assert.equal(result.success, true);
  assert.equal(result.company.logoStatus, "NOT_FOUND");
  assert.equal(result.company.name, "Acme Corporation");
  assert.equal(result.company.logoUrl, undefined);
  assert.ok(result.message.includes("Company logo not found"));
});

test("Discovery on ATS URL: Does not use ATS favicon", async () => {
  const result = await CompanyBrandingService.discoverBranding({
    jobUrl: "https://boards.greenhouse.io/nonexistentcorp/jobs/99999",
    companyName: "TestCorp",
  });

  assert.equal(result.atsDetected, true);
  if (result.company.logoUrl) {
    assert.equal(result.company.logoUrl.includes("greenhouse.io/favicon"), false);
  }
});
