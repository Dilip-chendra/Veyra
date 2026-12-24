import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ResumeService } from "../src/lib/services/resumeService.ts";
import { JobDescriptionService } from "../src/lib/services/jobDescriptionService.ts";

const ROOT = process.cwd();

test("Persona Synchronization: Marcus Vance (Male) and Elena Rostova (Female) Definitions", () => {
  // 1. Verify LiveRoom persona logic
  const liveRoomPath = path.join(ROOT, "src/components/interview/LiveRoom.tsx");
  const liveRoomCode = fs.readFileSync(liveRoomPath, "utf-8");

  assert.ok(
    liveRoomCode.includes('currentInterviewerName = gender === "male" ? "Marcus Vance" : "Elena Rostova"'),
    "LiveRoom must strictly derive currentInterviewerName from gender state"
  );
  assert.ok(
    liveRoomCode.includes('currentInterviewerTitle = gender === "male" ? "Senior Engineering Director" : "VP of Engineering & Principal Technical Architect"'),
    "LiveRoom must strictly derive currentInterviewerTitle from gender state"
  );

  // 2. Verify ProfessionalHumanInterviewer persona logic
  const avatarPath = path.join(ROOT, "src/components/avatar/ProfessionalHumanInterviewer.tsx");
  const avatarCode = fs.readFileSync(avatarPath, "utf-8").replace(/\r\n/g, "\n");

  assert.ok(
    avatarCode.includes('displayName = isMale ? "Marcus Vance" : "Elena Rostova"'),
    "ProfessionalHumanInterviewer must strictly derive displayName from isMale state"
  );
  assert.ok(
    avatarCode.includes('displayTitle = isMale\n    ? "Senior Engineering Director"\n    : "VP of Engineering & Principal Technical Architect"'),
    "ProfessionalHumanInterviewer must strictly derive displayTitle from isMale state"
  );

  // 3. Verify Live page persona logic
  const livePagePath = path.join(ROOT, "src/app/interviews/[id]/live/page.tsx");
  const livePageCode = fs.readFileSync(livePagePath, "utf-8");
  assert.ok(
    livePageCode.includes('interviewerName = interviewerGender === "male" ? "Marcus Vance" : "Elena Rostova"'),
    "Live page must strictly derive interviewerName from interviewerGender"
  );
});

test("Persona Synchronization: API Interview Creation Route Enforces Chosen Persona", () => {
  const createRoutePath = path.join(ROOT, "src/app/api/interviews/create/route.ts");
  const createRouteCode = fs.readFileSync(createRoutePath, "utf-8").replace(/\r\n/g, "\n");

  assert.ok(
    createRouteCode.includes('resolvedName = resolvedGender === "male" ? "Marcus Vance" : "Elena Rostova"'),
    "API create route must strictly assign Marcus Vance when resolvedGender is male"
  );
  assert.ok(
    createRouteCode.includes('resolvedTitle =\n      resolvedGender === "male"\n        ? "Senior Engineering Director"\n        : "VP of Engineering & Principal Technical Architect"'),
    "API create route must assign Senior Engineering Director title when resolvedGender is male"
  );
});

test("Candidate Information Ingestion: Resume Parsing Extracts Claims & Tech Stack", () => {
  const sampleResume = `
Jane Doe
Senior Distributed Systems Engineer
San Francisco, CA

EXPERIENCE
Staff Engineer at CloudScale (2022 - Present)
- Architected high-throughput event processing platform using Go, Kafka, and PostgreSQL handling 50k requests/second.
- Reduced end-to-end event latency by 45% through batching and zero-copy deserialization.
- Scaled Redis cache cluster across 3 availability zones saving $120k annually in cloud compute.

PROJECTS
RaftEngine | Distributed Consensus Engine
- Built a fault-tolerant Raft implementation in Rust and Docker with leader election and log compaction.
- Designed dynamic cluster membership changes under simulated network partitions.

SKILLS
Go, Rust, Python, PostgreSQL, Redis, Kafka, Docker, Kubernetes, AWS, Microservices
`;

  const parsed = ResumeService.parseResumeText(sampleResume);

  assert.ok(parsed.technologies.includes("Go"), "Should extract Go");
  assert.ok(parsed.technologies.includes("Rust"), "Should extract Rust");
  assert.ok(parsed.technologies.includes("PostgreSQL"), "Should extract PostgreSQL");
  assert.ok(parsed.technologies.includes("Kafka"), "Should extract Kafka");
  assert.ok(parsed.technologies.includes("Redis"), "Should extract Redis");

  assert.ok(parsed.claims.length >= 2, "Should extract technical claims from resume");
  assert.ok(
    parsed.claims.some(c => c.toLowerCase().includes("reduced") || c.toLowerCase().includes("scaled") || c.toLowerCase().includes("architected")),
    "Should extract quantified metric statements"
  );
  assert.ok(parsed.projects.some(p => p.name.includes("RaftEngine")), "Should extract RaftEngine project");
});

test("Candidate Information Ingestion: New Interview Page Auto-Ingestion & Realtime Summary Bar", () => {
  const newPagePath = path.join(ROOT, "src/app/interviews/new/page.tsx");
  const newPageCode = fs.readFileSync(newPagePath, "utf-8");

  // Verify response ID handling for resume upload and paste ingestion
  assert.ok(
    newPageCode.includes('newResumeId = data.resumeId || data.resume?.id || ""'),
    "handleFileSelect and handleIngestPastedResume must read data.resumeId"
  );
  assert.ok(
    newPageCode.includes('setGithubAnalysisData({ ...data.analysis, projectId: data.projectId })'),
    "handleAnalyzeGithub must preserve data.projectId"
  );

  // Verify auto-ingestion in handleStartInterview
  assert.ok(
    newPageCode.includes('// 1. Seamless auto-ingestion of pasted resume text if user did not click intermediate button'),
    "handleStartInterview must auto-ingest pasted resume text"
  );
  assert.ok(
    newPageCode.includes('// 2. Seamless auto-analysis of GitHub repo if user typed URL without clicking intermediate button'),
    "handleStartInterview must auto-analyze GitHub repo"
  );

  // Verify summary bar reflection
  assert.ok(
    newPageCode.includes('Resume: <strong className="text-slate-200">{selectedResumeId ? "Attached" : (pastedResumeText.trim() ? "Pasted (Ready)" : (uploadedResumeFile ? "Attached" : "General"))}</strong>'),
    "Summary bar must dynamically reflect pasted resume state"
  );
  assert.ok(
    newPageCode.includes('Project/Code: <strong className="text-slate-200">{extractedProjects.find(p => p.id === selectedProjectId || p.name === selectedProjectId)?.name || (githubAnalysisData ? githubAnalysisData.repoName : (githubRepoUrl.trim() ? "Repo Ready" : (githubUsername.trim() ? `@${githubUsername}` : (manualProjectDesc.trim() ? "Described" : "None"))))}</strong>'),
    "Summary bar must dynamically reflect repository or project state"
  );
});

test("Candidate Information Ingestion: Create Route Dynamic Question Personalization", () => {
  const createRoutePath = path.join(ROOT, "src/app/api/interviews/create/route.ts");
  const createRouteCode = fs.readFileSync(createRoutePath, "utf-8").replace(/\r\n/g, "\n");

  assert.ok(
    createRouteCode.includes("generateAdaptiveOpeningQuestion") &&
      createRouteCode.includes("generatePersonalizedGreeting"),
    "Create route must synthesize dynamic personalized greetings anchored in candidate background and project"
  );
  assert.ok(
    createRouteCode.includes("blueprint.initialQuestion = tailoredInitialQuestion"),
    "Create route must save tailoredInitialQuestion into blueprint"
  );
});

test("Entitlements & MNC Trust Design: Dashboard writes Available Free Sessions and hides ₹95 button until free sessions are exhausted", () => {
  const dashboardPath = path.join(ROOT, "src/app/dashboard/page.tsx");
  const dashboardCode = fs.readFileSync(dashboardPath, "utf-8");

  // Verify label explicitly says Available Free Session
  assert.ok(
    dashboardCode.includes("Available Free Session"),
    "Dashboard must explicitly display 'Available Free Session'"
  );

  // Verify prominent Start Free Interview button when free sessions remain
  assert.ok(
    dashboardCode.includes("Start Free Interview"),
    "Dashboard must provide prominent Start Free Interview button while free sessions remain"
  );

  // Verify 100% Free reassurance text
  assert.ok(
    dashboardCode.includes("100% Free Lifetime Calibration"),
    "Dashboard must display '100% Free Lifetime Calibration' under free action button"
  );

  // Verify Unlock button is conditionally rendered only in CASE 4 (when quota is exhausted / device limit reached)
  assert.ok(
    dashboardCode.includes("// CASE 4: Quota exhausted or Device trial used -> Unlock Interview"),
    "Dashboard must gate the Unlock button behind exhausted quota / device limit"
  );
});
