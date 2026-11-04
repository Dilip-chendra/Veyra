import { test } from "node:test";
import assert from "node:assert/strict";
import { parseJobDescription } from "../src/lib/services/jobDescriptionParser.ts";
import { mapParsedJobDescription } from "../src/lib/services/jobFieldMapper.ts";
import { matchJobCategories } from "../src/lib/services/jobCategoryMatcher.ts";
import { detectDuplicateJob } from "../src/lib/services/jobDuplicateDetector.ts";

const MOCK_CATEGORIES = [
  { id: "cat-1", name: "Fresher Jobs", slug: "fresher-jobs" },
  { id: "cat-2", name: "Internships", slug: "internships" },
  { id: "cat-3", name: "Software Engineering Jobs", slug: "software-engineering" },
  { id: "cat-4", name: "AI/ML Jobs", slug: "ai-ml-jobs" },
  { id: "cat-5", name: "Data Science Jobs", slug: "data-science-jobs" },
  { id: "cat-6", name: "Frontend Developer Jobs", slug: "frontend-developer-jobs" },
  { id: "cat-7", name: "Backend Developer Jobs", slug: "backend-developer-jobs" },
  { id: "cat-8", name: "Full Stack Developer Jobs", slug: "full-stack-developer-jobs" },
  { id: "cat-9", name: "Remote Jobs", slug: "remote-jobs" },
  { id: "cat-10", name: "Graduate Trainee Jobs", slug: "graduate-trainee-jobs" },
];

test("Scenario 1: Complete numbered 16-section job description", () => {
  const input = `1. Job Title: Senior React Architect
2. Company: Acme Technologies
3. Company Website URL: https://acme.com
4. Category: Frontend Developer Jobs, Software Engineering Jobs
5. Work Mode: Remote
6. Experience Level: 5+ Years
7. Location: Bengaluru, India
8. Salary / Stipend: ₹25,00,000 - ₹35,00,000 / year
9. Official Application URL: https://acme.com/apply/123
10. About the Role:
We are looking for a Senior React Architect to lead our web engineering team.
11. Key Responsibilities:
- Lead architecture of web apps
- Mentor junior engineers
12. Eligibility & Required Qualifications:
- B.Tech or equivalent
- 5+ years experience
13. Required Technical Skills & Tools:
- React
- Next.js
- TypeScript
14. Preferred Qualifications:
- Experience with WebGL
15. Benefits & Perks:
- Health insurance
- Equity options
16. Custom Sections:
Bond / Notice Period: Immediate joiners preferred`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);
  const catMatches = matchJobCategories(parsed.metadata.category, input, MOCK_CATEGORIES);

  assert.equal(mapped.title, "Senior React Architect");
  assert.equal(mapped.companyName, "Acme Technologies");
  assert.equal(mapped.websiteUrl, "https://acme.com");
  assert.equal(mapped.workMode, "REMOTE");
  assert.equal(mapped.experienceLevel, "FIVE_PLUS");
  assert.equal(mapped.location, "Bengaluru, India");
  assert.equal(mapped.salaryRange, "₹25,00,000 - ₹35,00,000 / year");
  assert.equal(mapped.applicationUrl, "https://acme.com/apply/123");
  assert.equal(mapped.applicationType, "EXTERNAL");
  assert.ok(catMatches.matchedCategoryIds.includes("cat-6")); // Frontend
  assert.ok(catMatches.matchedCategoryIds.includes("cat-3")); // Software Engineering
  assert.ok(mapped.sections.some((s) => s.id === "responsibilities" && s.items.length >= 2));
  assert.ok(mapped.sections.some((s) => s.id === "requiredQualifications" && s.items.length >= 2));
  assert.ok(mapped.sections.some((s) => s.id === "requiredSkills" && s.items.length >= 3));
  assert.ok(mapped.sections.some((s) => s.id === "benefits" && s.items.length >= 2));
});

test("Scenario 2: Job description with no numbering (key-value + standard headers)", () => {
  const input = `Job Title: Backend Node.js Developer
Company: CloudScale Systems
Work Mode: Hybrid
Location: Pune, India
Salary: ₹14,00,000 - ₹20,00,000
Application URL: https://cloudscale.io/jobs/backend

Description:
Join our high-throughput microservices engineering team.

Responsibilities:
• Develop scalable REST and GraphQL APIs.
• Maintain high test coverage with Jest.

Requirements:
• 3+ years experience with Node.js and PostgreSQL.
• Strong knowledge of Redis caching.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.title, "Backend Node.js Developer");
  assert.equal(mapped.companyName, "CloudScale Systems");
  assert.equal(mapped.workMode, "HYBRID");
  assert.equal(mapped.location, "Pune, India");
  assert.equal(mapped.salaryRange, "₹14,00,000 - ₹20,00,000");
  assert.equal(mapped.applicationUrl, "https://cloudscale.io/jobs/backend");
  assert.ok(mapped.sections.find((s) => s.id === "responsibilities")?.items.length === 2);
});

test("Scenario 3: Job description with missing sections (never fabricate missing fields)", () => {
  const input = `Job Title: Python Developer Intern
Company: DataWorks
About the Role:
We need a Python intern to assist with data pipelines.
Responsibilities:
- Write Python scripts`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.title, "Python Developer Intern");
  assert.equal(mapped.companyName, "DataWorks");
  // Missing fields must be empty and marked NOT_PROVIDED
  assert.equal(mapped.websiteUrl, "");
  assert.equal(mapped.salaryRange, "");
  assert.equal(mapped.applicationUrl, "");
  assert.equal(mapped.applicationEmail, "");
  assert.equal(mapped.fieldStatuses.salaryRange.status, "NOT_PROVIDED");
  assert.equal(mapped.fieldStatuses.websiteUrl.status, "NOT_PROVIDED");
});

test("Scenario 4: Job description with multiple categories", () => {
  const input = `Job Title: Full Stack AI Engineer
Company: NeuroTech
Category:
- AI/ML Jobs
- Full Stack Developer Jobs
- Remote Jobs
Work Mode: Remote
About the Role: Build Generative AI interfaces with Python and React.`;

  const parsed = parseJobDescription(input);
  const catMatches = matchJobCategories(parsed.metadata.category, input, MOCK_CATEGORIES);

  assert.ok(catMatches.matchedCategoryIds.includes("cat-4")); // AI/ML
  assert.ok(catMatches.matchedCategoryIds.includes("cat-8")); // Full Stack
  assert.ok(catMatches.matchedCategoryIds.includes("cat-9")); // Remote
  assert.ok(catMatches.matchedCategoryIds.length >= 3);
});

test("Scenario 5: Job description containing several URLs", () => {
  const input = `Company: Stripe
Website: https://stripe.com
Careers Portal: https://stripe.com/careers
Official Application URL: https://stripe.com/jobs/apply/engineer-456
Documentation: https://docs.stripe.com
Title: Infrastructure Engineer`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.websiteUrl, "https://stripe.com");
  assert.equal(mapped.applicationUrl, "https://stripe.com/jobs/apply/engineer-456");
});

test("Scenario 6: Job description with irregular bullet points", () => {
  const input = `Job Title: QA Automation Engineer
Company: TestCorp
Key Responsibilities:
• Write Playwright tests
- Maintain CI/CD pipelines
* Collaborate with developers
1. Monitor production regressions
✔ Ensure zero defects`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);
  const respSection = mapped.sections.find((s) => s.id === "responsibilities");

  assert.ok(respSection);
  assert.equal(respSection.items.length, 5);
  assert.ok(respSection.items.includes("Write Playwright tests"));
  assert.ok(respSection.items.includes("Maintain CI/CD pipelines"));
  assert.ok(respSection.items.includes("Collaborate with developers"));
});

test("Scenario 7: Job description with Markdown formatting", () => {
  const input = `## **Job Title:** Senior DevOps Engineer
### **Company:** CloudNest Inc.
**Location:** Hyderabad, India
**Work Mode:** Hybrid

## About the Role
We are looking for a **Senior DevOps Engineer** to manage our AWS infrastructure.

### Technical Skills
* **Docker & Kubernetes**
* **Terraform**
* **AWS & GCP**`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.title, "Senior DevOps Engineer");
  assert.equal(mapped.companyName, "CloudNest Inc.");
  assert.equal(mapped.location, "Hyderabad, India");
  assert.equal(mapped.workMode, "HYBRID");
  const skills = mapped.sections.find((s) => s.id === "requiredSkills");
  assert.ok(skills && skills.items.length >= 3);
});

test("Scenario 8: Job description with custom sections (preserved in original order)", () => {
  const input = `Job Title: Embedded Software Intern
Company: IoT Global
About the Role: Work on microcontrollers.

Selection Process:
1. Online Coding Round
2. Technical Interview
3. HR Fitment

Equipment Provided:
- MacBook Pro M3
- IoT Development Board Kit`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  const selectionSec = mapped.sections.find((s) => /selection process/i.test(s.title));
  const equipmentSec = mapped.sections.find((s) => /equipment provided/i.test(s.title));

  assert.ok(selectionSec, "Custom section Selection Process must be preserved");
  assert.ok(equipmentSec, "Custom section Equipment Provided must be preserved");
});

test("Scenario 9: Job description containing explicit but unknown categories (never invent categories)", () => {
  const input = `Job Title: Blockchain Developer
Company: CryptoBlock
Category: Web3 Jobs, Quantum Computing Jobs, Smart Contracts
About the Role: Build smart contracts on Ethereum.`;

  const parsed = parseJobDescription(input);
  const catMatches = matchJobCategories(parsed.metadata.category, input, MOCK_CATEGORIES);

  // Unknown categories must not be invented into database IDs
  for (const id of catMatches.matchedCategoryIds) {
    assert.ok(MOCK_CATEGORIES.some((c) => c.id === id), "Every matched ID must be an actual DB ID");
  }
});

test("Scenario 10: Internship with duration and stipend", () => {
  const input = `Job Title: Machine Learning Intern
Company: DeepMind Lab
Internship Duration: 6 months
Stipend: ₹45,000 / month
About the Role: Research deep learning architectures.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.employmentType, "INTERNSHIP");
  assert.equal(mapped.salaryRange, "₹45,000 / month");
  assert.ok(mapped.sections.some((s) => /duration/i.test(s.title) || (s.content && /6 months/i.test(s.content))));
});

test("Scenario 11: Full-time job with salary range", () => {
  const input = `Position: Lead SDE
Company: FinTech Hub
Employment Type: Full-Time
Salary: ₹30,00,000 - ₹45,00,000 / year
About the Role: Core payment gateways.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.employmentType, "FULL_TIME");
  assert.equal(mapped.salaryRange, "₹30,00,000 - ₹45,00,000 / year");
});

test("Scenario 12: Remote opportunity detection", () => {
  const input = `Role: UI Designer
Company: RemoteFirst Studio
Location: Work From Home / Remote
About the Role: 100% remote working opportunity for designers across India.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);
  const catMatches = matchJobCategories(undefined, input, MOCK_CATEGORIES);

  assert.equal(mapped.workMode, "REMOTE");
  assert.ok(catMatches.matchedCategoryIds.includes("cat-9")); // Remote Jobs
});

test("Scenario 13: Hybrid opportunity detection", () => {
  const input = `Role: Java Developer
Company: Enterprise Systems
Work Arrangement: Hybrid (2 days in Bangalore office, 3 days home)
About the Role: Core Java microservices.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.workMode, "HYBRID");
});

test("Scenario 14: Onsite opportunity detection", () => {
  const input = `Role: Hardware Test Engineer
Company: Semiconductor Labs
Work Mode: On-site
Location: Chennai, India
About the Role: Physical lab testing of ASICs.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.workMode, "ONSITE");
  assert.equal(mapped.location, "Chennai, India");
});

test("Scenario 15: Direct email application mode detection", () => {
  const input = `Job Title: Content Marketing Executive
Company: StoryBrand
Apply via Email: careers@storybrand.io
About the Role: Email your resume and writing samples directly to our recruiting inbox.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.applicationType, "EMAIL");
  assert.equal(mapped.applicationEmail, "careers@storybrand.io");
  assert.equal(mapped.applicationUrl, "");
});

test("Scenario 16: External career portal application mode detection", () => {
  const input = `Job Title: Site Reliability Engineer
Company: Datadog
Official Application Link: https://careers.datadog.com/jobs/sre-123
About the Role: Manage kubernetes clusters.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.applicationType, "EXTERNAL");
  assert.equal(mapped.applicationUrl, "https://careers.datadog.com/jobs/sre-123");
});

test("Scenario 17: Referral-only opportunity mode detection", () => {
  const input = `Job Title: Senior Staff Architect
Company: Zycus
Referral Information: Exclusive referral-only opportunity. No direct public application link provided.
About the Role: High scale enterprise search.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.equal(mapped.applicationType, "REFERRAL_ONLY");
  assert.equal(mapped.hasReferral, true);
});

test("Scenario 18: Duplicate job detection by URL and title", () => {
  const existingJobs = [
    {
      id: "job-101",
      title: "Senior React Architect",
      slug: "acme-senior-react-architect",
      companyId: "comp-1",
      companyName: "Acme Technologies",
      applicationUrl: "https://acme.com/apply/123",
      status: "PUBLISHED",
      createdAt: new Date(),
    },
  ];

  // Test exact URL duplicate
  const urlDup = detectDuplicateJob(
    {
      title: "Staff Frontend Lead",
      companyName: "Other Corp",
      applicationUrl: "https://acme.com/apply/123",
    },
    existingJobs
  );
  assert.equal(urlDup.isDuplicate, true);
  assert.equal(urlDup.matchType, "URL_MATCH");

  // Test title + company duplicate
  const titleDup = detectDuplicateJob(
    {
      title: "Senior React Architect",
      companyName: "Acme Technologies",
      applicationUrl: "https://acme.com/apply/different-url",
    },
    existingJobs
  );
  assert.equal(titleDup.isDuplicate, true);
  assert.equal(titleDup.matchType, "EXACT_TITLE_AND_COMPANY");
});

test("Scenario 19: Invalid and incomplete content handled gracefully", () => {
  const input = `Random non-formatted text with no clear headers.
Some random lines that do not describe a job.`;

  const parsed = parseJobDescription(input);
  const mapped = mapParsedJobDescription(parsed);

  assert.ok(mapped);
  assert.equal(mapped.fieldStatuses.companyName.status, "NOT_PROVIDED");
  assert.equal(mapped.fieldStatuses.salaryRange.status, "NOT_PROVIDED");
  assert.equal(mapped.fieldStatuses.applicationUrl.status, "NOT_PROVIDED");
});

test("Scenario 20: Very long job description (3000+ words, multi-section performance)", () => {
  let longInput = `Job Title: Principal AI Systems Engineer\nCompany: GiantAI\nLocation: Bengaluru, India\n\nAbout the Role:\n`;
  for (let i = 0; i < 50; i++) {
    longInput += `Paragraph ${i}: We operate ultra-large distributed GPU clusters with PyTorch and CUDA optimizations for multi-modal foundational intelligence.\n`;
  }
  longInput += `\nKey Responsibilities:\n`;
  for (let i = 0; i < 30; i++) {
    longInput += `- Responsibility ${i}: Build high throughput distributed training infrastructure.\n`;
  }
  longInput += `\nRequired Qualifications:\n`;
  for (let i = 0; i < 20; i++) {
    longInput += `- Qualification ${i}: 10+ years experience in systems engineering and high performance computing.\n`;
  }

  const start = performance.now();
  const parsed = parseJobDescription(longInput);
  const mapped = mapParsedJobDescription(parsed);
  const duration = performance.now() - start;

  assert.equal(mapped.title, "Principal AI Systems Engineer");
  assert.equal(mapped.companyName, "GiantAI");
  assert.equal(mapped.location, "Bengaluru, India");
  assert.ok(duration < 100, `Parsing 3000+ words should take < 100ms, took ${duration.toFixed(2)}ms`);
  assert.ok(mapped.sections.find((s) => s.id === "responsibilities")?.items.length === 30);
  assert.ok(mapped.sections.find((s) => s.id === "requiredQualifications")?.items.length === 20);
});
