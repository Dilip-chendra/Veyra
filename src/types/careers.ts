export interface PersonalInfo {
  fullName: string;
  email: string;
  phone: string;
  country: string;
  city: string;
  linkedInUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  otherProfileUrl?: string;
}

export interface EducationInfo {
  highestEducation: string;
  degree: string;
  branch: string;
  college: string;
  graduationYear: string;
  currentYear?: string;
  status: "CURRENT_STUDENT" | "GRADUATE";
  cgpa?: string;
}

export interface TechnicalSkills {
  programmingLanguages: string[];
  aiMlConcepts: string[];
  aiTools: string[];
  familiarityLevel: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
}

export interface ProjectEntry {
  id?: string;
  name: string;
  description: string;
  problemSolved: string;
  techStack: string;
  aiTechUsed?: string;
  contribution: string;
  githubUrl?: string;
  liveUrl?: string;
}

export interface ProductAnalysis {
  mostImportantProblems: string;
  bugsAndDefects: string;
  userExperience: string;
  aiBehavior: string;
  missingFeatures: string;
  agenticOpportunities: string;
  technicalImprovements: string;
  prioritizationTop3: string;
  evidenceLink?: string;
  evidenceNotes?: string;
}

export interface ThoughtQuestions {
  whyAgenticAi: string;
  admiredAiProduct: string;
  singleImmediateImprovement: string;
  difficultProblemSolved: string;
  aiToolVerificationMethod: string;
}

export interface SocialProofSubmission {
  platform?: string; // "LinkedIn" | "Twitter / X" | "Instagram" | "YouTube" | "Reddit" | "Other"
  postUrl?: string; // URL of public social media post
  proofPhotoUrl?: string; // Image link or host URL
  proofPhotoFileName?: string; // Uploaded screenshot file name
  proofPhotoBase64?: string; // Base64 data URI of the proof screenshot
}

export interface CareerApplicationSubmission {
  personalInfo: PersonalInfo;
  education: EducationInfo;
  skills: TechnicalSkills;
  projects: ProjectEntry[];
  productAnalysis: ProductAnalysis;
  thoughtQuestions: ThoughtQuestions;
  socialProof?: SocialProofSubmission;
  resumeUrl?: string;
  resumeFileName?: string;
  resumeBase64?: string;
  consentAccurate: boolean;
  consentProcess: boolean;
  idempotencyKey?: string;
}

export interface CareerEligibilityResult {
  isAuthenticated: boolean;
  hasProfile: boolean;
  user: {
    name?: string;
    email?: string;
  } | null;
  interviewCount: number;
  completedInterviews: Array<{
    id: string;
    title: string;
    role: string;
    interviewType: string;
    completedAt: string | null;
    createdAt: string;
  }>;
  isEligible: boolean;
  requiredCount: number;
}
