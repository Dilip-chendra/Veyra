import test from "node:test";
import assert from "node:assert/strict";
import { ResumeService } from "../src/lib/services/resumeService.ts";
import { JobDescriptionService } from "../src/lib/services/jobDescriptionService.ts";

test("ResumeService extracts technologies and quantified metric claims", () => {
  const resumeText = `
    Senior Software Engineer at Stripe (2021 - Present)
    • Architected high-throughput payment settlement engine using Go, PostgreSQL, and Kafka.
    • Reduced model latency by 40% using Redis distributed caching.
    • Scaled system to handle 150k transactions per second.
  `;

  const parsed = ResumeService.parseResumeText(resumeText);
  assert.ok(parsed.technologies.includes("Go"));
  assert.ok(parsed.technologies.includes("PostgreSQL"));
  assert.ok(parsed.technologies.includes("Kafka"));
  assert.ok(parsed.technologies.includes("Redis"));
  assert.ok(parsed.claims.some(c => c.includes("latency by 40%")));
  assert.ok(parsed.metrics.some(m => m.includes("40%") || m.includes("150k")));
});

test("JobDescriptionService extracts competencies and generates dynamic stages", () => {
  const jdText = `
    Role: Principal Distributed Systems Engineer
    Requirements:
    - Deep mastery of microservices and system design
    - Experience with Kafka, Redis, and PostgreSQL
    - Focus on high-availability and fault tolerance
  `;

  const parsed = JobDescriptionService.parseJobDescription(jdText, "Principal Distributed Systems Engineer");
  assert.equal(parsed.title, "Principal Distributed Systems Engineer");
  assert.ok(parsed.requiredSkills.includes("Kafka") || parsed.requiredSkills.includes("PostgreSQL"));

  const blueprint = JobDescriptionService.generateBlueprint(parsed, 45, "PROFESSIONAL", "ADAPTIVE");
  assert.equal(blueprint.durationMinutes, 45);
  assert.ok(blueprint.stages.length >= 4);
  assert.ok(blueprint.initialQuestion.includes("Principal Distributed Systems Engineer"));
});

test("ResumeService: extracts complete multi-project descriptions and identifies missing info", () => {
  const resumeText = `
    Jane Doe | Senior ML & Systems Engineer
    GitHub: https://github.com/janedoe

    PROJECTS
    Credit Card Fraud Detection using Machine Learning
    • Developed a real-time fraud scoring pipeline in Python using XGBoost and SMOTE.
    • Evaluated on the Kaggle credit card transaction dataset containing 284k records.
    • Handled extreme 0.17% class imbalance using precision-recall optimization.
    • Achieved 98.4% PR-AUC and reduced false positive blocks by 35%.
    • Code: https://github.com/janedoe/credit-card-fraud-detection

    Autonomous Code Review Agent
    • Built a GitHub Actions bot for automated pull request vulnerability scanning.
    • Integrated vector search over codebase ASTs using LangChain and Qdrant.
    • Reduced code review turnaround time by 50% for 40 active engineers.
  `;

  const parsed = ResumeService.parseResumeText(resumeText);
  assert.equal(parsed.projects.length, 2);

  const fraudProj = parsed.projects[0];
  assert.ok(fraudProj.name.includes("Credit Card Fraud"));
  assert.ok(fraudProj.description.includes("XGBoost"));
  assert.ok(fraudProj.technologies.includes("Python") || fraudProj.technologies.includes("XGBoost"));
  assert.ok(fraudProj.algorithms?.includes("XGBoost") || fraudProj.algorithms?.includes("SMOTE"));
  assert.ok(fraudProj.githubUrl?.includes("github.com/janedoe/credit-card-fraud-detection"));
  assert.ok(fraudProj.candidateContribution && fraudProj.candidateContribution.length >= 1);

  const agentProj = parsed.projects[1];
  assert.ok(agentProj.name.includes("Autonomous Code Review Agent"));
  assert.ok(agentProj.technologies.includes("LangChain") || agentProj.technologies.includes("Qdrant"));
});

test("ResumeService: identifies missing information when project title has minimal detail", () => {
  const resumeText = `
    PROJECTS
    Credit Card Fraud Detection
    • Simple machine learning model.
  `;

  const parsed = ResumeService.parseResumeText(resumeText);
  assert.equal(parsed.projects.length, 1);
  const proj = parsed.projects[0];
  assert.equal(proj.name, "Credit Card Fraud Detection");
  assert.ok(proj.missingInformation && proj.missingInformation.length > 0);
  assert.ok(proj.missingInformation.some(m => m.includes("models or algorithms") || m.includes("dataset")));
});
