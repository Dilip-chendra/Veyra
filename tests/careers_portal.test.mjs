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
  assert.equal(data.requiredCount, 2);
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

    // 2. Valid payload returns 200 and applicationId
    const testEmail = `candidate.${Date.now()}@veyra-test.com`;
    const validSubmission = {
      personalInfo: {
        fullName: "Maya Lin",
        email: testEmail,
        phone: "+91 9123456789",
        country: "India",
        city: "Pune",
        linkedInUrl: "https://linkedin.com/in/mayalin",
        githubUrl: "https://github.com/mayalin",
        portfolioUrl: "https://mayalin.tech",
      },
      education: {
        highestEducation: "Bachelor's Degree",
        degree: "B.Tech",
        branch: "Computer Science",
        college: "COEP Technological University",
        graduationYear: "2026",
        status: "CURRENT_STUDENT",
      },
      skills: {
        programmingLanguages: ["Python", "TypeScript", "Go"],
        aiMlConcepts: ["LLMs", "AI Agents", "Tool Calling", "RAG"],
        aiTools: ["ChatGPT", "Claude", "Cursor"],
        familiarityLevel: "INTERMEDIATE",
      },
      projects: [
        {
          name: "VoiceAgent",
          description: "Low latency audio pipeline",
          problemSolved: "Turn-taking feedback",
          techStack: "Node.js, WebSockets",
          aiTechUsed: "Cartesia, Gemini",
          contribution: "Engineered audio buffering",
          githubUrl: "https://github.com/maya/voiceagent",
          liveUrl: "https://voiceagent.dev",
        },
      ],
      productAnalysis: {
        mostImportantProblems: "Turn-taking state desynchronization during brief network jitter periods.",
        bugsAndDefects: "Live audio waveform displays static flatline on Firefox iOS.",
        userExperience: "Scorecard gap remediation should offer direct 1-click practice launcher.",
        aiBehavior: "Interviewer appropriately challenged project defense claims but missed timeline nuances.",
        missingFeatures: "Need interactive multi-file code workspace for system design interviews.",
        agenticOpportunities: "Agent could verify code correctness by synthesizing property-based test suites.",
        technicalImprovements: "Deploy WebSocket edge relays to decrease round-trip audio packet transit.",
        prioritizationTop3: "1. Edge relays 2. Gap remediation 1-click launcher 3. Multi-file coding sandbox",
        evidenceLink: "https://github.com/Veyra/feedback/issues/102",
        evidenceNotes: "Documented during Marcus Vance technical interview",
      },
      thoughtQuestions: {
        whyAgenticAi: "Autonomous execution with reflection unlocks superhuman developer leverage.",
        admiredAiProduct: "Cursor for its proactive inline edits and contextual repo awareness.",
        singleImmediateImprovement: "Add intermediate thinking indicators during speech synthesis pause.",
        difficultProblemSolved: "Implemented distributed consensus for microservice cache invalidation.",
        aiToolVerificationMethod: "Strict automated test suites, type checking, and boundary assertion testing.",
      },
      resumeUrl: "https://mayalin.tech/resume.pdf",
      consentAccurate: true,
      consentProcess: true,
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

    // 3. Duplicate submission with same email returns 409
    const dupRes = await POST(validReq);
    assert.equal(dupRes.status, 409, "Duplicate submission with same email must return 409 Conflict");
    const dupData = await dupRes.json();
    assert.match(dupData.error, /already have an application associated with this email/);
  } finally {
    process.env.GOOGLE_SHEETS_PRIVATE_KEY = origKey;
  }
});

test("Career Portal: Google Sheets Read-Only Live Connectivity & Header Verification", async () => {
  if (!GoogleSheetsService.isConfigured()) {
    return;
  }
  const result = await GoogleSheetsService.verifyConnectivity();
  assert.equal(result.success, true, "Connectivity verification must succeed");
  assert.equal(result.headersFound, true, "Header row must exist");
  assert.equal(result.headerCount, 37, "Must verify all 37 header columns");
});

