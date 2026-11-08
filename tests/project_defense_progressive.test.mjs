import test from "node:test";
import assert from "node:assert/strict";
import { ProjectDefenseService } from "../src/lib/services/projectDefenseService.ts";
import { InterviewBrain } from "../src/lib/services/interviewBrain.ts";

test("ProjectDefenseService: Generates progressive 5-level defense plan", () => {
  const plan = ProjectDefenseService.generateDefensePlan(
    "Credit Card Fraud Detection",
    {
      owner: "candidate",
      repoName: "credit-card-fraud",
      description: "ML pipeline",
      stars: 5,
      languages: { Python: 1000 },
      primaryLanguage: "Python",
      tree: [],
      readme: "",
      architectureSummary: "Python ML project",
      dependencySummary: { pip: ["xgboost", "scikit-learn"] },
      detectedFrameworks: ["XGBoost", "Scikit-Learn"],
      testSuitesFound: ["pytest"],
      defenseQuestions: [],
      projectCategory: "MACHINE_LEARNING",
      mlEvidence: {
        models: ["XGBoost"],
        preprocessing: ["SMOTE"],
        metrics: ["PR-AUC"],
        datasets: [],
        imbalancedHandling: ["SMOTE"],
      },
    },
    ["Python", "XGBoost"],
    null,
    {
      name: "Credit Card Fraud Detection",
      description: "Trained XGBoost with SMOTE on imbalanced transaction logs.",
      technologies: ["Python", "XGBoost"],
      algorithms: ["XGBoost", "SMOTE"],
    }
  );

  assert.ok(plan.length >= 5);
  // Verify progressive levels exist
  assert.ok(plan.some((p) => p.level === 1));
  assert.ok(plan.some((p) => p.level === 2));
  assert.ok(plan.some((p) => p.level === 3));
  assert.ok(plan.some((p) => p.level === 4));
  assert.ok(plan.some((p) => p.level === 5));

  // Level 1: Understanding
  const lvl1 = plan.find((p) => p.level === 1);
  assert.equal(lvl1.topic, "project_understanding");

  // Level 4: Innovation
  const lvl4 = plan.find((p) => p.level === 4);
  assert.equal(lvl4.topic, "innovation_differentiation");

  // Level 5: Ownership & Debugging
  const lvl5 = plan.find((p) => p.level === 5);
  assert.ok(lvl5.question.includes("personally implement") || lvl5.question.includes("bug"));
});

test("ProjectDefenseService: When algorithms are unverified in resume, never assumes them", () => {
  const plan = ProjectDefenseService.generateDefensePlan(
    "Credit Card Fraud Detection",
    null, // No repo analysis
    ["Python"],
    null,
    {
      name: "Credit Card Fraud Detection",
      description: "Simple fraud prediction system.",
      technologies: ["Python"],
      algorithms: [], // NONE claimed
    }
  );

  const lvl2 = plan.find((p) => p.level === 2);
  assert.ok(lvl2);
  assert.equal(lvl2.topic, "missing_info_probe");
  // Invariant: Must ask which algorithms were evaluated, rather than claiming SMOTE or Random Forest
  assert.ok(lvl2.question.includes("which specific machine learning algorithms did you evaluate"));
});

test("InterviewBrain: Progressively selects defense questions without random lottery", () => {
  const plan = ProjectDefenseService.generateDefensePlan(
    "Enterprise Payment Router",
    null,
    ["Go", "PostgreSQL", "Kafka"]
  );

  const context = {
    interviewId: "iv_test_123",
    role: "Staff Backend Engineer",
    interviewType: "PROJECT_DEFENSE",
    durationMinutes: 30,
    elapsedSeconds: 60,
    currentStageIndex: 0,
    stages: [{ name: "Project Architecture Defense", targetMinutes: 15, objectives: ["Defend architecture"] }],
    candidateClaims: [],
    history: [
      { role: "interviewer", speaker: "Elena", text: "Welcome.", timestampSeconds: 0 },
      { role: "candidate", speaker: "Candidate", text: "I led the development of our Enterprise Payment Router.", timestampSeconds: 20 },
    ],
    style: "PROFESSIONAL",
    difficulty: "HARD",
    projectDefenseItems: plan,
  };

  const response = InterviewBrain.processCandidateTurn(
    "I was responsible for the core dispatch loop and Kafka consumer groups.",
    context
  );

  // Invariant: Should deterministically select the unasked Level 1 or 2 project defense question
  assert.ok(response.question.length > 20);
  assert.ok(response.followUpReason.includes("LEVEL"));
});
