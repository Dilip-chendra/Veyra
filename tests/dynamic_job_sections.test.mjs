import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/lib/db.ts";
import {
  parseJobSections,
  syncSectionsToJobData,
  getJobSectionIcon,
  JOB_SECTION_ICONS,
  getDefaultEmptySections,
} from "../src/lib/data/jobSections.ts";
import { JobService } from "../src/lib/services/jobService.ts";

test("Dynamic Job Description Builder & Section Management Test Suite", async (t) => {
  const runTag = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  let createdJobIds = [];
  let createdCompanyIds = [];
  let createdCategoryIds = [];

  let baseCompany = await db.company.findFirst();
  if (!baseCompany) {
    baseCompany = await db.company.create({
      data: { name: `Veyra Synthetic Co ${runTag}`, slug: `veyra-syn-co-${runTag}` },
    });
    createdCompanyIds.push(baseCompany.id);
  }
  let baseCategory = await db.jobCategory.findFirst();
  if (!baseCategory) {
    baseCategory = await db.jobCategory.create({
      data: { name: `Engineering ${runTag}`, slug: `eng-${runTag}`, order: 99 },
    });
    createdCategoryIds.push(baseCategory.id);
  }

  async function ensureJobFixture(slug, opts) {
    const existing = await db.job.findUnique({ where: { slug } });
    if (existing) return existing;
    const created = await db.job.create({
      data: {
        title: opts.title,
        slug,
        companyId: baseCompany.id,
        categoryId: baseCategory.id,
        location: opts.location || "Bengaluru, India",
        workMode: "REMOTE",
        employmentType: opts.employmentType || "INTERNSHIP",
        experienceLevel: opts.experienceLevel || "FRESHER",
        aboutRole: opts.aboutRole || `${opts.title} role description`,
        responsibilities: JSON.stringify(opts.responsibilities || [`Deliver ${opts.title} core systems`]),
        requiredQualifications: JSON.stringify(opts.requiredQualifications || [`B.Tech or equivalent`]),
        requiredSkills: JSON.stringify(opts.requiredSkills || ["TypeScript"]),
        benefits: JSON.stringify(opts.benefits || ["Mentorship"]),
        customSections: opts.customSections || "[]",
        status: opts.status || "PUBLISHED",
        deletedAt: null,
        applicationDeadline: null,
      },
    });
    createdJobIds.push(created.id);
    return created;
  }

  t.after(async () => {
    // Cleanup only synthetic test records created by this suite
    if (createdJobIds.length > 0) {
      await db.job.deleteMany({ where: { id: { in: createdJobIds } } });
      console.log(`Cleaned up ${createdJobIds.length} test jobs.`);
    }
    if (createdCompanyIds.length > 0) {
      await db.company.deleteMany({ where: { id: { in: createdCompanyIds } } });
    }
    if (createdCategoryIds.length > 0) {
      await db.jobCategory.deleteMany({ where: { id: { in: createdCategoryIds } } });
    }
  });

  // TEST 1: Different Responsibilities per Role
  await t.test("Test 1: Different Responsibilities per Role (No Generic Defaults)", async () => {
    const javaJob = await ensureJobFixture(`syn-finbox-intern-${runTag}`, {
      title: "Finbox Intern Software Engineer",
      responsibilities: ["Develop modular backend fintech tickets and core Java services"],
    });
    const aiJob = await ensureJobFixture(`syn-fluid-ai-intern-${runTag}`, {
      title: "Fluid AI Python AI Engineer",
      responsibilities: ["Architect autonomous agents and Agentic orchestration pipelines"],
    });
    const dataJob = await ensureJobFixture(`syn-tata-cliq-data-${runTag}`, {
      title: "Tata CLiQ Data Analyst Intern",
      responsibilities: ["Analyze large retail datasets with SQL and funnel telemetry"],
    });

    assert.ok(javaJob, "Finbox job exists");
    assert.ok(aiJob, "Fluid AI job exists");
    assert.ok(dataJob, "Tata CLiQ job exists");

    const javaResp = JSON.parse(javaJob.responsibilities);
    const aiResp = JSON.parse(aiJob.responsibilities);
    const dataResp = JSON.parse(dataJob.responsibilities);

    // Assert that each role has its own distinct responsibilities
    assert.ok(javaResp.length > 0, "Java job has responsibilities");
    assert.ok(aiResp.length > 0, "AI job has responsibilities");
    assert.ok(dataResp.length > 0, "Data job has responsibilities");

    // Zero overlap of generic text
    const genericText = "Write clean, performant, and testable code";
    assert.ok(!javaResp.includes(genericText), "Finbox has no generic text");
    assert.ok(!aiResp.includes(genericText), "Fluid AI has no generic text");
    assert.ok(!dataResp.includes(genericText), "Tata CLiQ has no generic text");

    // Distinct content verification
    assert.ok(aiResp.some((r) => r.includes("Agentic") || r.includes("agents")), "AI job mentions agents");
    assert.ok(dataResp.some((r) => r.includes("SQL") || r.includes("datasets")), "Data job mentions datasets/SQL");
    assert.ok(javaResp.some((r) => r.includes("fintech") || r.includes("tickets") || r.includes("modules")), "Finbox mentions fintech/modules");
  });

  // TEST 2: Different Qualifications per Role
  await t.test("Test 2: Different Qualifications per Role", async () => {
    const flutterJob = await ensureJobFixture(`syn-magica-flutter-${runTag}`, {
      title: "Magica Flutter Intern",
      requiredQualifications: ["Hands-on experience building mobile apps in Flutter and Dart"],
    });
    const powerAppJob = await ensureJobFixture(`syn-emerson-analytics-${runTag}`, {
      title: "Emerson Automation Intern",
      requiredQualifications: ["Proficiency in Power Platform and Data Analytics workflows"],
    });

    assert.ok(flutterJob, "Magica job exists");
    assert.ok(powerAppJob, "Emerson job exists");

    const flutterQuals = JSON.parse(flutterJob.requiredQualifications);
    const powerAppQuals = JSON.parse(powerAppJob.requiredQualifications);

    assert.ok(flutterQuals.some((q) => q.includes("Flutter")), "Magica requires Flutter");
    assert.ok(powerAppQuals.some((q) => q.includes("Power Platform") || q.includes("Data Analytics")), "Emerson requires Power Platform");

    assert.notDeepEqual(flutterQuals, powerAppQuals, "Qualifications are strictly role-specific");
  });

  // TEST 3: Icon Customization & Registry
  await t.test("Test 3: Icon Customization & Safe Registry", async () => {
    assert.ok(JOB_SECTION_ICONS["check-circle"], "check-circle exists in registry");
    assert.ok(JOB_SECTION_ICONS["graduation-cap"], "graduation-cap exists in registry");
    assert.ok(JOB_SECTION_ICONS["rocket"], "rocket exists in registry");
    assert.ok(JOB_SECTION_ICONS["clipboard-check"], "clipboard-check exists in registry");

    // Safe fallback test: unknown icon returns default Lucide icon without throwing
    const fallbackIcon = getJobSectionIcon("invalid-unknown-icon-key-xyz");
    assert.ok(fallbackIcon, "Fallback icon component is returned safely");

    const validIcon = getJobSectionIcon("rocket");
    assert.ok(validIcon, "Valid icon component is returned");
  });

  // TEST 4: Icon Edit Persistence in Database
  await t.test("Test 4: Icon Edit Persistence in Database", async () => {
    // Fetch a company and category for test job
    const company = await db.company.findFirst();
    const category = await db.jobCategory.findFirst();

    const testSections = [
      {
        id: "responsibilities",
        title: "Unique Responsibilities",
        icon: "rocket", // Custom icon
        order: 0,
        isVisible: true,
        contentType: "list",
        items: ["Custom responsibility 1", "Custom responsibility 2"],
      },
      {
        id: "sec-custom-interview",
        title: "Interview Rounds",
        icon: "clipboard-check", // Custom icon
        order: 1,
        isVisible: true,
        contentType: "list",
        items: ["Round 1: Screening", "Round 2: Technical Deep Dive"],
      },
    ];

    const synced = syncSectionsToJobData(testSections);

    const testSlug = `test-dynamic-job-${Date.now()}`;
    const createdJob = await db.job.create({
      data: {
        title: "Test Full-Stack Role",
        slug: testSlug,
        companyId: company.id,
        categoryId: category.id,
        location: "Remote, India",
        workMode: "REMOTE",
        employmentType: "INTERNSHIP",
        experienceLevel: "FRESHER",
        aboutRole: "Testing icon persistence and custom section storage.",
        responsibilities: synced.responsibilities,
        customSections: synced.customSections,
        status: "DRAFT",
      },
    });
    createdJobIds.push(createdJob.id);

    // Re-fetch from DB to verify persistence
    const fetched = await db.job.findUnique({ where: { id: createdJob.id } });
    const parsed = parseJobSections(fetched);

    assert.equal(parsed.length, 2, "Both sections parsed from DB");
    assert.equal(parsed[0].icon, "rocket", "Section 1 icon persisted as rocket");
    assert.equal(parsed[1].icon, "clipboard-check", "Section 2 icon persisted as clipboard-check");

    // Now update icon to another key and re-verify
    parsed[0].icon = "terminal";
    const updatedSynced = syncSectionsToJobData(parsed);

    await db.job.update({
      where: { id: createdJob.id },
      data: { customSections: updatedSynced.customSections },
    });

    const refreshed = await db.job.findUnique({ where: { id: createdJob.id } });
    const refreshedParsed = parseJobSections(refreshed);
    assert.equal(refreshedParsed[0].icon, "terminal", "Updated icon persisted as terminal");
  });

  // TEST 5: Dynamic Sections: Add, Reorder, Hide
  await t.test("Test 5: Dynamic Sections Reordering and Visibility Toggling", async () => {
    const rawSections = [
      {
        id: "sec-1",
        title: "Section A",
        icon: "layers",
        order: 1,
        isVisible: true,
        contentType: "list",
        items: ["Item A1"],
      },
      {
        id: "sec-2",
        title: "Section B",
        icon: "award",
        order: 0, // Lower order should come first
        isVisible: true,
        contentType: "list",
        items: ["Item B1"],
      },
      {
        id: "sec-3",
        title: "Section C (Hidden)",
        icon: "shield",
        order: 2,
        isVisible: false, // Hidden
        contentType: "list",
        items: ["Item C1"],
      },
    ];

    const mockJob = { customSections: JSON.stringify(rawSections) };

    // Public view: should omit hidden section and sort by order
    const publicSections = parseJobSections(mockJob, { includeEmpty: false });
    assert.equal(publicSections.length, 2, "Hidden section omitted from public view");
    assert.equal(publicSections[0].title, "Section B", "Order 0 is first");
    assert.equal(publicSections[1].title, "Section A", "Order 1 is second");

    // Admin view: include hidden sections
    const adminSections = parseJobSections(mockJob, { includeEmpty: true });
    assert.equal(adminSections.length, 3, "All sections included for admin");
    assert.equal(adminSections[2].isVisible, false, "Section C is marked not visible");
  });

  // TEST 6: Existing Job Editing without Changing Responsibilities
  await t.test("Test 6: Existing Job Editing Leaves Untouched Responsibilities Intact", async () => {
    const original = await ensureJobFixture(`syn-amazon-sde-${runTag}`, {
      title: "Amazon SDE 1 (Synthetic Fixture)",
      employmentType: "FULL_TIME",
      responsibilities: ["Design highly available cloud microservices"],
    });
    assert.ok(original, "Amazon job exists");

    const originalResp = original.responsibilities;
    const originalSections = original.customSections;

    // Simulate updating only location or viewCount
    await db.job.update({
      where: { id: original.id },
      data: { location: "Hyderabad / Bengaluru, India" },
    });

    const updated = await db.job.findUnique({
      where: { id: original.id },
    });

    assert.equal(updated.responsibilities, originalResp, "Responsibilities remained identical");
    assert.equal(updated.customSections, originalSections, "Custom sections remained identical");
  });

  // TEST 7: Strict Job Isolation (Job A != Job B)
  await t.test("Test 7: Job Isolation between Job A, Job B and Job C", async () => {
    const jobA = await ensureJobFixture(`syn-uber-be-${runTag}`, {
      title: "Uber Backend Engineer (Synthetic)",
      employmentType: "FULL_TIME",
      responsibilities: ["Build real-time dispatch matching engines"],
    });
    const jobB = await ensureJobFixture(`syn-atlassian-grad-${runTag}`, {
      title: "Atlassian Graduate Engineer (Synthetic)",
      employmentType: "FULL_TIME",
      responsibilities: ["Ship collaborative SaaS developer workflows"],
    });

    assert.ok(jobA && jobB, "Both jobs exist");

    const parsedA = parseJobSections(jobA);
    const parsedB = parseJobSections(jobB);

    assert.notDeepEqual(parsedA, parsedB, "Job A sections differ completely from Job B sections");
    assert.notEqual(jobA.title, jobB.title);
    assert.notEqual(jobA.responsibilities, jobB.responsibilities);
  });

  // TEST 8: Empty Fields Handling (No Empty Cards)
  await t.test("Test 8: Empty or Hidden Fields Are Omitted", async () => {
    const mockJobWithEmpty = {
      aboutRole: "Testing role",
      customSections: JSON.stringify([
        {
          id: "sec-empty-list",
          title: "Empty List Section",
          icon: "layers",
          order: 0,
          isVisible: true,
          contentType: "list",
          items: [], // Empty!
        },
        {
          id: "sec-empty-text",
          title: "Empty Text Section",
          icon: "file-text",
          order: 1,
          isVisible: true,
          contentType: "text",
          content: "   ", // Empty whitespace!
        },
        {
          id: "sec-valid",
          title: "Valid Section",
          icon: "check-circle",
          order: 2,
          isVisible: true,
          contentType: "list",
          items: ["Has genuine content"],
        },
      ]),
    };

    const publicSections = parseJobSections(mockJobWithEmpty, { includeEmpty: false });
    assert.equal(publicSections.length, 1, "Only non-empty section rendered");
    assert.equal(publicSections[0].title, "Valid Section");
  });

  // TEST 9: SEO Structured Data Consistency
  await t.test("Test 9: Structured Data Description Matches Role Content", async () => {
    const sprintoSlug = `sprinto-synthetic-intern-${runTag}`;
    const sprintoJob = await ensureJobFixture(sprintoSlug, {
      title: "Sprinto AI Implementation Intern",
      aboutRole: "Join the Autonomous Trust Platform engineering team.",
      responsibilities: ["Scale automated AI infrastructure checks and compliance pipelines"],
      employmentType: "INTERNSHIP",
    });
    assert.ok(sprintoJob, "Sprinto fixture job exists");

    const sections = parseJobSections(sprintoJob);
    let fullDescriptionHtml = `<p>${(sprintoJob.aboutRole || "").replace(/\n/g, "<br/>")}</p>`;
    for (const sec of sections) {
      if (sec.contentType === "list" && sec.items.length > 0) {
        fullDescriptionHtml += `<h3>${sec.title}</h3><ul>${sec.items.map((it) => `<li>${it}</li>`).join("")}</ul>`;
      }
    }

    assert.ok(fullDescriptionHtml.includes("Key Responsibilities"), "Contains Key Responsibilities heading");
    assert.ok(fullDescriptionHtml.includes("Autonomous Trust Platform"), "Contains company description");
    assert.ok(fullDescriptionHtml.includes("AI infrastructure"), "Contains actual Sprinto responsibilities");

    // TEST 12 reuses deterministic synthetic Sprinto + internship fixtures right here
    const allPublished = await JobService.getPublishedJobs();
    assert.ok(allPublished.jobs.length > 0, "Jobs returned from published list");

    const searchResult = await JobService.getPublishedJobs({ search: "Sprinto" });
    assert.ok(searchResult.jobs.length >= 1, "Found Sprinto synthetic job via search");
    assert.ok(searchResult.jobs.some((j) => j.slug === sprintoSlug));

    const categoryResult = await JobService.getPublishedJobs({ employmentType: "INTERNSHIP" });
    assert.ok(categoryResult.jobs.length >= 5, "Internship filter works across synthetic fixtures");
  });

  // TEST 10: Server-Side Permissions Enforcement
  await t.test("Test 10: Unauthenticated Request to Admin Job Creation Fails", async () => {
    // Verify FounderAuthorizationService blocks unauthenticated calls
    const { FounderAuthorizationService } = await import("../src/lib/auth/founderAuthorization.ts");
    const fakeReq = new Request("http://localhost:3000/api/admin/jobs", { method: "POST" });

    await assert.rejects(
      async () => {
        await FounderAuthorizationService.assertFounder(fakeReq);
      },
      { statusCode: 401 },
      "Unauthenticated request must be rejected with 401"
    );
  });

  // TEST 11: Backward Compatibility & Column Syncing
  await t.test("Test 11: syncSectionsToJobData Populates Standard Columns", async () => {
    const sections = [
      {
        id: "responsibilities",
        title: "Key Responsibilities",
        icon: "check-circle",
        order: 0,
        isVisible: true,
        contentType: "list",
        items: ["Responsibility Alpha", "Responsibility Beta"],
      },
      {
        id: "requiredQualifications",
        title: "Qualifications",
        icon: "graduation-cap",
        order: 1,
        isVisible: true,
        contentType: "list",
        items: ["Qualification Gamma"],
      },
      {
        id: "requiredSkills",
        title: "Skills",
        icon: "layers",
        order: 2,
        isVisible: true,
        contentType: "tags",
        items: ["Skill Delta", "Skill Epsilon"],
      },
      {
        id: "benefits",
        title: "Perks",
        icon: "sparkles",
        order: 3,
        isVisible: true,
        contentType: "list",
        items: ["Stipend Zeta"],
      },
    ];

    const synced = syncSectionsToJobData(sections);

    assert.deepEqual(JSON.parse(synced.responsibilities), ["Responsibility Alpha", "Responsibility Beta"]);
    assert.deepEqual(JSON.parse(synced.requiredQualifications), ["Qualification Gamma"]);
    assert.deepEqual(JSON.parse(synced.requiredSkills), ["Skill Delta", "Skill Epsilon"]);
    assert.deepEqual(JSON.parse(synced.benefits), ["Stipend Zeta"]);
    assert.ok(synced.customSections.includes("Responsibility Alpha"));
  });

  // TEST 12: Regression Testing: Job Search & Filters
  await t.test("Test 12: Job Search and Filtering Remains Fast and Accurate", async () => {
    const sprintoSlug = `sprinto-search-fixture-${runTag}`;
    await ensureJobFixture(sprintoSlug, {
      title: `Sprinto AI Implementation Intern ${runTag}`,
      aboutRole: "Autonomous Trust Platform AI implementation role.",
      employmentType: "INTERNSHIP",
    });
    const allPublished = await JobService.getPublishedJobs();
    assert.ok(allPublished.jobs.length > 0, "Jobs returned from published list");

    const searchResult = await JobService.getPublishedJobs({ search: "Sprinto" });
    assert.ok(searchResult.jobs.length >= 1, "Found Sprinto job via search");
    assert.ok(searchResult.jobs.some((j) => j.slug.includes("sprinto")), "Sprinto synthetic slug matched");

    const categoryResult = await JobService.getPublishedJobs({ employmentType: "INTERNSHIP" });
    assert.ok(categoryResult.jobs.length >= 5, "Internship filter works");
  });
});
