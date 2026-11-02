import test from "node:test";
import assert from "node:assert/strict";
import { CompanyBrandingService, getCompanyInitials } from "../src/lib/services/companyBrandingService.ts";

test("SSRF Protection: Rejects private and loopback addresses", async () => {
  const loopback = await CompanyBrandingService.validateSafeUrl("http://localhost:3000/careers");
  assert.equal(loopback.valid, false);

  const ipLoopback = await CompanyBrandingService.validateSafeUrl("http://127.0.0.1:8080/jobs");
  assert.equal(ipLoopback.valid, false);

  const awsMetadata = await CompanyBrandingService.validateSafeUrl("http://169.254.169.254/latest/meta-data");
  assert.equal(awsMetadata.valid, false);

  const private10 = await CompanyBrandingService.validateSafeUrl("http://10.0.0.1/admin");
  assert.equal(private10.valid, false);

  const private192 = await CompanyBrandingService.validateSafeUrl("http://192.168.1.1/dashboard");
  assert.equal(private192.valid, false);

  const invalidProto = await CompanyBrandingService.validateSafeUrl("file:///etc/passwd");
  assert.equal(invalidProto.valid, false);
});

test("SSRF Protection: Allows legitimate HTTPS public URLs", async () => {
  const legit = await CompanyBrandingService.validateSafeUrl("https://www.adobe.com");
  assert.equal(legit.valid, true);
  assert.equal(legit.url?.hostname, "www.adobe.com");
});

test("ATS Domain Detection: Identifies known recruitment boards", () => {
  assert.equal(CompanyBrandingService.isAtsDomain("boards.greenhouse.io"), true);
  assert.equal(CompanyBrandingService.isAtsDomain("jobs.lever.co"), true);
  assert.equal(CompanyBrandingService.isAtsDomain("company.myworkdayjobs.com"), true);
  assert.equal(CompanyBrandingService.isAtsDomain("adobe.com"), false);
  assert.equal(CompanyBrandingService.isAtsDomain("careers.microsoft.com"), false);
});

test("JobPosting JSON-LD Extraction: Priority 1 Structured Data", () => {
  const html = `
    <html>
      <head>
        <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "JobPosting",
          "title": "Senior Frontend Engineer",
          "hiringOrganization": {
            "@type": "Organization",
            "name": "Stripe",
            "sameAs": "https://stripe.com",
            "logo": "https://images.stripe.com/stripe-logo.png"
          }
        }
        </script>
      </head>
    </html>
  `;

  const extracted = CompanyBrandingService.extractJobPostingJsonLd(html, "https://boards.greenhouse.io/stripe/jobs/123");
  assert.ok(extracted);
  assert.equal(extracted.name, "Stripe");
  assert.equal(extracted.logoUrl, "https://images.stripe.com/stripe-logo.png");
  assert.equal(extracted.websiteUrl, "https://stripe.com/");
});

test("Website Branding Extraction: Priority 2 & 3 OpenGraph and Organization", () => {
  const html = `
    <html>
      <head>
        <meta property="og:logo" content="/assets/brand/figma-logo.svg" />
        <meta name="description" content="Figma is the leading collaborative design platform." />
        <script type="application/ld+json">
        {
          "@context": "https://schema.org",
          "@type": "Organization",
          "name": "Figma",
          "sameAs": ["https://www.linkedin.com/company/figma"]
        }
        </script>
      </head>
    </html>
  `;

  const extracted = CompanyBrandingService.extractWebsiteBranding(html, "https://www.figma.com");
  assert.ok(extracted);
  assert.equal(extracted.name, "Figma");
  assert.equal(extracted.logoUrl, "https://www.figma.com/assets/brand/figma-logo.svg");
  assert.equal(extracted.description, "Figma is the leading collaborative design platform.");
  assert.equal(extracted.linkedinUrl, "https://www.linkedin.com/company/figma");
});

test("Neutral Company Initials Generator", () => {
  assert.equal(getCompanyInitials("Adobe"), "AD");
  assert.equal(getCompanyInitials("Adobe Systems"), "AS");
  assert.equal(getCompanyInitials("Tata Consultancy Services"), "TC");
  assert.equal(getCompanyInitials("Google"), "GO");
  assert.equal(getCompanyInitials(""), "CO");
});

test("SVG Safety Validator: Rejects malicious scripts in logos", () => {
  const cleanSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="red" /></svg>`;
  assert.equal(CompanyBrandingService.isSafeSvg(cleanSvg), true);

  const maliciousSvg = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`;
  assert.equal(CompanyBrandingService.isSafeSvg(maliciousSvg), false);

  const eventHandlerSvg = `<svg onload="fetch('http://attacker.com')"></svg>`;
  assert.equal(CompanyBrandingService.isSafeSvg(eventHandlerSvg), false);
});
