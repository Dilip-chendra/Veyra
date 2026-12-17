import { z } from "zod";
import fs from "fs";
import path from "path";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { db } from "../../../../lib/db.ts";
import { GoogleSheetsService, generateApplicationId } from "../../../../lib/services/googleSheetsService.ts";
import { CAREER_CONFIG } from "../../../../lib/config/careerConfig.ts";
import { CONTACT_CONFIG } from "../../../../lib/config/contactConfig.ts";
import type { CareerApplicationSubmission } from "../../../../types/careers.ts";

export const runtime = "nodejs";

// Rate limiting & deduplication in memory
const submissionRateMap = new Map<string, { count: number; resetAt: number }>();

interface StoredApplicationMeta {
  applicationId: string;
  submittedAt: number;
  idempotencyKey?: string;
}

const submittedApplications = new Map<string, StoredApplicationMeta>();
const idempotencyKeyMap = new Map<string, StoredApplicationMeta>();

function normalizeAnyLink(raw?: unknown): string {
  if (raw === null || raw === undefined) return "";
  let val = String(raw).trim();
  if (!val) return "";

  // If user pasted @handle
  if (val.startsWith("@")) {
    val = val.replace(/^@+/, "");
  }

  // If starts with in/handle
  if (val.startsWith("in/")) {
    return `https://www.linkedin.com/${val}`;
  }

  // Prepend https:// if it looks like a domain without scheme (e.g. lnkd.in/..., x.com/..., linkedin.com/...)
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(val) && !/^https?:\/\//i.test(val)) {
    return `https://${val}`;
  }

  return val;
}

// Completely unconstrained: accepts ANY link, shortened link, handle, or text without throwing validation errors
const flexibleUrlSchema = (_fieldName?: string) =>
  z.preprocess((val) => normalizeAnyLink(val), z.string().optional().default(""));

const applicationSchema = z.object({
  personalInfo: z.object({
    fullName: z.string().trim().min(2, "Full name must be at least 2 characters"),
    email: z.string().trim().email("Please provide a valid email address").toLowerCase(),
    phone: z.string().trim().min(7, "Please provide a valid phone number"),
    country: z.string().trim().min(2, "Country is required"),
    city: z.string().trim().min(2, "City is required"),
    linkedInUrl: flexibleUrlSchema("LinkedIn"),
    githubUrl: flexibleUrlSchema("GitHub"),
    portfolioUrl: flexibleUrlSchema("Portfolio"),
    otherProfileUrl: flexibleUrlSchema("Profile"),
  }),
  education: z.object({
    highestEducation: z.string().min(1, "Education level is required"),
    degree: z.string().min(1, "Degree is required"),
    branch: z.string().min(1, "Branch / Specialization is required"),
    college: z.string().min(1, "College or University name is required"),
    graduationYear: z.string().min(2, "Graduation year is required"),
    currentYear: z.string().optional().or(z.literal("")),
    status: z.enum(["CURRENT_STUDENT", "GRADUATE"]),
    cgpa: z.string().optional().or(z.literal("")),
  }),
  skills: z.object({
    programmingLanguages: z.array(z.string().max(60)).max(30).default([]),
    aiMlConcepts: z.array(z.string().max(60)).max(30).default([]),
    aiTools: z.array(z.string().max(60)).max(30).default([]),
    familiarityLevel: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).default("BEGINNER"),
  }),
  projects: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Project name is required"),
        description: z.string().trim().min(1, "Project description is required"),
        problemSolved: z.string().trim().min(1, "Problem solved is required"),
        techStack: z.string().trim().min(1, "Technologies are required"),
        aiTechUsed: z.string().trim().optional().or(z.literal("")),
        contribution: z.string().trim().min(1, "Your contribution is required"),
        githubUrl: flexibleUrlSchema("Project GitHub"),
        liveUrl: flexibleUrlSchema("Project Live Demo"),
      })
    )
    .max(CAREER_CONFIG.maxProjects)
    .default([]),
  productAnalysis: z.object({
    mostImportantProblems: z.string().trim().min(10, "Please describe the most important problems in detail"),
    bugsAndDefects: z.string().trim().min(5, "Please list defects or unexpected behavior encountered"),
    userExperience: z.string().trim().min(5, "Please describe UX observations and suggestions"),
    aiBehavior: z.string().trim().min(5, "Please describe observations regarding the AI interviewer"),
    missingFeatures: z.string().trim().min(5, "Please specify missing features or capabilities"),
    agenticOpportunities: z.string().trim().min(5, "Please describe agentic AI opportunities"),
    technicalImprovements: z.string().trim().min(5, "Please specify technical/architectural improvements"),
    prioritizationTop3: z.string().trim().min(5, "Please explain your top 3 prioritized changes"),
    evidenceLink: flexibleUrlSchema("Evidence Link"),
    evidenceNotes: z.string().trim().optional().or(z.literal("")),
  }),
  thoughtQuestions: z.object({
    whyAgenticAi: z.string().trim().min(5, "Please explain why you want to work on Agentic AI"),
    admiredAiProduct: z.string().trim().min(5, "Please share an AI product you admire and why"),
    singleImmediateImprovement: z.string().trim().min(5, "Please share what you would immediately improve"),
    difficultProblemSolved: z.string().trim().min(5, "Please share a difficult problem you solved"),
    aiToolVerificationMethod: z.string().trim().min(5, "Please explain how you verify AI outputs"),
  }),
  socialProof: z
    .object({
      platform: z.preprocess((val) => {
        if (!val || typeof val !== "string") return "LinkedIn";
        return val.trim() || "LinkedIn";
      }, z.string().default("LinkedIn")),
      postUrl: z.preprocess((val) => normalizeAnyLink(val), z.string().optional().default("")),
      proofPhotoUrl: z.string().trim().optional().or(z.literal("")),
      proofPhotoFileName: z.string().trim().optional().or(z.literal("")),
      proofPhotoBase64: z.string().trim().optional().or(z.literal("")),
    })
    .optional(),
  resumeUrl: flexibleUrlSchema("Resume URL"),
  resumeFileName: z.string().trim().optional().or(z.literal("")),
  resumeBase64: z.string().trim().optional().or(z.literal("")),
  consentAccurate: z.boolean().refine((val) => val === true, "You must confirm accuracy of information"),
  consentProcess: z.boolean().refine((val) => val === true, "You must confirm understanding of the selection process"),
  idempotencyKey: z.string().optional(),
});

export async function POST(_req: Request) {
  // Applications for the Agentic AI Engineer Intern role are permanently closed.
  // Immediately return HTTP 410 Gone to block all submissions, prevent emails, and prevent database writes.
  return Response.json(
    {
      success: false,
      closed: true,
      error: "Applications for the Agentic AI Engineer Intern role have permanently closed. No further submissions are being accepted.",
    },
    { status: 410 }
  );
}

export async function GET(req: Request) {
  try {
    const session = await getSessionFromRequest(req).catch(() => null);

    if (!session) {
      return Response.json({ isAuthenticated: false, applications: [] }, { status: 401 });
    }

    // If recruiter/admin, return recent applications from local storage queue
    if (session.role === "ADMIN" || session.role === "EMPLOYER") {
      try {
        const dataDir = path.join(process.cwd(), ".data");
        const filePath = path.join(dataDir, "career-applications.json");
        if (fs.existsSync(filePath)) {
          const raw = fs.readFileSync(filePath, "utf-8");
          const apps = JSON.parse(raw);
          return Response.json({
            isAuthenticated: true,
            role: session.role,
            totalApplications: apps.length,
            applications: apps.slice(-50).reverse(),
          });
        }
      } catch {}

      return Response.json({
        isAuthenticated: true,
        role: session.role,
        totalApplications: 0,
        applications: [],
      });
    }

    // Candidate view: check if this candidate has an application on record
    const userEmail = session.email.toLowerCase();
    const existing = submittedApplications.get(userEmail);

    return Response.json({
      isAuthenticated: true,
      hasApplied: Boolean(existing),
      applicationId: existing?.applicationId || null,
      submittedAt: existing ? new Date(existing.submittedAt).toISOString() : null,
    });
  } catch (err: any) {
    return Response.json({ error: "Failed to retrieve application status" }, { status: 500 });
  }
}
