import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { CANONICAL_JOB_CATEGORIES } from "../src/lib/jobs/canonicalCategories.ts";
import { parseJobDescription } from "../src/lib/services/jobDescriptionParser.ts";
import { mapParsedJobDescription } from "../src/lib/services/jobFieldMapper.ts";
import { matchJobCategories } from "../src/lib/services/jobCategoryMatcher.ts";
import { detectDuplicateJob } from "../src/lib/services/jobDuplicateDetector.ts";
import { formatJobExperience, formatJobWorkMode, formatJobEmploymentType } from "../src/lib/data/jobFormatters.ts";
import {
  assertResetTargetAllowed,
  classifyTableForReset,
  getProtectedClassATableNames,
} from "../src/lib/db/databaseResetPolicy.ts";
import {
  inspectSystemBaselineIntegrity,
  repairSystemBaselineIntegrity,
} from "../src/lib/services/systemBaselineIntegrity.ts";

const CANONICAL_DB_CATEGORIES = CANONICAL_JOB_CATEGORIES.map((c) => ({
  id: c.id,
  name: c.name,
  slug: c.slug,
}));

test("P0 KLA Fixture: extracts all 5 explicit categories without fabricating workMode, batch year, salary, or deadline", () => {
  const klaInput = `Job Title: AI/ML Software Engineer Intern
Company: KLA
Company Website: https://www.kla.com
Category: AI/ML Jobs, Software Engineering Jobs, Generative AI Jobs, Data Science Jobs, Internship Jobs
Work Mode: Not Specified
Employment Type: Full-Time Internship
Experience Level: Students / Freshers
Salary / Stipend: Not Disclosed
Official Application URL: https://kla.wd1.myworkdayjobs.com/en-US/Search/job/AI-ML-Software-Engineer-Intern

About the Role:
Join KLA's AI/ML engineering group to design and deploy machine learning, generative AI, and semiconductor inspection analytics software.

Key Responsibilities:
- Build scalable ML inference pipelines in Python and PyTorch.
- Collaborate with software engineers to integrate LLM evaluation tooling.

Required Qualifications & Eligibility:
- Currently enrolled in B.Tech / M.Tech in Computer Science or related field.
- Strong foundation in data structures, algorithms, and applied ML.`;

  const parsed = parseJobDescription(klaInput);
  const mapped = mapParsedJobDescription(parsed);
  const catMatches = matchJobCategories(mapped.categoryText || parsed.metadata.category, klaInput, CANONICAL_DB_CATEGORIES);

  assert.equal(mapped.title, "AI/ML Software Engineer Intern");
  assert.equal(mapped.companyName, "KLA");
  assert.equal(mapped.workMode, "NOT_SPECIFIED", "Work mode must remain NOT_SPECIFIED rather than fabricated as ONSITE");
  assert.equal(formatJobWorkMode(mapped.workMode), "Work Mode Not Specified");
  assert.equal(mapped.employmentType, "INTERNSHIP");
  assert.equal(mapped.experienceLevel, "FRESHER");
  assert.equal(mapped.experienceRequirement, "Students / Freshers");
  assert.equal(mapped.graduationYear, "", "Must NEVER fabricate 2025-2026 batch year when absent");
  assert.equal(mapped.applicationDeadline, "", "Must NEVER fabricate deadline when absent");
  assert.equal(mapped.salaryRange, "Not Disclosed");
  assert.equal(formatJobExperience({ experienceLevel: mapped.experienceLevel, experienceRequirement: mapped.experienceRequirement }), "Students / Freshers");

  const slugs = catMatches.matchedCategories.map((c) => c.slug);
  assert.ok(slugs.includes("ai-ml-jobs"), "Expected AI/ML Jobs");
  assert.ok(slugs.includes("software-engineering"), "Expected Software Engineering Jobs");
  assert.ok(slugs.includes("generative-ai-jobs"), "Expected Generative AI Jobs");
  assert.ok(slugs.includes("data-science-jobs"), "Expected Data Science Jobs");
  assert.ok(slugs.includes("internships"), "Expected Internship Jobs -> internships");
  assert.equal(catMatches.unmatchedCategories.length, 0);
  assert.equal(catMatches.confidence, "HIGH");
});

test("Category Parser & Matcher: supports all category field synonyms, separators, hyphens, and aliases", () => {
  const cases = [
    {
      label: "Categories + semicolons + AI/ML alias",
      text: "Job Title: Applied Scientist\nCategories: AI/ML; GenAI; Data Scientist; Intern\nAbout the Role: Build agents.",
      expectedSlugs: ["ai-ml-jobs", "generative-ai-jobs", "data-science-jobs", "internships"],
    },
    {
      label: "Job Domain + pipes + LLM Engineer alias",
      text: "Job Title: Staff AI\nJob Domain: LLM Engineer | Artificial Intelligence | Machine Learning\nAbout the Role: Scale LLMs.",
      expectedSlugs: ["generative-ai-jobs", "ai-ml-jobs"],
    },
    {
      label: "Industry + bullet points + hyphenated Front-End/Full-Stack intact",
      text: "Job Title: UI Lead\nIndustry:\n• Front-End\n• Full-Stack Developer Jobs\n• Software Engineer\nAbout the Role: UI architecture.",
      expectedSlugs: ["frontend-developer-jobs", "full-stack-developer-jobs", "software-engineering"],
    },
    {
      label: "Markdown bold + table pipe delimiter + Cloud/Cyber",
      text: "**Job Categories:** Cloud & DevOps, Cybersecurity, QA & Testing\nJob Title: Platform Sec",
      expectedSlugs: ["cloud-devops-jobs", "cybersecurity-jobs", "qa-testing-jobs"],
    },
  ];

  for (const c of cases) {
    const parsed = parseJobDescription(c.text);
    const matches = matchJobCategories(parsed.metadata.category, c.text, CANONICAL_DB_CATEGORIES);
    const slugs = matches.matchedCategories.map((m) => m.slug);
    for (const s of c.expectedSlugs) {
      assert.ok(slugs.includes(s), `${c.label}: expected slug ${s}, got ${slugs.join(",")}`);
    }
  }
});

test("Category Matcher: separates recognized categories from unknown labels without inventing DB IDs", () => {
  const text = `Job Title: Robotics Perception Intern
Company: HoloBot
Job Category: AI/ML Jobs, Quantum Robotics Lab, Space Avionics, Internship Jobs
About the Role: Perception research.`;
  const parsed = parseJobDescription(text);
  const res = matchJobCategories(parsed.metadata.category, text, CANONICAL_DB_CATEGORIES);

  assert.ok(res.matchedCategoryIds.includes("cat_canonical_ai_ml"));
  assert.ok(res.matchedCategoryIds.includes("cat_canonical_internships"));
  assert.ok(res.unmatchedCategories.includes("Quantum Robotics Lab"));
  assert.ok(res.unmatchedCategories.includes("Space Avionics"));
  for (const id of res.matchedCategoryIds) {
    assert.ok(CANONICAL_DB_CATEGORIES.some((c) => c.id === id), `Invalid ID ${id} fabricated`);
  }
});

test("Regression Matrix: 30 varied job fixtures extract accurately without fabrication", () => {
  const templates = [
    ["Backend Go Engineer", "backend-developer-jobs", "REMOTE", "FULL_TIME", "THREE_TO_FIVE"],
    ["React Frontend Developer", "frontend-developer-jobs", "HYBRID", "FULL_TIME", "ONE_TO_THREE"],
    ["Full Stack MERN Intern", "full-stack-developer-jobs", "NOT_SPECIFIED", "INTERNSHIP", "FRESHER"],
    ["Generative AI Research Intern", "generative-ai-jobs", "REMOTE", "INTERNSHIP", "FRESHER"],
    ["Data Science Associate", "data-science-jobs", "HYBRID", "FULL_TIME", "ZERO_TO_ONE"],
    ["DevOps Kubernetes SRE", "cloud-devops-jobs", "REMOTE", "FULL_TIME", "THREE_TO_FIVE"],
    ["AppSec Cybersecurity Engineer", "cybersecurity-jobs", "ONSITE", "FULL_TIME", "ONE_TO_THREE"],
    ["Flutter Mobile Developer", "mobile-development-jobs", "HYBRID", "CONTRACT", "ONE_TO_THREE"],
    ["Playwright SDET QA Automation", "qa-testing-jobs", "NOT_SPECIFIED", "FULL_TIME", "ZERO_TO_ONE"],
    ["Associate Product Manager", "product-management-jobs", "ONSITE", "FULL_TIME", "FRESHER"],
    ["Graduate Engineer Trainee", "graduate-trainee-jobs", "ONSITE", "INTERNSHIP", "FRESHER"],
    ["Junior Python Developer", "software-engineering", "REMOTE", "FULL_TIME", "FRESHER"],
    ["LLM RAG Systems Engineer", "generative-ai-jobs", "HYBRID", "FULL_TIME", "THREE_TO_FIVE"],
    ["MLOps Platform Engineer", "ai-ml-jobs", "NOT_SPECIFIED", "FULL_TIME", "FIVE_PLUS"],
    ["Android Kotlin Engineer", "mobile-development-jobs", "REMOTE", "FULL_TIME", "ONE_TO_THREE"],
    ["iOS SwiftUI Developer", "mobile-development-jobs", "HYBRID", "FULL_TIME", "ONE_TO_THREE"],
    ["SOC Security Analyst", "cybersecurity-jobs", "ONSITE", "FULL_TIME", "ZERO_TO_ONE"],
    ["Cloud AWS Terraform Architect", "cloud-devops-jobs", "REMOTE", "CONTRACT", "FIVE_PLUS"],
    ["Distributed Systems Backend SDE", "backend-developer-jobs", "ONSITE", "FULL_TIME", "FIVE_PLUS"],
    ["Next.js TypeScript UI Engineer", "frontend-developer-jobs", "REMOTE", "PART_TIME", "ONE_TO_THREE"],
    ["Business Intelligence Data Analyst", "data-science-jobs", "HYBRID", "FULL_TIME", "ZERO_TO_ONE"],
    ["Deep Learning Computer Vision Intern", "ai-ml-jobs", "NOT_SPECIFIED", "INTERNSHIP", "FRESHER"],
    ["Software Engineering Fresher 2026", "fresher-jobs", "ONSITE", "FULL_TIME", "FRESHER"],
    ["API Gateway Java Spring Boot Dev", "backend-developer-jobs", "HYBRID", "FULL_TIME", "THREE_TO_FIVE"],
    ["Quality Assurance Cypress Tester", "qa-testing-jobs", "REMOTE", "CONTRACT", "ONE_TO_THREE"],
    ["Technical Product Manager AI", "product-management-jobs", "HYBRID", "FULL_TIME", "FIVE_PLUS"],
    ["Prompt Engineering GenAI Specialist", "generative-ai-jobs", "REMOTE", "FULL_TIME", "ONE_TO_THREE"],
    ["Site Reliability Cloud Operations", "cloud-devops-jobs", "ONSITE", "FULL_TIME", "ONE_TO_THREE"],
    ["Full Stack GraphQL TypeScript Eng", "full-stack-developer-jobs", "REMOTE", "FULL_TIME", "THREE_TO_FIVE"],
    ["Data Pipelines Spark Engineer", "data-science-jobs", "NOT_SPECIFIED", "FULL_TIME", "THREE_TO_FIVE"],
  ];

  const workModeLabels = {
    REMOTE: "Remote",
    HYBRID: "Hybrid",
    ONSITE: "On-site",
    NOT_SPECIFIED: "Not Specified",
  };
  const expLabels = {
    FRESHER: "Fresher",
    ZERO_TO_ONE: "0-1 years",
    ONE_TO_THREE: "1-3 years",
    THREE_TO_FIVE: "3-5 years",
    FIVE_PLUS: "5+ years",
  };
  const empLabels = {
    FULL_TIME: "Full-Time",
    INTERNSHIP: "Internship",
    CONTRACT: "Contract",
    PART_TIME: "Part-Time",
  };

  for (let i = 0; i < templates.length; i++) {
    const [title, expectedCatSlug, expectedWm, expectedEmp, expectedExp] = templates[i];
    const jd = `Job Title: ${title}
Company: Acme_${i}
Work Mode: ${workModeLabels[expectedWm]}
Employment Type: ${empLabels[expectedEmp]}
Experience Level: ${expLabels[expectedExp]}
Official Application URL: https://acme${i}.example.com/careers/${i}

About the Role:
Opportunity for ${title} building production software.`;

    const parsed = parseJobDescription(jd);
    const mapped = mapParsedJobDescription(parsed);
    const cats = matchJobCategories(mapped.categoryText, jd, CANONICAL_DB_CATEGORIES);

    assert.equal(mapped.title, title, `Fixture ${i} title mismatch`);
    assert.equal(mapped.workMode, expectedWm, `Fixture ${i} workMode mismatch`);
    assert.equal(mapped.employmentType, expectedEmp, `Fixture ${i} employmentType mismatch`);
    assert.equal(mapped.experienceLevel, expectedExp, `Fixture ${i} experienceLevel mismatch`);
    assert.ok(
      cats.matchedCategories.some((c) => c.slug === expectedCatSlug),
      `Fixture ${i} expected category ${expectedCatSlug}, got ${cats.matchedCategories.map((c) => c.slug).join(",")}`
    );
    assert.equal(mapped.location, "", `Fixture ${i} should not fabricate location`);
    assert.equal(mapped.salaryRange, "", `Fixture ${i} should not fabricate salary`);
  }
});

test("Duplicate Detection: matches identical URL or Company+Title reliably", () => {
  const existing = [
    { id: "j1", title: "AI/ML Software Engineer Intern", companyId: "c1", companyName: "KLA", applicationUrl: "https://kla.com/jobs/123?utm_source=linkedin", status: "PUBLISHED" },
  ];
  const urlDup = detectDuplicateJob({ title: "Different Title", companyName: "Other", applicationUrl: "https://kla.com/jobs/123/" }, existing);
  assert.equal(urlDup.isDuplicate, true);
  assert.equal(urlDup.matchType, "URL_MATCH");

  const titleDup = detectDuplicateJob({ title: "AI/ML Software Engineer", companyId: "c1", companyName: "KLA" }, existing);
  assert.equal(titleDup.isDuplicate, true);
});

test("Database Reset Policy & Baseline Integrity Manager: protects Class A tables & repairs idempotently", async () => {
  const protectedA = getProtectedClassATableNames();
  assert.ok(protectedA.includes("JobCategory"));
  assert.ok(protectedA.includes("FoundingAccessConfig"));
  assert.ok(protectedA.includes("AIPolicyConfig"));

  assert.throws(() => assertResetTargetAllowed("JobCategory"), /BLOCKED.*Class\s*A/i);
  assert.throws(() => assertResetTargetAllowed("AdminAuditLog"), /explicitFounderOverride/i);
  assert.equal(classifyTableForReset("RateLimitBucket").dataClass, "CLASS_E_TRANSIENT_TELEMETRY");

  // Mock isolated in-memory reference table store
  const store = {
    JobCategory: new Map(),
    FoundingAccessConfig: new Map(),
    AIPolicyConfig: new Map(),
    LaunchOfferConfig: new Map(),
    ReferralCampaignConfig: new Map(),
    ReferralMilestoneConfig: new Map(),
    PartnerConfigTemplate: new Map(),
    SkillDefinition: 19,
    SkillRelationship: 57,
    AssessmentRubricVersion: 5,
    ReviewedAssessmentModule: 5,
    AuditLogs: [],
  };

  const mockSql = async (query, params = []) => {
    const q = String(query);
    if (q.includes('FROM "JobCategory"') && q.startsWith("SELECT")) {
      return Array.from(store.JobCategory.values());
    }
    if (q.includes('INSERT INTO "JobCategory"')) {
      const slug = params[2];
      if (store.JobCategory.has(slug)) return [];
      store.JobCategory.set(slug, { id: params[0], slug });
      return [{ id: params[0] }];
    }
    if (q.includes('FROM "FoundingAccessConfig"')) return Array.from(store.FoundingAccessConfig.values());
    if (q.includes('INSERT INTO "FoundingAccessConfig"')) {
      if (store.FoundingAccessConfig.has("FOUNDING_ACCESS_8M")) return [];
      store.FoundingAccessConfig.set("FOUNDING_ACCESS_8M", { id: "FOUNDING_ACCESS_8M" });
      return [{ id: "FOUNDING_ACCESS_8M" }];
    }
    if (q.includes('FROM "AIPolicyConfig"')) return Array.from(store.AIPolicyConfig.values());
    if (q.includes('INSERT INTO "AIPolicyConfig"')) {
      if (store.AIPolicyConfig.has("global")) return [];
      store.AIPolicyConfig.set("global", { id: "global", scopeKey: "global" });
      return [{ id: "global" }];
    }
    if (q.includes('FROM "LaunchOfferConfig"')) return Array.from(store.LaunchOfferConfig.values());
    if (q.includes('INSERT INTO "LaunchOfferConfig"')) {
      if (store.LaunchOfferConfig.has("FOUNDER_LAUNCH_OFFER")) return [];
      store.LaunchOfferConfig.set("FOUNDER_LAUNCH_OFFER", { id: "FOUNDER_LAUNCH_OFFER" });
      return [{ id: "FOUNDER_LAUNCH_OFFER" }];
    }
    if (q.includes('FROM "ReferralCampaignConfig"')) return Array.from(store.ReferralCampaignConfig.values());
    if (q.includes('INSERT INTO "ReferralCampaignConfig"')) {
      if (store.ReferralCampaignConfig.has("DEFAULT")) return [];
      store.ReferralCampaignConfig.set("DEFAULT", { id: "DEFAULT" });
      return [{ id: "DEFAULT" }];
    }
    if (q.includes('FROM "ReferralMilestoneConfig"')) return Array.from(store.ReferralMilestoneConfig.values());
    if (q.includes('INSERT INTO "ReferralMilestoneConfig"')) {
      const cnt = Number(params[1]);
      if (store.ReferralMilestoneConfig.has(cnt)) return [];
      store.ReferralMilestoneConfig.set(cnt, { id: params[0], milestoneCount: cnt });
      return [{ id: params[0] }];
    }
    if (q.includes('FROM "PartnerConfigTemplate"')) return Array.from(store.PartnerConfigTemplate.values());
    if (q.includes('INSERT INTO "PartnerConfigTemplate"')) {
      const key = params[1];
      if (store.PartnerConfigTemplate.has(key)) return [];
      store.PartnerConfigTemplate.set(key, { id: params[0], key });
      return [{ id: params[0] }];
    }
    if (q.includes('COUNT(*)::int AS cnt FROM "SkillDefinition"')) return [{ cnt: store.SkillDefinition }];
    if (q.includes('COUNT(*)::int AS cnt FROM "SkillRelationship"')) return [{ cnt: store.SkillRelationship }];
    if (q.includes('COUNT(*)::int AS cnt FROM "AssessmentRubricVersion"')) return [{ cnt: store.AssessmentRubricVersion }];
    if (q.includes('COUNT(*)::int AS cnt FROM "ReviewedAssessmentModule"')) return [{ cnt: store.ReviewedAssessmentModule }];
    if (q.includes('INSERT INTO "AdminAuditLog"')) {
      store.AuditLogs.push(params);
      return [{ id: params[0] }];
    }
    return [{ cnt: 0 }];
  };

  // Disallow non-allowlisted target
  await assert.rejects(
    repairSystemBaselineIntegrity(mockSql, { dryRun: true, targets: ["User"] }),
    /Disallowed baseline repair target/i
  );

  const initialReport = await inspectSystemBaselineIntegrity(mockSql);
  assert.equal(initialReport.overallStatus, "ATTENTION_REQUIRED");
  assert.equal(initialReport.tables.find((t) => t.tableName === "JobCategory")?.currentCount, 0);

  // Dry run leaves store untouched
  const dryRes = await repairSystemBaselineIntegrity(mockSql, { dryRun: true });
  assert.equal(dryRes.dryRun, true);
  assert.equal(dryRes.wouldInsertCounts.JobCategory, CANONICAL_JOB_CATEGORIES.length);
  assert.equal(store.JobCategory.size, 0);

  // Apply populates all canonical reference items cleanly
  const applyRes = await repairSystemBaselineIntegrity(mockSql, { dryRun: false, actorEmail: "dilip.madagari@gmail.com" });
  assert.equal(applyRes.insertedCounts.JobCategory, CANONICAL_JOB_CATEGORIES.length);
  assert.equal(applyRes.afterReport?.overallStatus, "HEALTHY");
  assert.equal(applyRes.auditLogged, true);

  // Second run inserts 0 rows (idempotent)
  const secondRun = await repairSystemBaselineIntegrity(mockSql, { dryRun: false });
  assert.equal(secondRun.insertedCounts.JobCategory, 0);
  assert.equal(secondRun.auditLogged, false);
});

test("Contract Check: API route, SmartPaste modal, Founder Infrastructure, and Build Dispatch anti-recursion guard", () => {
  const apiRoute = fs.readFileSync(path.resolve("src/app/api/admin/jobs/route.ts"), "utf8");
  const modal = fs.readFileSync(path.resolve("src/components/admin/SmartPasteJobModal.tsx"), "utf8");
  const infraTab = fs.readFileSync(path.resolve("src/components/admin/FounderInfrastructureTab.tsx"), "utf8");
  const buildDispatch = fs.readFileSync(path.resolve("scripts/build-dispatch.mjs"), "utf8");

  assert.match(apiRoute, /SYSTEM_TAXONOMY_EMPTY/);
  assert.match(apiRoute, /x-idempotency-key/);
  assert.match(apiRoute, /workMode:\s*body\.workMode \|\| "NOT_SPECIFIED"/);
  assert.doesNotMatch(modal, /<option[^>]*>[^<]*2025-2026/, "Must not hardcode 2025-2026 batch label");
  assert.match(modal, /Work Mode Not Specified/);
  assert.match(modal, /Retry Loading Categories/);
  assert.match(infraTab, /REPAIR_BASELINE/);
  assert.match(buildDispatch, /VEYRA_OPENNEXT_INNER/);
  assert.match(buildDispatch, /NEXT_PRIVATE_STANDALONE/);
  assert.equal(formatJobEmploymentType("INTERNSHIP").scheduleBadge, undefined);
});

test("Contract Check: Admin Jobs Edge Fast-Path, Degraded JWT Auth Resilience & UI Error Classification", () => {
  const edgeRouter = fs.readFileSync(path.resolve("src/cloudflare/edgeApiRouter.ts"), "utf8");
  const edgeJobs = fs.readFileSync(path.resolve("src/cloudflare/edgeJobs.ts"), "utf8");
  const authTs = fs.readFileSync(path.resolve("src/lib/auth.ts"), "utf8");
  const adminJobsPage = fs.readFileSync(path.resolve("src/app/admin/jobs/page.tsx"), "utf8");

  assert.match(edgeRouter, /handleAdminJobsListGet/);
  assert.match(edgeRouter, /handleAdminJobsMetadataGet/);
  assert.match(edgeRouter, /handleAdminJobsAnalyticsGet/);
  assert.match(edgeRouter, /handleAdminJobsSubmissionsGet/);
  assert.match(edgeRouter, /handleAdminJobsReportsGet/);
  assert.match(edgeJobs, /assertEdgeJobsAdmin/);
  assert.match(authTs, /ALLOW_DEGRADED_JWT_FALLBACK/);
  assert.match(authTs, /extractCookieValue/);
  assert.match(adminJobsPage, /res\.status === 401 \|\| res\.status === 403/);
  assert.match(adminJobsPage, /Retry Console/);
});
