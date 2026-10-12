import { z } from "zod";
import { getSessionFromRequest } from "../../../../lib/auth.ts";
import { db } from "../../../../lib/db.ts";
import { GoogleSheetsService, generateApplicationId } from "../../../../lib/services/googleSheetsService.ts";
import { CAREER_CONFIG } from "../../../../lib/config/careerConfig.ts";
import type { CareerApplicationSubmission } from "../../../../types/careers.ts";

export const runtime = "nodejs";

// Rate limiting & deduplication in memory
const submissionRateMap = new Map<string, { count: number; resetAt: number }>();
const submittedEmails = new Set<string>();

const applicationSchema = z.object({
  personalInfo: z.object({
    fullName: z.string().trim().min(2, "Full name must be at least 2 characters"),
    email: z.string().trim().email("Please provide a valid email address").toLowerCase(),
    phone: z.string().trim().min(7, "Please provide a valid phone number"),
    country: z.string().trim().min(2, "Country is required"),
    city: z.string().trim().min(2, "City is required"),
    linkedInUrl: z.string().trim().url().optional().or(z.literal("")),
    githubUrl: z.string().trim().url().optional().or(z.literal("")),
    portfolioUrl: z.string().trim().url().optional().or(z.literal("")),
    otherProfileUrl: z.string().trim().url().optional().or(z.literal("")),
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
    programmingLanguages: z.array(z.string()).default([]),
    aiMlConcepts: z.array(z.string()).default([]),
    aiTools: z.array(z.string()).default([]),
    familiarityLevel: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]).default("BEGINNER"),
  }),
  projects: z
    .array(
      z.object({
        name: z.string().min(1, "Project name is required"),
        description: z.string().min(1, "Project description is required"),
        problemSolved: z.string().min(1, "Problem solved is required"),
        techStack: z.string().min(1, "Technologies are required"),
        aiTechUsed: z.string().optional().or(z.literal("")),
        contribution: z.string().min(1, "Your contribution is required"),
        githubUrl: z.string().optional().or(z.literal("")),
        liveUrl: z.string().optional().or(z.literal("")),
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
    evidenceLink: z.string().trim().optional().or(z.literal("")),
    evidenceNotes: z.string().trim().optional().or(z.literal("")),
  }),
  thoughtQuestions: z.object({
    whyAgenticAi: z.string().trim().min(5, "Please explain why you want to work on Agentic AI"),
    admiredAiProduct: z.string().trim().min(5, "Please share an AI product you admire and why"),
    singleImmediateImprovement: z.string().trim().min(5, "Please share what you would immediately improve"),
    difficultProblemSolved: z.string().trim().min(5, "Please share a difficult problem you solved"),
    aiToolVerificationMethod: z.string().trim().min(5, "Please explain how you verify AI outputs"),
  }),
  resumeUrl: z.string().trim().optional().or(z.literal("")),
  resumeFileName: z.string().trim().optional().or(z.literal("")),
  resumeBase64: z.string().trim().optional().or(z.literal("")),
  consentAccurate: z.boolean().refine((val) => val === true, "You must confirm accuracy of information"),
  consentProcess: z.boolean().refine((val) => val === true, "You must confirm understanding of the selection process"),
  idempotencyKey: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const now = Date.now();

    // 1. IP Rate Limiting
    const rateData = submissionRateMap.get(ip) || { count: 0, resetAt: now + CAREER_CONFIG.rateLimitWindowMs };
    if (now > rateData.resetAt) {
      rateData.count = 0;
      rateData.resetAt = now + CAREER_CONFIG.rateLimitWindowMs;
    }
    if (rateData.count >= CAREER_CONFIG.rateLimitPerWindow) {
      return Response.json(
        {
          error: "Rate limit exceeded. Please wait before submitting another application.",
        },
        { status: 429 }
      );
    }

    // 2. Parse & Validate Payload
    const body = await req.json();
    const parseResult = applicationSchema.safeParse(body);

    if (!parseResult.success) {
      const firstError = parseResult.error.errors[0]?.message || "Invalid application payload";
      return Response.json({ error: firstError, details: parseResult.error.format() }, { status: 400 });
    }

    const submission: CareerApplicationSubmission = parseResult.data;
    const email = submission.personalInfo.email;

    // 3. Duplicate Application Protection
    if (submittedEmails.has(email)) {
      return Response.json(
        {
          error:
            "You already have an application associated with this email. If you need to update your application, please contact the Veyrai team at careers@veyrai.world.",
        },
        { status: 409 }
      );
    }

    // Update rate limit count
    rateData.count += 1;
    submissionRateMap.set(ip, rateData);

    // 4. Verify Completed Interviews in Database
    let interviewCount = 0;
    const session = await getSessionFromRequest(req);

    if (session?.userId) {
      interviewCount = await db.interview.count({
        where: {
          userId: session.userId,
          status: "COMPLETED",
        },
      });
    } else {
      // Check if user exists by email in database
      const existingCandidate = await db.user.findUnique({
        where: { email },
        select: { id: true },
      });

      if (existingCandidate) {
        interviewCount = await db.interview.count({
          where: {
            userId: existingCandidate.id,
            status: "COMPLETED",
          },
        });
      }
    }

    const interviewVerification =
      interviewCount >= CAREER_CONFIG.minimumRequiredInterviews ? "VERIFIED" : "PENDING_VERIFICATION";

    // 5. Generate Non-Sequential Application Reference ID
    const applicationId = generateApplicationId();

    // 6. Stream to Google Sheets (or fallback local queue)
    const appendResult = await GoogleSheetsService.appendApplication(applicationId, submission, {
      interviewCount,
      interviewVerification,
    });

    // Mark email as submitted to prevent duplicates
    submittedEmails.add(email);

    return Response.json({
      success: true,
      applicationId,
      sink: appendResult.sink,
      interviewCount,
      interviewVerification,
      message:
        interviewVerification === "VERIFIED"
          ? "Application received and interview requirement verified."
          : "Application received. Interview verification is pending completion of 2 Veyrai interviews.",
    });
  } catch (err: any) {
    console.error("[CareerApplicationAPI] Submission error:", err);
    return Response.json(
      {
        error: "We couldn't complete your submission right now. Your application has not been marked as submitted. Please try again.",
      },
      { status: 500 }
    );
  }
}
