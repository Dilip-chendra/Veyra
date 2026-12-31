export type UserRole = "CANDIDATE" | "EMPLOYER" | "ADMIN";

export interface UserSession {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  orgId?: string | null;
}

export type InterviewType =
  | "TECHNICAL"
  | "CODING"
  | "BEHAVIORAL"
  | "HR"
  | "HIRING_MANAGER"
  | "PROJECT_DEFENSE"
  | "SYSTEM_DESIGN"
  | "PANEL"
  | "STRESS"
  | "CASE"
  | "EXECUTIVE";

export type InterviewerStyle =
  | "FRIENDLY"
  | "PROFESSIONAL"
  | "SKEPTICAL"
  | "DIRECT"
  | "EXECUTIVE"
  | "PANEL";

export type InterviewDifficulty = "EASY" | "MEDIUM" | "HARD" | "ADAPTIVE";

export type AuthoritativeInterviewState =
  | "INITIALIZING"
  | "READY"
  | "INTERVIEWER_SPEAKING"
  | "WAITING_FOR_CANDIDATE"
  | "CANDIDATE_SPEAKING"
  | "TRANSCRIBING"
  | "FINALIZING"
  | "PROCESSING_RESPONSE"
  | "GENERATING_RESPONSE"
  | "GENERATING_AUDIO"
  | "PLAYING_AUDIO"
  | "PAUSED"
  | "RECOVERING"
  | "ERROR"
  | "COMPLETED";

export type MicrophoneRecordingState =
  | "IDLE"
  | "LISTENING"
  | "SPEECH_DETECTED"
  | "RECORDING"
  | "TRANSCRIBING"
  | "SPEECH_END_DETECTED"
  | "FINALIZING_TRANSCRIPT"
  | "TRANSCRIPT_READY"
  | "SUBMITTING_RESPONSE"
  | "PROCESSING_RESPONSE"
  | "AI_RESPONDING"
  | "RECOVERING"
  | "ERROR";

export type AssessmentLifecycleState =
  | "PREPARING"
  | "POLICY_REVIEW"
  | "CONSENT_PENDING"
  | "READY_TO_START"
  | "STARTING_ASSESSMENT"
  | "INITIALIZING_MONITORING"
  | "INITIALIZING_INTERVIEW"
  | "ACTIVE_INTERVIEW"
  | "PAUSED"
  | "COMPLETED"
  | "ABORTED"
  | "ERROR";

export type InterviewStatus =
  | "SCHEDULED"
  | "PREPARING"
  | "POLICY_REVIEW"
  | "CONSENT_PENDING"
  | "READY_TO_START"
  | "STARTING_ASSESSMENT"
  | "INITIALIZING_MONITORING"
  | "INITIALIZING_INTERVIEW"
  | "ACTIVE_INTERVIEW"
  | "IN_PROGRESS"
  | "PAUSED"
  | "COMPLETED"
  | "CANCELLED"
  | "ABORTED"
  | "ERROR";

export type BehaviorState =
  | "INTRODUCING"
  | "LISTENING"
  | "THINKING"
  | "QUESTIONING"
  | "CLARIFYING"
  | "CHALLENGING"
  | "ENCOURAGING"
  | "INTERRUPTING"
  | "WAITING"
  | "TRANSITIONING"
  | "CODING"
  | "REVIEWING"
  | "CLOSING";

export type GazeTarget = "CANDIDATE" | "SCREEN" | "UP_THINKING" | "DOWN_REFLECTING";

export type Emotion =
  | "neutral"
  | "curious"
  | "attentive"
  | "skeptical"
  | "warm"
  | "thoughtful"
  | "encouraging";

export type GestureType =
  | "none"
  | "small_nod"
  | "deep_nod"
  | "head_tilt"
  | "open_hand"
  | "emphasis"
  | "questioning"
  | "pointing"
  | "posture_forward"
  | "posture_back";

export interface BehaviorMetadata {
  state: BehaviorState;
  emotion: Emotion;
  gaze: GazeTarget;
  gesture: GestureType;
  pace: "slow" | "medium" | "fast";
  pauseBeforeSpeechMs: number;
}

export interface CandidateClaimData {
  id?: string;
  claimText: string;
  domain: string;
  source: "RESUME" | "GITHUB" | "INTERVIEW_ANSWER";
  status:
    | "UNTESTED"
    | "VERIFIED"
    | "CHALLENGED"
    | "UNSUPPORTED"
    | "PROBED"
    | "SUPPORTED_BY_ANSWER"
    | "UNRESOLVED"
    | "CONTRADICTORY";
  evidenceNotes?: string;
}

export interface CandidateProfileData {
  targetRole: string;
  experienceLevel: string;
  preferredLanguage: string;
  technicalDomains: string[];
  interviewerStyle: InterviewerStyle;
  targetCompanies: string;
  interviewGoals: string;
  confidenceLevel: string;
  githubHandle?: string;
  linkedinUrl?: string;
}

export interface ExtractedProject {
  id?: string;
  name: string;
  description: string;
  problem?: string;
  problemStatement?: string;
  solution?: string;
  solutionApproach?: string;
  technologies: string[];
  frameworks?: string[];
  algorithms?: string[];
  datasets?: string[];
  architecture?: string;
  database?: string;
  databaseInfrastructure?: string[];
  candidateContribution?: string | string[];
  outcomes?: string | string[];
  metrics?: string | string[];
  deployment?: string;
  deploymentInfo?: string;
  githubUrl?: string;
  liveUrl?: string;
  paperUrl?: string;
  confidence?: "high" | "medium";
  evidenceSnippet?: string;
  missingInformation?: string[];
  rawSnippet?: string;
}

export interface ParsedResume {
  experience: {
    title: string;
    company: string;
    duration: string;
    responsibilities: string[];
    achievements: string[];
  }[];
  education: {
    institution: string;
    degree: string;
    field: string;
    year: string;
  }[];
  projects: ExtractedProject[];
  technologies: string[];
  skills: string[];
  claims: string[];
  metrics: string[];
  rawText?: string;
  extractionVersion?: number;
  extractionPipeline?: string;
  legacyProjectsClearedAt?: string;
}

export interface ProjectIntelligence {
  projectTitle: string;
  problemStatement: string;
  solutionApproach: string;
  technicalArchitecture: string;
  technologies: string[];
  algorithms: string[];
  implementationDetails: string[];
  innovation: {
    isInnovative: boolean;
    evidence: string[];
    summary: string;
    noveltyLevel: "INCREMENTAL" | "PRACTICAL_IMPROVEMENT" | "HIGH_INNOVATION" | "STANDARD_CRUD";
  };
  candidateContribution: {
    claimed: string[];
    verifiedFromRepo: string[];
    unverified: string[];
    teamVsIndividual: "INDIVIDUAL" | "LEAD" | "COLLABORATOR" | "UNCLEAR";
  };
  technicalChallenges: string[];
  engineeringTradeoffs: string[];
  performanceEvidence: string[];
  deploymentDetails: string[];
  limitations: string[];
  missingInformation: string[];
  evidenceReferences: {
    source: "RESUME" | "GITHUB" | "INFERRED" | "CANDIDATE_ANSWER";
    claim: string;
    verificationStatus: "VERIFIED" | "PLAUSIBLE" | "UNVERIFIED" | "CONTRADICTED";
    notes: string;
  }[];
  analysisConfidence: "HIGH" | "MEDIUM" | "LOW";
}

export type IntegrityEventSeverity =
  | "INFORMATIONAL"
  | "INFO"
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "ELEVATED"
  | "CRITICAL";

export type AssessmentAssistancePolicy =
  | "OPEN_RESOURCE"
  | "RESTRICTED_ASSISTANCE"
  | "CONTROLLED_EXAMINATION";

export type PastePolicyMode = "STRICT" | "SUPERVISED" | "STANDARD";

export interface CodeEvolutionSnapshot {
  id: string;
  timestamp: number;
  codeLength: number;
  lineCount: number;
  deltaCharacters: number;
  source: "typing" | "paste_logged" | "run" | "init" | "symbol_bar";
  timeSinceStartSeconds: number;
  testPassRate?: number;
}

export interface StandardIntegrityEvent {
  eventId: string;
  assessmentId: string;
  candidateId: string;
  eventType: string;
  timestamp: string;
  source: "webcam" | "monaco" | "chat_input" | "browser" | "audio" | "code_engine" | "system";
  severity: IntegrityEventSeverity;
  confidence: number;
  duration: number | null;
  evidenceReference: string;
  reviewStatus: "pending" | "reviewed" | "dismissed_false_positive" | "confirmed_violation";
}

export interface IntegrityAuditEvent {
  id: string;
  eventId?: string;
  assessmentId?: string;
  candidateId?: string;
  source?: string;
  eventType:
    | "FULLSCREEN_ENTER"
    | "FULLSCREEN_EXIT"
    | "TAB_HIDDEN"
    | "TAB_VISIBLE"
    | "WINDOW_BLUR"
    | "WINDOW_FOCUS"
    | "PASTE_DETECTED"
    | "MONACO_PASTE_BLOCKED"
    | "MONACO_PASTE_LOGGED"
    | "CHAT_PASTE_BLOCKED"
    | "CHAT_PASTE_LOGGED"
    | "LARGE_CODE_INSERTION"
    | "RAPID_TEXT"
    | "CONTEXT_MENU"
    | "CAMERA_ANOMALY"
    | "FACE_ABSENT"
    | "MULTI_FACE_DETECTED"
    | "PHONE_DETECTED"
    | "SUSPICIOUS_OBJECT_DETECTED"
    | "DOWNWARD_READING_DETECTED"
    | "GAZE_DEVIATION_SUSTAINED"
    | "AUDIO_ANOMALY"
    | "CONCURRENT_SESSION_DETECTED"
    | "CODE_SIMILARITY_FLAG"
    | "DEVTOOLS_DETECTED"
    | "RELOAD_DETECTED"
    | "WATERMARK_TAMPER_ATTEMPT"
    | "PROCTORING_BASELINE_SET"
    | "PROCTORING_PERMISSION_DENIED"
    | "ADAPTIVE_VERIFICATION_TRIGGERED";
  timestamp: number;
  durationMs?: number;
  duration?: number | null;
  context?: string;
  severity: IntegrityEventSeverity;
  confidence?: number;
  evidenceReference?: string;
  reviewStatus?: "pending" | "reviewed" | "dismissed_false_positive" | "confirmed_violation";
  details?: Record<string, any>;
}

export type AssessmentPolicyTier = "STANDARD" | "CONTROLLED" | "PROCTORED" | "HIGH_ASSURANCE";
export type AssessmentIntegrityMode = "PRACTICE" | "VERIFIED_ASSESSMENT" | "HUMAN_AI_COLLABORATION";
export type IntegrityRiskTier = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type IntegrityClassification =
  | "NO_MATERIAL_ANOMALIES"
  | "LIMITED_VERIFICATION"
  | "REVIEW_REQUIRED"
  | "ASSESSMENT_INTERRUPTED"
  | "INSUFFICIENT_EVIDENCE"
  | "CONFIRMED_POLICY_VIOLATION";

export interface ReviewerAuditAction {
  reviewerId: string;
  reviewerEmail: string;
  action: "MARK_REVIEWED" | "DISMISS_FALSE_POSITIVE" | "REQUEST_FOLLOW_UP" | "CONFIRM_BREACH";
  notes: string;
  timestamp: number;
}

export interface IntegritySummary {
  fullscreenExits: number;
  tabSwitches: number;
  blurEvents: number;
  pastesRecorded: number;
  cameraAnomalies: number;
  phoneDetections?: number;
  blockedPastesCount?: number;
  suspiciousInsertionsCount?: number;
  readingGlancesCount?: number;
  multiFaceEvents?: number;
  audioAnomalies?: number;
  concurrentSessions?: number;
  codeSimilarityScore?: number;
  bulkInsertions?: number;
  rapidTurnFlags?: number;
  replayAttempts?: number;
  automationPatternFlags?: number;
  integrityMode?: AssessmentIntegrityMode;
  integrityClassification?: IntegrityClassification;
  integrityClassificationLabel?: string;
  screenShareState?: "ACTIVE" | "INTERRUPTED" | "UNSUPPORTED" | "NOT_REQUIRED" | "DECLINED";
  accessibilityAccommodations?: string[];
  adherenceScore: number;
  visionProctoringState?: "ACTIVE" | "NOT_COLLECTED" | "DISABLED" | "UNSUPPORTED";
  events: IntegrityAuditEvent[];
  overallFlag: "NORMAL" | "NOTED_ANOMALIES" | "MANUAL_REVIEW_RECOMMENDED";
  riskTier?: IntegrityRiskTier;
  policyTier?: AssessmentPolicyTier;
  assistancePolicy?: AssessmentAssistancePolicy;
  pastePolicy?: PastePolicyMode;
  independentVerificationOutcome?: "STRONG" | "PARTIAL" | "INSUFFICIENT" | "NOT_ASSESSED";
  reviewerActions?: ReviewerAuditAction[];
  codeEvolutionTimeline?: CodeEvolutionSnapshot[];
}

export interface ParsedJobDescription {
  title: string;
  company: string;
  role: string;
  seniority: string;
  requiredSkills: string[];
  preferredSkills: string[];
  responsibilities: string[];
  technicalCompetencies: string[];
  behavioralCompetencies: string[];
}

export interface GitHubAnalysis {
  owner: string;
  repoName: string;
  description: string;
  stars: number;
  languages: Record<string, number>;
  primaryLanguage: string;
  tree: { path: string; type: string; size?: number }[];
  readme: string;
  architectureSummary: string;
  dependencySummary: Record<string, string[]>;
  detectedFrameworks: string[];
  testSuitesFound: string[];
  defenseQuestions: string[];
  keyFilesExamined?: { path: string; category: string; summary: string }[];
  projectCategory?: "MACHINE_LEARNING" | "WEB_FULLSTACK" | "AI_AGENTS_RAG" | "SYSTEMS_DEVOPS" | "MOBILE" | "GENERAL_SOFTWARE";
  mlEvidence?: {
    models: string[];
    preprocessing: string[];
    metrics: string[];
    datasets: string[];
    imbalancedHandling: string[];
  };
  webEvidence?: {
    frontend: string[];
    backend: string[];
    databases: string[];
    auth: string[];
    apiDesign: string[];
  };
  aiEvidence?: {
    embeddings: string[];
    promptEngineering: string[];
    vectorStores: string[];
    retrievalStrategy: string[];
  };
  isUnavailableOrPrivate?: boolean;
  statusMessage?: string;
  databaseConfigs?: string[];
  documentedFeatures?: string[];
  recentCommits?: { sha: string; message: string; author?: string; date?: string }[];
  structuredProfile?: {
    summary: string;
    layers: string[];
    externalIntegrations: string[];
    persistenceSummary: string;
    testingStatus: string;
    authorshipCaveat: string;
  };
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  fromCache?: boolean;
}

export interface InterviewBlueprintStage {
  name: string;
  targetMinutes: number;
  objectives: string[];
  focusAreas: string[];
}

export interface InterviewBlueprint {
  title: string;
  role: string;
  durationMinutes: number;
  difficulty: InterviewDifficulty;
  style: InterviewerStyle;
  stages: InterviewBlueprintStage[];
  initialQuestion: string;
  expectedCompetencies: string[];
}

export interface TurnEvaluation {
  correctness: "clearly_correct" | "mostly_correct" | "incomplete" | "technically_arguable" | "incorrect";
  depth: "shallow" | "adequate" | "deep" | "exceptional";
  clarificationDetected: boolean;
  alternativeDesignArgued: boolean;
  claimsDetected: string[];
  evidenceExtracted: string[];
  unresolvedGaps: string[];
}

export interface InterviewTurnResponse {
  speaker: string; // Interviewer persona name (e.g. "Sarah (AI Interviewer)" or "Marcus (Staff ML Lead)")
  question: string;
  activeQuestionId?: string | null;
  integrityMode?: AssessmentIntegrityMode;
  serverElapsedSeconds?: number;
  objective: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  followUpReason: string;
  expectedEvidence: string[];
  behavior: BehaviorMetadata;
  turnEvaluation?: TurnEvaluation;
  isStageTransition?: boolean;
  isComplete?: boolean;
  timeRemainingSeconds?: number;
}

export interface CodeRunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTimeMs: number;
  testResults?: {
    testName: string;
    passed: boolean;
    input: string;
    expected: string;
    actual: string;
    isHidden?: boolean;
  }[];
  hiddenTestsSummary?: {
    total: number;
    passed: number;
    failed: number;
    allPassed: boolean;
  };
}

export interface WhiteboardNode {
  id: string;
  type:
    | "client"
    | "gateway"
    | "service"
    | "database"
    | "cache"
    | "queue"
    | "load_balancer"
    | "storage"
    | "cdn"
    | "dns"
    | "security"
    | "worker"
    | "serverless"
    | "search"
    | "custom";
  label: string;
  x: number;
  y: number;
  config?: Record<string, any>;
}

export interface WhiteboardEdge {
  id: string;
  source: string;
  target: string;
  protocol: "https" | "grpc" | "sql" | "pubsub" | "tcp";
  label?: string;
}

export interface WhiteboardGraph {
  nodes: WhiteboardNode[];
  edges: WhiteboardEdge[];
  lastSimulation?: "baseline" | "10x_load" | "outage_failover";
}

export interface QuestionBreakdownItem {
  stage: string;
  question: string;
  answerSummary: string;
  verbatimQuote: string;
  demonstratedCompetency: string;
  gapsIdentified: string;
  recommendedPractice: string;
  turnPacingSeconds: number;
}

export type CompetencyEvidenceStatus =
  | "DEMONSTRATED"
  | "PARTIALLY_DEMONSTRATED"
  | "NOT_DEMONSTRATED"
  | "NOT_ASSESSED"
  | "SKIPPED"
  | "CAPTURE_FAILED"
  | "UNVERIFIABLE"
  | "ASSESSED"
  | "INSUFFICIENT_EVIDENCE"
  | "ASSESSMENT_PENDING_REVIEW";

export interface RubricDimensionResult {
  dimension: string;
  score: number | null; // 0-100, or null if INSUFFICIENT_EVIDENCE or unassessed
  status: CompetencyEvidenceStatus;
  evidenceQuotes: { quote: string; timestampSeconds: number }[];
  rationale: string;
}

export interface RubricScoresV2 {
  technicalCorrectness: RubricDimensionResult;
  problemDecomposition: RubricDimensionResult;
  edgeCaseHandling: RubricDimensionResult;
  algorithmicEfficiency: RubricDimensionResult;
  architecturalTradeoffs: RubricDimensionResult;
  reliabilityAndSecurity: RubricDimensionResult;
  communicationClarity: RubricDimensionResult;
  overallScore: number | null;
}

export interface InterviewReportData {
  overallScore?: number | null;
  overallSummary: string;
  confidenceScore: number;
  scoreConfidence?: "HIGH" | "MEDIUM" | "LOW";
  assessmentStatus?:
    | "COMPLETED_SUFFICIENT_EVIDENCE"
    | "PARTIALLY_COMPLETED_LIMITED_EVIDENCE"
    | "INCOMPLETE_INSUFFICIENT_EVIDENCE"
    | "ASSESSMENT_PENDING_REVIEW"
    | "EVALUATION_FAILED";
  evidenceSufficiency?: any;
  rubricVersion?: string;
  evaluationVersion?: string;
  evaluationSource?:
    | "AI_PRIMARY"
    | "AI_SECOND_PASS_VERIFIED"
    | "RULE_BASED_FALLBACK"
    | "DETERMINISTIC_RUBRIC"
    | "CARTESIA_MANAGED_AGENT";
  fallbackActivated?: boolean;
  fallbackLabel?: string;
  evaluationProvider?: string;
  evaluationModel?: string;
  evaluationTimestamp?: string;
  assessmentCoverage?: number;
  integrityAudit?: IntegritySummary & {
    integrityMode?: AssessmentIntegrityMode;
    integrityClassification?: IntegrityClassification;
    integrityClassificationLabel?: string;
  };
  rubricCategory?: string;
  questionsAskedCount?: number;
  questionsAnsweredCount?: number;
  technicalTasksCompleted?: number;
  competenciesDetailed?: Array<{
    id: string;
    name: string;
    status: string;
    rating: number | null;
    scoreOutOf100: number | null;
    weight: number;
    confidence: "HIGH" | "MEDIUM" | "LOW";
    supportingQuestions: string[];
    evidence: Array<{ questionId: string; responseId: string; quote: string }>;
    reasoning: string;
    knowledgeGaps: string[];
    recommendations: string[];
  }>;
  strengths?: string[];
  validationIssues?: string[];
  technicalEvidence: {
    competency: string;
    evidenceQuote: string;
    context: string;
  }[];
  gaps: {
    area: string;
    reason: string;
    impact: string;
  }[];
  communication: {
    clarity: string;
    structure: string; // e.g. STAR, top-down
    pacingNotes: string;
  };
  problemSolving: {
    tradeoffReasoning: string;
    edgeCaseHandling: string;
    algorithmicApproach: string;
  };
  projectDepth: {
    architecturalGrasp: string;
    implementationVerification: string;
  };
  behavioral: {
    ownership: string;
    conflictOrChallenge: string;
  };
  questionBreakdown: QuestionBreakdownItem[];
  recommendations: string[];
  methodology: string;
  limitations: string;
  rubricScores?: RubricScoresV2;
  projectEvaluation?: {
    projectName: string;
    projectCategory?: string;
    levelDemonstrated: number; // 1-5
    understanding: {
      score: number;
      summary: string;
      quotes: string[];
    };
    implementation: {
      score: number;
      summary: string;
      verifiedStack: string[];
      unverifiedClaims: string[];
    };
    engineeringDepth: {
      score: number;
      summary: string;
      bottlenecksIdentified: string[];
    };
    innovation: {
      noveltyLevel: string;
      differentiation: string;
      tutorialRisk: string;
    };
    ownershipAndDefense: {
      score: number;
      candidateContribution: string;
      nastiestBugRecounted: string;
    };
  };
}

export interface TrainingExerciseData {
  title: string;
  exerciseType: "CONCEPT_LESSON" | "TARGETED_DRILL" | "CODING_CHALLENGE" | "SYSTEM_DESIGN_CHALLENGE" | "RE_INTERVIEW";
  content: string;
}

export interface TrainingPlanData {
  title: string;
  summary: string;
  targetGaps: string[];
  exercises: TrainingExerciseData[];
}
