import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  GoogleSheetsService,
  GOOGLE_SHEET_COLUMNS,
  generateApplicationId,
} from "../src/lib/services/googleSheetsService.ts";
import {
  CAREER_CONFIG,
  EVALUATION_MATRIX,
  OBSERVATION_COMPARISONS,
  SELECTION_STAGES,
} from "../src/lib/config/careerConfig.ts";

const ROOT = process.cwd();

test("Career Portal: Application ID Generator", () => {
  const id1 = generateApplicationId();
  const id2 = generateApplicationId();

  assert.match(id1, /^VAI-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/, "ID must match VAI-2026-XXXXXX format");
  assert.notEqual(id1, id2, "Generated IDs must be non-sequential and unique");
  assert.equal(id1.length, 15, "ID length must be exactly 15 characters");
});

test("Career Portal: Evaluation Matrix Weights Sum to 100%", () => {
  assert.equal(EVALUATION_MATRIX.length, 7, "Matrix must have 7 categories");
  const totalWeight = EVALUATION_MATRIX.reduce((acc, curr) => acc + curr.weight, 0);
  assert.equal(totalWeight, 100, "Evaluation matrix weights must sum to exactly 100%");
});

test("Career Portal: Google Sheets 37 Columns Specification", () => {
  assert.equal(GOOGLE_SHEET_COLUMNS.length, 37, "Must contain exactly 37 columns as defined in specification");
  assert.equal(GOOGLE_SHEET_COLUMNS[0], "Application ID");
  assert.equal(GOOGLE_SHEET_COLUMNS[1], "Submitted At");
  assert.equal(GOOGLE_SHEET_COLUMNS[2], "Status");
  assert.equal(GOOGLE_SHEET_COLUMNS[3], "Full Name");
  assert.equal(GOOGLE_SHEET_COLUMNS[4], "Email");
  assert.equal(GOOGLE_SHEET_COLUMNS[5], "Phone");
  assert.equal(GOOGLE_SHEET_COLUMNS[6], "City");
  assert.equal(GOOGLE_SHEET_COLUMNS[7], "Degree");
  assert.equal(GOOGLE_SHEET_COLUMNS[8], "College");
  assert.equal(GOOGLE_SHEET_COLUMNS[9], "Graduation Year");
  assert.equal(GOOGLE_SHEET_COLUMNS[10], "LinkedIn");
  assert.equal(GOOGLE_SHEET_COLUMNS[11], "GitHub");
  assert.equal(GOOGLE_SHEET_COLUMNS[12], "Portfolio");
  assert.equal(GOOGLE_SHEET_COLUMNS[13], "Programming Skills");
  assert.equal(GOOGLE_SHEET_COLUMNS[14], "AI Skills");
  assert.equal(GOOGLE_SHEET_COLUMNS[15], "AI Tools");
  assert.equal(GOOGLE_SHEET_COLUMNS[16], "Projects");
  assert.equal(GOOGLE_SHEET_COLUMNS[17], "Interview Count");
  assert.equal(GOOGLE_SHEET_COLUMNS[18], "Interview Verification");
  assert.equal(GOOGLE_SHEET_COLUMNS[19], "Product Problems");
  assert.equal(GOOGLE_SHEET_COLUMNS[20], "Bugs");
  assert.equal(GOOGLE_SHEET_COLUMNS[21], "UX Findings");
  assert.equal(GOOGLE_SHEET_COLUMNS[22], "AI Findings");
  assert.equal(GOOGLE_SHEET_COLUMNS[23], "Missing Features");
  assert.equal(GOOGLE_SHEET_COLUMNS[24], "Agentic AI Opportunities");
  assert.equal(GOOGLE_SHEET_COLUMNS[25], "Technical Improvements");
  assert.equal(GOOGLE_SHEET_COLUMNS[26], "Top 3 Priorities");
  assert.equal(GOOGLE_SHEET_COLUMNS[27], "Resume");
  assert.equal(GOOGLE_SHEET_COLUMNS[28], "Evidence");
  assert.equal(GOOGLE_SHEET_COLUMNS[29], "Reviewer Score");
  assert.equal(GOOGLE_SHEET_COLUMNS[30], "Technical Score");
  assert.equal(GOOGLE_SHEET_COLUMNS[31], "AI Score");
  assert.equal(GOOGLE_SHEET_COLUMNS[32], "Problem Solving Score");
  assert.equal(GOOGLE_SHEET_COLUMNS[33], "Communication Score");
  assert.equal(GOOGLE_SHEET_COLUMNS[34], "Final Decision");
  assert.equal(GOOGLE_SHEET_COLUMNS[35], "Stipend");
  assert.equal(GOOGLE_SHEET_COLUMNS[36], "Reviewer Notes");
});

test("Career Portal: Google Sheets Row Formatter", () => {
  const mockSubmission = {
    personalInfo: {
      fullName: "Alex Mercer",
      email: "alex.mercer@test.com",
      phone: "+91 9876543210",
      country: "India",
      city: "Bengaluru",
      linkedInUrl: "https://linkedin.com/in/alexmercer",
      githubUrl: "https://github.com/alexmercer",
      portfolioUrl: "https://alexmercer.dev",
    },
    education: {
      highestEducation: "Bachelor's Degree",
      degree: "B.Tech",
      branch: "Computer Science",
      college: "NIT Karnataka",
      graduationYear: "2026",
      status: "CURRENT_STUDENT",
    },
    skills: {
      programmingLanguages: ["Python", "TypeScript"],
      aiMlConcepts: ["LLMs", "AI Agents", "RAG"],
      aiTools: ["ChatGPT", "Cursor"],
      familiarityLevel: "INTERMEDIATE",
    },
    projects: [
      {
        name: "DocuAgent",
        description: "Autonomous RAG pipeline",
        problemSolved: "Fast doc queries",
        techStack: "Next.js, FastAPI",
        aiTechUsed: "LangChain, Chroma",
        contribution: "Engineered chunking",
        githubUrl: "https://github.com/alex/docuagent",
        liveUrl: "https://docuagent.dev",
      },
    ],
    productAnalysis: {
      mostImportantProblems: "Latency between speech endpoint and synthesis leads to turn ambiguity.",
      bugsAndDefects: "Microphone indicator sometimes sticks in listening mode after browser blur.",
      userExperience: "Need intermediate processing visualizer so user knows AI is formulating follow-up.",
      aiBehavior: "AI asks scripted questions rather than challenging unverified claims on project defense.",
      missingFeatures: "Need interactive sandbox for database queries during technical interviews.",
      agenticOpportunities: "Agent could dynamically generate mock APIs and tests on candidate code.",
      technicalImprovements: "Switch from HTTP polling to bidirectional WebSockets for low-latency turns.",
      prioritizationTop3: "1. WebSocket turns 2. Processing state UI 3. Dynamic claim verification",
      evidenceLink: "https://loom.com/share/test12345",
      evidenceNotes: "Recorded during behavioral interview turn 4",
    },
    thoughtQuestions: {
      whyAgenticAi: "Autonomous execution with reflection transforms LLMs from chatbots into real co-workers.",
      admiredAiProduct: "Cursor for its seamless composer workflow and contextual AST indexing.",
      singleImmediateImprovement: "Lower conversational turn latency under 600ms.",
      difficultProblemSolved: "Resolved state synchronization desync across concurrent WebSocket clients.",
      aiToolVerificationMethod: "Unit tests + boundary verification + manual inspection of reasoning chains.",
    },
    resumeUrl: "https://drive.google.com/file/d/testresume/view",
    consentAccurate: true,
    consentProcess: true,
  };

  const row = GoogleSheetsService.formatRow("VAI-2026-TEST01", mockSubmission, {
    interviewCount: 2,
    interviewVerification: "VERIFIED",
  });

  assert.equal(row.length, 37, "Formatted row must have exactly 37 items");
  assert.equal(row[0], "VAI-2026-TEST01");
  assert.equal(row[2], "NEW");
  assert.equal(row[3], "Alex Mercer");
  assert.equal(row[4], "alex.mercer@test.com");
  assert.equal(row[17], "2");
  assert.equal(row[18], "VERIFIED");
  assert.match(row[19], /Latency between speech endpoint/);
  assert.match(row[27], /https:\/\/drive.google.com/);
  assert.match(row[28], /https:\/\/loom.com/);
});

test("Career Portal: Google Sheets Local Queue Fallback", async () => {
  const origKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY;
  process.env.GOOGLE_SHEETS_PRIVATE_KEY = "";
  try {
    const mockSubmission = {
      personalInfo: {
        fullName: "Jane Doe",
        email: `jane.doe.${Date.now()}@example.com`,
        phone: "+91 9999988888",
        country: "India",
        city: "Hyderabad",
      },
      education: {
        highestEducation: "Bachelor's Degree",
        degree: "B.Tech",
        branch: "AI & Data Science",
        college: "IIT Hyderabad",
        graduationYear: "2025",
        status: "CURRENT_STUDENT",
      },
      skills: {
        programmingLanguages: ["Python"],
        aiMlConcepts: ["Agents"],
        aiTools: ["Claude"],
        familiarityLevel: "BEGINNER",
      },
      projects: [],
      productAnalysis: {
        mostImportantProblems: "Test observation for queue verification.",
        bugsAndDefects: "None observed in test.",
        userExperience: "Clean obsidian interface.",
        aiBehavior: "Very natural speech synthesis.",
        missingFeatures: "Docker sandbox execution.",
        agenticOpportunities: "Automated test generator.",
        technicalImprovements: "Cache interview stages in Redis.",
        prioritizationTop3: "1. Caching 2. Docker 3. Metrics",
      },
      thoughtQuestions: {
        whyAgenticAi: "Agentic AI enables self-directed discovery.",
        admiredAiProduct: "Linear AI agent for triage.",
        singleImmediateImprovement: "Add audio waveform visualization.",
        difficultProblemSolved: "Implemented distributed locking in Node.js.",
        aiToolVerificationMethod: "Test driven development and deterministic assertions.",
      },
      resumeUrl: "https://janedoe.me/resume.pdf",
      consentAccurate: true,
      consentProcess: true,
    };

    const appId = generateApplicationId();
    const res = await GoogleSheetsService.appendApplication(appId, mockSubmission, {
      interviewCount: 3,
      interviewVerification: "VERIFIED",
    });

    assert.ok(res.success, "appendApplication must return success: true");

    const fallbackFile = path.join(ROOT, ".data", "career-applications.json");
    assert.ok(fs.existsSync(fallbackFile), "Local fallback file must exist");
    const savedData = JSON.parse(fs.readFileSync(fallbackFile, "utf-8"));
    const found = savedData.find((entry) => entry.applicationId === appId);
    assert.ok(found, `Application ${appId} must be present in local fallback queue`);
    assert.equal(found.interviewData.interviewVerification, "VERIFIED");
  } finally {
    process.env.GOOGLE_SHEETS_PRIVATE_KEY = origKey;
  }
});

test("Career Portal: Environment Configuration & Secret Protection", () => {
  const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf-8");
  assert.ok(envExample.includes("GOOGLE_SHEETS_SPREADSHEET_ID="), "Must document GOOGLE_SHEETS_SPREADSHEET_ID");
  assert.ok(envExample.includes("GOOGLE_SHEETS_CLIENT_EMAIL="), "Must document GOOGLE_SHEETS_CLIENT_EMAIL");
  assert.ok(envExample.includes("GOOGLE_SHEETS_PRIVATE_KEY="), "Must document GOOGLE_SHEETS_PRIVATE_KEY");
  assert.ok(envExample.includes("CAREER_APPLICATION_SHEET_NAME="), "Must document CAREER_APPLICATION_SHEET_NAME");

  // Verify server-only rule
  assert.ok(
    !envExample.includes("NEXT_PUBLIC_GOOGLE_SHEETS_PRIVATE_KEY"),
    "Google private key must NEVER have NEXT_PUBLIC_ prefix"
  );
});

test("Career Portal: Route Files Exist and Build Correctly", () => {
  assert.ok(fs.existsSync(path.join(ROOT, "src", "app", "careers", "page.tsx")), "Careers landing page must exist");
  assert.ok(
    fs.existsSync(path.join(ROOT, "src", "app", "careers", "agentic-ai-engineer-intern", "page.tsx")),
    "Internship detail page must exist"
  );
  assert.ok(
    fs.existsSync(path.join(ROOT, "src", "app", "careers", "agentic-ai-engineer-intern", "apply", "page.tsx")),
    "Internship apply page must exist"
  );
  assert.ok(
    fs.existsSync(path.join(ROOT, "src", "app", "careers", "application-submitted", "page.tsx")),
    "Application submitted page must exist"
  );
  assert.ok(
    fs.existsSync(path.join(ROOT, "src", "app", "api", "careers", "applications", "route.ts")),
    "Career application submission API route must exist"
  );
  assert.ok(
    fs.existsSync(path.join(ROOT, "src", "app", "api", "careers", "eligibility", "route.ts")),
    "Career eligibility API route must exist"
  );
});

test("Career Portal: GET /api/careers/eligibility Handler Execution", async () => {
  const { GET } = await import("../src/app/api/careers/eligibility/route.ts");
  const req = {
    headers: new Map(),
    cookies: { get: () => undefined },
  };

  const response = await GET(req);
  assert.equal(response.status, 200, "Must return HTTP 200 for guest check");
  const data = await response.json();
  assert.equal(data.isAuthenticated, false, "Must return unauthenticated for guest");
  assert.equal(data.interviewCount, 0);
  assert.equal(data.isEligible, false);
  assert.equal(data.requiredCount, 1, "Must require exactly 1 interview session");
});

test("Career Portal: Stipend Configuration Verification", () => {
  assert.equal(CAREER_CONFIG.stipendAmount, "₹30,000/month");
  assert.equal(CAREER_CONFIG.stipendType, "Fixed");
  assert.match(CAREER_CONFIG.stipendDescription, /₹30,000/);
  assert.doesNotMatch(CAREER_CONFIG.stipendDescription, /Performance-based/i);
  assert.equal(CAREER_CONFIG.minimumRequiredInterviews, 1);
});

test("Career Portal: POST /api/careers/applications Validation, Duplication & Execution", async () => {
  const origKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY;
  process.env.GOOGLE_SHEETS_PRIVATE_KEY = "";
  try {
    const { POST } = await import("../src/app/api/careers/applications/route.ts");

    // 1. Invalid payload returns 400
    const invalidReq = {
      headers: { get: () => "127.0.0.1" },
      json: async () => ({ personalInfo: { fullName: "A" } }),
    };
    const invalidRes = await POST(invalidReq);
    assert.equal(invalidRes.status, 400, "Invalid payload must return 400");

    // 2. Missing Contribution in Project returns clear 400 error
    const missingContributionSubmission = {
      personalInfo: {
        fullName: "Test Candidate",
        email: `missing.contrib.${Date.now()}@test.com`,
        phone: "+91 9999999999",
        country: "India",
        city: "Hyderabad",
      },
      education: {
        highestEducation: "Bachelor's Degree",
        degree: "B.Tech",
        branch: "Computer Science",
        college: "IIIT Hyderabad",
        graduationYear: "2026",
        status: "CURRENT_STUDENT",
      },
      skills: {
        programmingLanguages: ["Python"],
        aiMlConcepts: ["LLMs"],
        aiTools: ["ChatGPT"],
        familiarityLevel: "INTERMEDIATE",
      },
      projects: [
        {
          name: "Project Alpha",
          description: "An AI search project",
          problemSolved: "Fast doc indexing",
          techStack: "Python, ChromaDB",
          contribution: "", // Missing contribution
        },
      ],
      productAnalysis: {
        mostImportantProblems: "Turn-taking latency between STT and speech synthesis causes conversational pause ambiguity.",
        bugsAndDefects: "Audio visualizer hangs when switching between tabs during active interview.",
        userExperience: "Need intermediate processing visualizer so user knows AI is formulating follow-up.",
        aiBehavior: "AI asks scripted questions rather than challenging unverified claims on project defense.",
        missingFeatures: "Need interactive sandbox for database queries during technical interviews.",
        agenticOpportunities: "Agent could dynamically generate mock APIs and tests on candidate code.",
        technicalImprovements: "Switch from HTTP polling to bidirectional WebSockets for low-latency turns.",
        prioritizationTop3: "1. WebSockets 2. Intermediate indicator 3. Code sandbox",
      },
      thoughtQuestions: {
        whyAgenticAi: "Autonomous execution with reflection unlocks superhuman developer leverage.",
        admiredAiProduct: "Cursor for its proactive inline edits and contextual repo awareness.",
        singleImmediateImprovement: "Add intermediate thinking indicators during speech synthesis pause.",
        difficultProblemSolved: "Implemented distributed consensus for microservice cache invalidation.",
        aiToolVerificationMethod: "Strict automated test suites, type checking, and boundary assertion testing.",
      },
      consentAccurate: true,
      consentProcess: true,
    };

    const missingContribRes = await POST({
      headers: { get: () => "127.0.0.1" },
      json: async () => missingContributionSubmission,
    });
    assert.equal(missingContribRes.status, 400);
    const missingContribData = await missingContribRes.json();
    assert.match(missingContribData.error, /contribution is required/i);

    // 3. Valid payload returns 200 and applicationId
    const testEmail = `candidate.${Date.now()}@veyra-test.com`;
    const idempotencyKey = `idem_${Date.now()}`;

    // Ensure candidate account exists for mandatory profile verification
    const { db } = await import("../src/lib/db.ts");
    await db.user.create({
      data: {
        id: `usr_test_${Date.now()}`,
        email: testEmail,
        name: "Test Candidate",
        passwordHash: "dummyhash",
      },
    }).catch(() => {});

    const validSubmission = {
      ...missingContributionSubmission,
      personalInfo: {
        ...missingContributionSubmission.personalInfo,
        email: testEmail,
        linkedInUrl: "linkedin.com/in/testcandidate", // Test URL normalization without https://
      },
      socialProof: {
        platform: "LinkedIn",
        postUrl: "https://linkedin.com/posts/testcandidate-review",
      },
      projects: [
        {
          name: "VoiceAgent",
          description: "Low latency audio pipeline",
          problemSolved: "Turn-taking feedback",
          techStack: "Node.js, WebSockets",
          aiTechUsed: "Cartesia, Gemini",
          contribution: "Engineered audio buffering and WebRTC pipeline",
          githubUrl: "https://github.com/maya/voiceagent",
          liveUrl: "https://voiceagent.dev",
        },
      ],
      idempotencyKey,
    };

    const validReq = {
      headers: { get: () => "127.0.0.1" },
      json: async () => validSubmission,
    };

    const validRes = await POST(validReq);
    assert.equal(validRes.status, 200, "Valid submission must return 200");
    const data = await validRes.json();
    assert.equal(data.success, true);
    assert.match(data.applicationId, /^VAI-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);

    // 4. Idempotent submission returns HTTP 200 with same applicationId
    const idempotentRes = await POST(validReq);
    assert.equal(idempotentRes.status, 200, "Idempotent submission must return 200 OK");
    const idempData = await idempotentRes.json();
    assert.equal(idempData.applicationId, data.applicationId);
    assert.equal(idempData.idempotent, true);

    // 5. Duplicate submission with different idempotency key returns 409
    const dupReq = {
      headers: { get: () => "127.0.0.1" },
      json: async () => ({ ...validSubmission, idempotencyKey: `diff_${Date.now()}` }),
    };
    const dupRes = await POST(dupReq);
    assert.equal(dupRes.status, 409, "Duplicate submission with same email must return 409 Conflict");
    const dupData = await dupRes.json();
    assert.match(dupData.error, /already been submitted for/i);
  } finally {
    process.env.GOOGLE_SHEETS_PRIVATE_KEY = origKey;
  }
});

test("Career Portal: Contact API /api/contact Validation & Ticket Dispatch", async () => {
  const { POST } = await import("../src/app/api/contact/route.ts");

  // 1. Missing message returns 400
  const invalidRes = await POST({
    headers: { get: () => "127.0.0.1" },
    json: async () => ({ name: "Test User", email: "test@example.com", subject: "Help" }),
  });
  assert.equal(invalidRes.status, 400);

  // 2. Valid contact submission returns 200 and ticket ID
  const validContactRes = await POST({
    headers: { get: () => "127.0.0.1" },
    json: async () => ({
      name: "Applicant Test",
      email: "applicant@test.com",
      category: "INTERNSHIP_APPLICATION",
      subject: "Question about project contribution field",
      message: "I completed the form and want to verify that my contribution description was received.",
    }),
  });
  assert.equal(validContactRes.status, 200);
  const data = await validContactRes.json();
  assert.equal(data.success, true);
  assert.match(data.ticketId, /^SUP-2026-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$/);
});

test("Career Portal: LinkedIn & Social URL Flexible Normalization", async () => {
  const { POST } = await import("../src/app/api/careers/applications/route.ts");
  const { db } = await import("../src/lib/db.ts");

  const testEmail = `linkedin.norm.${Date.now()}@veyra-test.com`;
  await db.user.create({
    data: {
      id: `usr_linkedin_${Date.now()}`,
      email: testEmail,
      name: "LinkedIn Normalization Candidate",
      passwordHash: "dummyhash",
    },
  }).catch(() => {});

  const variations = [
    "linkedin.com/in/john-doe",
    "www.linkedin.com/in/john-doe",
    "https://linkedin.com/in/john-doe",
    "https://www.linkedin.com/in/john-doe/",
    "in/john-doe",
    "@john-doe",
  ];

  let idx = 0;
  for (const rawLinkedIn of variations) {
    idx++;
    const testEmail = `linkedin.norm.${idx}.${Date.now()}@veyra-test.com`;
    await db.user.create({
      data: {
        id: `usr_linkedin_${idx}_${Date.now()}`,
        email: testEmail,
        name: `LinkedIn Normalization Candidate ${idx}`,
        passwordHash: "dummyhash",
      },
    }).catch(() => {});

    const payload = {
      personalInfo: {
        fullName: "John Doe",
        email: testEmail,
        phone: "+91 9876543210",
        country: "India",
        city: "Bengaluru",
        linkedInUrl: rawLinkedIn,
        githubUrl: "github.com/johndoe", // also verify github normalization
      },
      education: {
        highestEducation: "Bachelor's Degree",
        degree: "B.Tech",
        branch: "Computer Science",
        college: "BITS Pilani",
        graduationYear: "2026",
        status: "CURRENT_STUDENT",
      },
      skills: {
        programmingLanguages: ["TypeScript"],
        aiMlConcepts: ["LLMs"],
        aiTools: ["Cursor"],
        familiarityLevel: "INTERMEDIATE",
      },
      projects: [
        {
          name: "Project Beta",
          description: "Search system",
          problemSolved: "Fast retrieval",
          techStack: "TypeScript",
          contribution: "Built indexing logic",
          githubUrl: "github.com/johndoe/beta",
        },
      ],
      productAnalysis: {
        mostImportantProblems: "Latency in audio turns creates conversational friction during interviews.",
        bugsAndDefects: "None observed in initial smoke tests.",
        userExperience: "Clean and responsive feedback.",
        aiBehavior: "Dynamic follow-up questions were relevant.",
        missingFeatures: "Need interactive sandbox.",
        agenticOpportunities: "Agent could verify code in background.",
        technicalImprovements: "Use WebSockets.",
        prioritizationTop3: "1. WebSockets 2. Code execution 3. Hints",
      },
      thoughtQuestions: {
        whyAgenticAi: "Autonomous execution with reflection unlocks developer leverage.",
        admiredAiProduct: "Cursor for inline editing.",
        singleImmediateImprovement: "Intermediate thinking indicators.",
        difficultProblemSolved: "Distributed consensus.",
        aiToolVerificationMethod: "Strict automated test suites.",
      },
      socialProof: {
        platform: "LinkedIn",
        postUrl: "linkedin.com/posts/johndoe-review",
      },
      consentAccurate: true,
      consentProcess: true,
      idempotencyKey: `idem_norm_${Date.now()}_${Math.random()}`,
    };

    const res = await POST({
      headers: { get: () => `127.0.0.${idx}` },
      json: async () => payload,
    });

    assert.equal(res.status, 200, `Expected 200 for LinkedIn URL variation: "${rawLinkedIn}"`);
    const data = await res.json();
    assert.equal(data.success, true);
  }
});

test("Career Portal: Multi-Platform Social Proof Acceptance (Twitter/X, Instagram, YouTube, Reddit, Other)", async () => {
  const { POST } = await import("../src/app/api/careers/applications/route.ts");
  const { db } = await import("../src/lib/db.ts");

  const socialPlatformsToTest = [
    { platform: "Twitter / X", url: "x.com/alexdev/status/1848291029384729" },
    { platform: "Twitter / X", url: "https://twitter.com/alexdev/status/1848291029384729" },
    { platform: "Instagram", url: "instagram.com/p/DBc8928392" },
    { platform: "Instagram", url: "https://www.instagram.com/reel/DBc8928392/" },
    { platform: "YouTube", url: "youtube.com/watch?v=dQw4w9WgXcQ" },
    { platform: "YouTube", url: "https://youtu.be/dQw4w9WgXcQ" },
    { platform: "Reddit", url: "reddit.com/r/reactjs/comments/17xyz/veyrai_interview_review" },
    { platform: "Other", url: "threads.net/@alexdev/post/DA123456" },
    { platform: "Other", url: "https://medium.com/@alexdev/building-with-veyrai" },
  ];

  let testIdx = 100;
  for (const item of socialPlatformsToTest) {
    testIdx++;
    const testEmail = `social.${testIdx}.${Date.now()}@veyra-test.com`;
    await db.user.create({
      data: {
        id: `usr_soc_${testIdx}_${Date.now()}`,
        email: testEmail,
        name: `Social Candidate ${testIdx}`,
        passwordHash: "hash123",
      },
    }).catch(() => {});

    const payload = {
      personalInfo: {
        fullName: "Alex Rivera",
        email: testEmail,
        phone: "+91 9123456789",
        country: "India",
        city: "Mumbai",
        linkedInUrl: "linkedin.com/in/alexrivera",
        githubUrl: "github.com/alexrivera",
      },
      education: {
        highestEducation: "Bachelor's Degree",
        degree: "B.E.",
        branch: "Information Technology",
        college: "VJTI Mumbai",
        graduationYear: "2026",
        status: "CURRENT_STUDENT",
      },
      skills: {
        programmingLanguages: ["Python", "Go"],
        aiMlConcepts: ["RAG", "Embeddings"],
        aiTools: ["Gemini"],
        familiarityLevel: "ADVANCED",
      },
      projects: [
        {
          name: "OmniSearch",
          description: "Semantic search engine",
          problemSolved: "Fast lookup",
          techStack: "Go, Vector DB",
          contribution: "Engineered indexing and reranking pipeline",
        },
      ],
      productAnalysis: {
        mostImportantProblems: "Latency in audio streaming during speech synthesis turns.",
        bugsAndDefects: "Microphone permission banner persists on page reload.",
        userExperience: "High fidelity audio with clear turn indicators.",
        aiBehavior: "Dynamic follow-up questions adapted to background.",
        missingFeatures: "Need downloadable PDF diagnostics.",
        agenticOpportunities: "Autonomous agent synthesizing multi-round interview feedback.",
        technicalImprovements: "Adopt WebSockets for sub-200ms audio latency.",
        prioritizationTop3: "1. WebSockets 2. PDF report 3. Clean mic UI",
      },
      thoughtQuestions: {
        whyAgenticAi: "Autonomous execution with reflection unlocks developer leverage.",
        admiredAiProduct: "Cursor for inline editing.",
        singleImmediateImprovement: "Intermediate thinking indicators.",
        difficultProblemSolved: "Distributed consensus.",
        aiToolVerificationMethod: "Strict automated test suites.",
      },
      socialProof: {
        platform: item.platform,
        postUrl: item.url,
      },
      consentAccurate: true,
      consentProcess: true,
      idempotencyKey: `idem_soc_${Date.now()}_${Math.random()}`,
    };

    const res = await POST({
      headers: { get: () => `10.0.0.${testIdx}` },
      json: async () => payload,
    });

    assert.equal(res.status, 200, `Expected 200 for platform "${item.platform}" with URL "${item.url}"`);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.match(data.applicationId, /^VAI-2026-/);
  }
});

test("Career Portal: Unconstrained Social & Portfolio Links (lnkd.in, plain text, handles)", async () => {
  const { POST } = await import("../src/app/api/careers/applications/route.ts");
  const { db } = await import("../src/lib/db.ts");

  // Specific user test cases: shortened lnkd.in URLs, plain text descriptions, handles with spaces
  const unconstrainedCases = [
    {
      label: "Daiwik exact shortened LinkedIn post URL",
      socialProof: { platform: "LinkedIn", postUrl: "https://lnkd.in/p/gR4gYKnB" },
      linkedInUrl: "https://lnkd.in/in/daiwik",
      githubUrl: "github.com/pendotadaiwik",
      resumeUrl: "https://drive.google.com/file/d/123/view",
    },
    {
      label: "Shortened URL without protocol",
      socialProof: { platform: "LinkedIn", postUrl: "lnkd.in/p/gR4gYKnB" },
      linkedInUrl: "in/daiwik-pendota",
      githubUrl: "github: daiwik",
      resumeUrl: "sent via drive link",
    },
    {
      label: "Plain text social note and uploaded screenshot",
      socialProof: {
        platform: "Other",
        postUrl: "Shared product audit on LinkedIn timeline",
        proofPhotoBase64: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        proofPhotoFileName: "post_screenshot.png",
      },
      linkedInUrl: "pendota daiwik",
      githubUrl: "n/a",
      resumeUrl: "resume attached in profile",
    },
  ];

  let caseIdx = 200;
  for (const c of unconstrainedCases) {
    caseIdx++;
    const testEmail = `unconstrained.${caseIdx}.${Date.now()}@veyra-test.com`;
    await db.user.create({
      data: {
        id: `usr_unc_${caseIdx}_${Date.now()}`,
        email: testEmail,
        name: `Candidate ${caseIdx}`,
        passwordHash: "hash123",
      },
    }).catch(() => {});

    const payload = {
      personalInfo: {
        fullName: "Pendota Daiwik",
        email: testEmail,
        phone: "+91 9876543210",
        country: "India",
        city: "Hyderabad",
        linkedInUrl: c.linkedInUrl,
        githubUrl: c.githubUrl,
        portfolioUrl: "https://daiwik.me",
      },
      education: {
        highestEducation: "Bachelor's Degree",
        degree: "B.Tech",
        branch: "Computer Science",
        college: "CBIT Hyderabad",
        graduationYear: "2026",
        status: "CURRENT_STUDENT",
      },
      skills: {
        programmingLanguages: ["Python", "JavaScript"],
        aiMlConcepts: ["Agents", "LLMs"],
        aiTools: ["Claude", "ChatGPT"],
        familiarityLevel: "INTERMEDIATE",
      },
      projects: [
        {
          name: "Agent Audit System",
          description: "Audit agent performance",
          problemSolved: "Context drift",
          techStack: "TypeScript, Python",
          contribution: "Built evaluation pipeline",
          githubUrl: "github.com/daiwik/audit",
          liveUrl: "audit.daiwik.me",
        },
      ],
      productAnalysis: {
        mostImportantProblems: "Audio stream delay when TTS model generates responses.",
        bugsAndDefects: "Invalid URL error was preventing submission with shortened links.",
        userExperience: "Clean obsidian dark mode with fast turn indicators.",
        aiBehavior: "Acknowledges honesty when candidate says they don't know.",
        missingFeatures: "Allow all link formats and shortened social URLs.",
        agenticOpportunities: "Autonomous bug triage based on candidate reports.",
        technicalImprovements: "Remove restrictive regex and URL constructors on form links.",
        prioritizationTop3: "1. Unconstrained links 2. WebSockets 3. Adaptive engine",
        evidenceLink: "https://lnkd.in/p/gR4gYKnB",
      },
      thoughtQuestions: {
        whyAgenticAi: "Agentic AI enables autonomous reasoning and iteration.",
        admiredAiProduct: "Cursor for fluid code modification.",
        singleImmediateImprovement: "Zero link restrictions on forms.",
        difficultProblemSolved: "Distributed state synchronization.",
        aiToolVerificationMethod: "Automated regression tests and assertions.",
      },
      socialProof: c.socialProof,
      resumeUrl: c.resumeUrl,
      consentAccurate: true,
      consentProcess: true,
      idempotencyKey: `idem_unc_${Date.now()}_${Math.random()}`,
    };

    const res = await POST({
      headers: { get: () => `10.1.0.${caseIdx}` },
      json: async () => payload,
    });

    assert.equal(res.status, 200, `Expected 200 for case "${c.label}"`);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.match(data.applicationId, /^VAI-2026-/);
  }
});

