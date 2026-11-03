import { JobService } from "../../src/lib/services/jobService.ts";
import { normalizeJobFilters } from "../../src/lib/services/jobSearchHelpers.ts";
import { db } from "../../src/lib/db.ts";

async function runTestSuite() {
  console.log("=================================================");
  console.log("       VEYRAI JOB DISCOVERY ENGINE TEST SUITE    ");
  console.log("=================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail: string = "") {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName}: ${detail}`);
      failed++;
    }
  }

  try {
    // -------------------------------------------------------------------------
    // TEST A — Keyword Search
    // -------------------------------------------------------------------------
    console.log("--- TEST A: KEYWORD SEARCH ---");

    const fullStackRes = await JobService.getPublishedJobs({ search: "full stack" });
    assert(
      fullStackRes.jobs.length > 0 && fullStackRes.jobs[0].title.toLowerCase().includes("fullstack"),
      "Test A.1: 'full stack' finds FullStack listing and ranks it #1",
      `First job: ${fullStackRes.jobs[0]?.title}`
    );

    const pythonRes = await JobService.getPublishedJobs({ search: "python" });
    assert(
      pythonRes.jobs.length > 0 && pythonRes.jobs[0].title.toLowerCase().includes("python"),
      "Test A.2: 'python' finds Python AI Engineer as top match",
      `First job: ${pythonRes.jobs[0]?.title}`
    );

    const javaSpringRes = await JobService.getPublishedJobs({ search: "java spring boot" });
    assert(
      javaSpringRes.jobs.length > 0 &&
        javaSpringRes.jobs.some((j) => j.company.name.includes("GE HealthCare")),
      "Test A.3: 'java spring boot' finds GE HealthCare (skills & tech match)",
      `Found: ${javaSpringRes.jobs.map((j) => j.title).join(", ")}`
    );

    const reactDevRes = await JobService.getPublishedJobs({ search: "react developer" });
    assert(
      reactDevRes.jobs.length > 0 &&
        reactDevRes.jobs[0].title.toLowerCase().includes("fullstack"),
      "Test A.4: 'react developer' finds matching React developer role",
      `First job: ${reactDevRes.jobs[0]?.title}`
    );

    const aimlRes = await JobService.getPublishedJobs({ search: "AI ML" });
    assert(
      aimlRes.jobs.length > 0 &&
        aimlRes.jobs.some((j) => j.company.name.includes("NVIDIA")),
      "Test A.5: 'AI ML' finds NVIDIA AI/ML role with flexible punctuation",
      `Top jobs: ${aimlRes.jobs.slice(0, 3).map((j) => j.title).join(", ")}`
    );

    const dataAnalystRes = await JobService.getPublishedJobs({ search: "data analyst" });
    assert(
      dataAnalystRes.jobs.length > 0 &&
        dataAnalystRes.jobs[0].title.toLowerCase().includes("data analyst"),
      "Test A.6: 'data analyst' finds Data Analyst position at top",
      `First job: ${dataAnalystRes.jobs[0]?.title}`
    );

    // -------------------------------------------------------------------------
    // TEST B — Location Search
    // -------------------------------------------------------------------------
    console.log("\n--- TEST B: LOCATION SEARCH ---");

    const hydRes = await JobService.getPublishedJobs({ location: "Hyderabad" });
    assert(
      hydRes.jobs.length >= 4 &&
        hydRes.jobs.every(
          (j) =>
            j.location.toLowerCase().includes("hyderabad") ||
            j.workMode === "REMOTE"
        ),
      "Test B.1: Location 'Hyderabad' returns all Hyderabad-eligible roles",
      `Count: ${hydRes.jobs.length}`
    );

    const blrRes = await JobService.getPublishedJobs({ location: "Bengaluru" });
    const bngRes = await JobService.getPublishedJobs({ location: "Bangalore" });
    assert(
      blrRes.jobs.length > 0 && blrRes.jobs.length === bngRes.jobs.length,
      "Test B.2: 'Bengaluru' and alias 'Bangalore' return identical job sets",
      `BLR count: ${blrRes.jobs.length}, BNG count: ${bngRes.jobs.length}`
    );

    const tgRes = await JobService.getPublishedJobs({ location: "Telangana" });
    assert(
      tgRes.jobs.length >= 1 &&
        tgRes.jobs.some((j) => j.company.name === "Microsoft"),
      "Test B.3: Region search 'Telangana' returns Microsoft",
      `Found: ${tgRes.jobs.map((j) => j.title).join(", ")}`
    );

    const remoteRes = await JobService.getPublishedJobs({ location: "Remote" });
    assert(
      remoteRes.jobs.length >= 3 &&
        remoteRes.jobs.every(
          (j) => j.workMode === "REMOTE" || j.location.toLowerCase().includes("remote")
        ),
      "Test B.4: Location 'Remote' returns Remote-eligible positions",
      `Count: ${remoteRes.jobs.length}`
    );

    // -------------------------------------------------------------------------
    // TEST C — Experience Level Range Overlap
    // -------------------------------------------------------------------------
    console.log("\n--- TEST C: EXPERIENCE LEVEL RANGE OVERLAP ---");

    const fresherRes = await JobService.getPublishedJobs({ experienceLevel: "FRESHER" });
    assert(
      fresherRes.jobs.length > 0 &&
        !fresherRes.jobs.some((j) => j.experienceLevel === "ZERO_TO_FIVE" || j.experienceLevel === "ONE_TO_THREE"),
      "Test C.1: 'FRESHER' filter excludes 0-5 yrs (Fluid AI) and 1-3 yrs (Uber)",
      `Count: ${fresherRes.jobs.length}`
    );

    const zeroToOneRes = await JobService.getPublishedJobs({ experienceLevel: "ZERO_TO_ONE", limit: 50 });
    assert(
      zeroToOneRes.jobs.some((j) => j.company.name === "Amazon") &&
        zeroToOneRes.jobs.some((j) => j.company.name === "Fluid AI"),
      "Test C.2: '0-1 Years' overlaps with 0-2 yrs (Amazon) and 0-5 yrs (Fluid AI)",
      `Count: ${zeroToOneRes.jobs.length}`
    );

    const oneToThreeRes = await JobService.getPublishedJobs({ experienceLevel: "ONE_TO_THREE" });
    assert(
      oneToThreeRes.jobs.some((j) => j.company.name === "Uber") &&
        oneToThreeRes.jobs.some((j) => j.company.name === "Fluid AI"),
      "Test C.3: '1-3 Years' matches Uber (1-3 yrs) and Fluid AI (0-5 yrs)",
      `Count: ${oneToThreeRes.jobs.length}`
    );

    const threeToFiveRes = await JobService.getPublishedJobs({ experienceLevel: "THREE_TO_FIVE" });
    assert(
      threeToFiveRes.jobs.some((j) => j.company.name === "Fluid AI") &&
        threeToFiveRes.jobs.some((j) => j.company.name === "Uber"),
      "Test C.4: '3-5 Years' matches Fluid AI and Uber at inclusive boundary 3",
      `Count: ${threeToFiveRes.jobs.length}`
    );

    // -------------------------------------------------------------------------
    // TEST D — Categories
    // -------------------------------------------------------------------------
    console.log("\n--- TEST D: JOB CATEGORIES ---");

    const internshipsRes = await JobService.getPublishedJobs({ category: "internships" });
    assert(
      internshipsRes.jobs.length >= 12 &&
        internshipsRes.jobs.every((j) => j.title.toLowerCase().includes("intern") || j.employmentType === "INTERNSHIP"),
      "Test D.1: Category 'internships' returns actual internships",
      `Count: ${internshipsRes.jobs.length}`
    );

    const sweCatRes = await JobService.getPublishedJobs({ category: "software-engineering" });
    assert(
      sweCatRes.jobs.length >= 5 &&
        sweCatRes.jobs.some((j) => j.company.name === "Google") &&
        sweCatRes.jobs.some((j) => j.company.name === "Amazon"),
      "Test D.2: Category 'software-engineering' returns software engineering jobs across companies",
      `Count: ${sweCatRes.jobs.length}`
    );

    const aimlCatRes = await JobService.getPublishedJobs({ category: "ai-ml-jobs" });
    assert(
      aimlCatRes.jobs.length >= 4 &&
        !aimlCatRes.jobs.some((j) => j.title.toLowerCase().includes("trainee")),
      "Test D.3: Category 'ai-ml-jobs' does NOT include 'Trainee Engineer'",
      `Count: ${aimlCatRes.jobs.length}`
    );

    // -------------------------------------------------------------------------
    // TEST E — Work Mode
    // -------------------------------------------------------------------------
    console.log("\n--- TEST E: WORK MODE ---");

    const remoteModeRes = await JobService.getPublishedJobs({ workMode: "REMOTE" });
    assert(
      remoteModeRes.jobs.length >= 3 &&
        remoteModeRes.jobs.every((j) => j.workMode === "REMOTE"),
      "Test E.1: WorkMode 'REMOTE' returns only REMOTE jobs",
      `Count: ${remoteModeRes.jobs.length}`
    );

    const hybridModeRes = await JobService.getPublishedJobs({ workMode: "HYBRID" });
    assert(
      hybridModeRes.jobs.length >= 3 &&
        hybridModeRes.jobs.every((j) => j.workMode === "HYBRID"),
      "Test E.2: WorkMode 'HYBRID' returns only HYBRID jobs",
      `Count: ${hybridModeRes.jobs.length}`
    );

    const onsiteModeRes = await JobService.getPublishedJobs({ workMode: "ONSITE" });
    assert(
      onsiteModeRes.jobs.length >= 10 &&
        onsiteModeRes.jobs.every((j) => j.workMode === "ONSITE"),
      "Test E.3: WorkMode 'ONSITE' returns only ONSITE jobs",
      `Count: ${onsiteModeRes.jobs.length}`
    );

    // -------------------------------------------------------------------------
    // TEST F — Employment Type
    // -------------------------------------------------------------------------
    console.log("\n--- TEST F: EMPLOYMENT TYPE ---");

    const internEmpRes = await JobService.getPublishedJobs({ employmentType: "INTERNSHIP" });
    assert(
      internEmpRes.jobs.length >= 12 &&
        internEmpRes.jobs.every((j) => j.title.toLowerCase().includes("intern") || j.employmentType === "INTERNSHIP"),
      "Test F.1: EmploymentType 'INTERNSHIP' includes all verified internships",
      `Count: ${internEmpRes.jobs.length}`
    );

    const fulltimeEmpRes = await JobService.getPublishedJobs({ employmentType: "FULL_TIME" });
    assert(
      fulltimeEmpRes.jobs.length > 0 &&
        !fulltimeEmpRes.jobs.some((j) => j.title.toLowerCase().includes("intern")),
      "Test F.2: EmploymentType 'FULL_TIME' does NOT include internships",
      `Count: ${fulltimeEmpRes.jobs.length}`
    );

    // -------------------------------------------------------------------------
    // TEST G — Referral Openings Filter
    // -------------------------------------------------------------------------
    console.log("\n--- TEST G: REFERRAL OPENINGS ---");

    const referralRes = await JobService.getPublishedJobs({ hasReferral: true });
    assert(
      referralRes.jobs.length > 0 &&
        referralRes.jobs.every((j) => j.hasReferral === true),
      "Test G.1: Referral filter returns only verified referral opportunities",
      `Count: ${referralRes.jobs.length}`
    );

    // -------------------------------------------------------------------------
    // TEST H — Sorting
    // -------------------------------------------------------------------------
    console.log("\n--- TEST H: SORTING ---");

    const newestRes = await JobService.getPublishedJobs({ sortBy: "newest" });
    const isNewestSorted = newestRes.jobs.every((job, i) => {
      if (i === 0) return true;
      return new Date(newestRes.jobs[i - 1].createdAt).getTime() >= new Date(job.createdAt).getTime();
    });
    assert(isNewestSorted, "Test H.1: SortBy 'newest' sorts strictly by publication date descending");

    const deadlineRes = await JobService.getPublishedJobs({ sortBy: "deadline" });
    const upcomingDeadlines = deadlineRes.jobs
      .filter((j) => j.applicationDeadline !== null)
      .map((j) => new Date(j.applicationDeadline).getTime());
    let isDeadlineSorted = true;
    for (let i = 1; i < upcomingDeadlines.length; i++) {
      if (upcomingDeadlines[i] < upcomingDeadlines[i - 1]) {
        isDeadlineSorted = false;
        break;
      }
    }
    assert(
      isDeadlineSorted && upcomingDeadlines.length > 0,
      "Test H.2: SortBy 'deadline' puts nearest upcoming deadlines first",
      `Upcoming deadlines count: ${upcomingDeadlines.length}`
    );

    const popularRes = await JobService.getPublishedJobs({ sortBy: "popular" });
    const isPopularSorted = popularRes.jobs.every((job, i) => {
      if (i === 0) return true;
      return popularRes.jobs[i - 1].viewCount >= job.viewCount;
    });
    assert(isPopularSorted, "Test H.3: SortBy 'popular' sorts by verified view engagement descending");

    // -------------------------------------------------------------------------
    // TEST I — Combined Filters (AND Logic)
    // -------------------------------------------------------------------------
    console.log("\n--- TEST I: COMBINED FILTERS (AND LOGIC) ---");

    const combo1 = await JobService.getPublishedJobs({
      search: "Python",
      workMode: "REMOTE",
      employmentType: "FULL_TIME",
    });
    assert(
      combo1.jobs.length >= 1 &&
        combo1.jobs[0].company.name === "Fluid AI" &&
        combo1.jobs.every((j) => j.workMode === "REMOTE" && j.employmentType === "FULL_TIME"),
      "Test I.1: Search 'Python' + WorkMode 'REMOTE' + Type 'FULL_TIME' ranks Fluid AI top and satisfies all conditions",
      `Found: ${combo1.jobs.map((j) => j.title).join(", ")}`
    );

    const combo2 = await JobService.getPublishedJobs({
      location: "Bengaluru",
      employmentType: "INTERNSHIP",
      hasReferral: true,
    });
    assert(
      combo2.jobs.length > 0 &&
        combo2.jobs.every(
          (j) =>
            (j.location.toLowerCase().includes("bengaluru") || j.workMode === "REMOTE") &&
            j.employmentType === "INTERNSHIP" &&
            j.hasReferral === true
        ),
      "Test I.2: Location 'Bengaluru' + Type 'INTERNSHIP' + Referral 'true' satisfies all conditions",
      `Count: ${combo2.jobs.length}`
    );

    // -------------------------------------------------------------------------
    // TEST J — Reset / Clear Filters
    // -------------------------------------------------------------------------
    console.log("\n--- TEST J: RESET / CLEAR FILTERS ---");

    const allUnfiltered = await JobService.getPublishedJobs({});
    const resetFromCombo = await JobService.getPublishedJobs(normalizeJobFilters({}));
    assert(
      allUnfiltered.total === resetFromCombo.total && allUnfiltered.total >= 20,
      "Test J.1: Resetting filters returns complete active published inventory",
      `Total: ${allUnfiltered.total}`
    );

    // -------------------------------------------------------------------------
    // TEST K — URL Query Parameter Normalization
    // -------------------------------------------------------------------------
    console.log("\n--- TEST K: URL PERSISTENCE & ALIASES ---");

    const rawUrlParams = {
      search: "full stack",
      location: "Hyderabad",
      experience: "0-1",
      category: "software-engineering",
      workMode: "hybrid",
      employmentType: "full-time",
      referral: "true",
      sort: "newest",
    };

    const normalizedParams = normalizeJobFilters(rawUrlParams);
    assert(
      normalizedParams.search === "full stack" &&
        normalizedParams.location === "Hyderabad" &&
        normalizedParams.experienceLevel === "ZERO_TO_ONE" &&
        normalizedParams.category === "software-engineering" &&
        normalizedParams.workMode === "HYBRID" &&
        normalizedParams.employmentType === "FULL_TIME" &&
        normalizedParams.hasReferral === true &&
        normalizedParams.sortBy === "newest",
      "Test K.1: Normalizes user URL query format cleanly into canonical filter state"
    );

    // -------------------------------------------------------------------------
    // TEST L — Pagination Across Full Inventory
    // -------------------------------------------------------------------------
    console.log("\n--- TEST L: PAGINATION ACROSS DATASET ---");

    const page1 = await JobService.getPublishedJobs({ limit: 5, page: 1 });
    const page2 = await JobService.getPublishedJobs({ limit: 5, page: 2 });
    assert(
      page1.jobs.length === 5 &&
        page2.jobs.length === 5 &&
        page1.jobs[0].id !== page2.jobs[0].id,
      "Test L.1: Pagination returns distinct sequential non-overlapping page records",
      `Page 1 total: ${page1.total}, Page 2 total: ${page2.total}`
    );

    console.log("\n=================================================");
    console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log("=================================================");

    await new Promise((r) => setTimeout(r, 2000));
    process.exit(failed > 0 ? 1 : 0);
  } catch (error) {
    console.error("Test execution failed with error:", error);
    process.exit(1);
  }
}

runTestSuite();
