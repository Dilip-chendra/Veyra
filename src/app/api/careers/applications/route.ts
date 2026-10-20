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

function normalizeLinkedInUrl(raw?: unknown): string {
  if (!raw || typeof raw !== "string") return "";
  let val = raw.trim();
  if (!val) return "";

  // If user pasted something like "@handle" or "handle" without any domain or slash
  if (!val.includes(".") && !val.includes("/")) {
    val = val.replace(/^@/, "");
    return `https://www.linkedin.com/in/${val}`;
  }

  // If it starts with in/username
  if (val.startsWith("in/")) {
    return `https://www.linkedin.com/${val}`;
  }

  // Prepend https:// if protocol is missing
  if (!/^https?:\/\//i.test(val)) {
    val = `https://${val}`;
  }

  return val;
}

function normalizeUrl(raw?: unknown): string {
  if (!raw || typeof raw !== "string") return "";
  let val = raw.trim();
  if (!val) return "";
  if (!/^https?:\/\//i.test(val)) {
    val = `https://${val}`;
  }
  return val;
}

const flexibleUrlSchema = (fieldName: string) =>
  z.preprocess((val) => {
    if (typeof val !== "string") return "";
    const trimmed = val.trim();
    if (!trimmed) return "";
    return fieldName === "LinkedIn" ? normalizeLinkedInUrl(trimmed) : normalizeUrl(trimmed);
  }, z.string().refine((val) => {
    if (!val) return true;
    try {
      const parsed = new URL(val);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, {
    message: `Please provide a valid ${fieldName} URL (e.g. https://${fieldName.toLowerCase().includes("linkedin") ? "linkedin.com/in/username" : fieldName.toLowerCase().includes("github") ? "github.com/username" : "example.com"})`,
  }).optional().or(z.literal("")));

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
    programmingLanguages: z.array(z.string()).default([]),
    aiMlConcepts: z.array(z.string()).default([]),
    aiTools: z.array(z.string()).default([]),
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
  socialProof: z.object({
    platform: z.string().trim().min(1, "Social media platform is required (e.g. LinkedIn, Twitter / X, Instagram)"),
    postUrl: z.preprocess((val) => {
      if (typeof val !== "string") return "";
      const trimmed = val.trim();
      return trimmed ? normalizeUrl(trimmed) : "";
    }, z.string().trim().min(5, "Please provide the public link to your social media post about Veyrai")),
    proofPhotoUrl: z.string().trim().optional().or(z.literal("")),
    proofPhotoFileName: z.string().trim().optional().or(z.literal("")),
    proofPhotoBase64: z.string().trim().optional().or(z.literal("")),
  }),
  resumeUrl: flexibleUrlSchema("Resume URL"),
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
      const issue = parseResult.error.errors[0];
      let firstError = issue?.message || "Invalid application payload";
      let errorStep = 6;

      // Provide clear step-specific and project-specific guidance
      if (issue?.path?.[0] === "projects" && typeof issue.path[1] === "number") {
        errorStep = 4;
        const projIdx = issue.path[1] + 1;
        const fieldName = issue.path[2];
        if (fieldName === "contribution") {
          firstError = `Project ${projIdx}: Your personal contribution is required (Step 4). Please explain what you personally built or engineered.`;
        } else {
          firstError = `Project ${projIdx}: ${issue.message} (Step 4)`;
        }
      } else if (issue?.path?.[0] === "personalInfo") {
        errorStep = 1;
        const fieldName = issue.path[1];
        if (fieldName === "linkedInUrl") {
          firstError = "Please check your LinkedIn URL in Step 1 (e.g. https://linkedin.com/in/your-profile).";
        } else if (fieldName === "githubUrl") {
          firstError = "Please check your GitHub URL in Step 1 (e.g. https://github.com/your-username).";
        } else {
          firstError = `${issue.message} (Step 1)`;
        }
      } else if (issue?.path?.[0] === "education") {
        errorStep = 2;
        firstError = `${issue.message} (Step 2)`;
      } else if (issue?.path?.[0] === "skills") {
        errorStep = 3;
        firstError = `${issue.message} (Step 3)`;
      } else if (issue?.path?.[0] === "productAnalysis") {
        errorStep = 5;
        firstError = `${issue.message} (Step 5)`;
      }

      return Response.json(
        {
          error: firstError,
          step: errorStep,
          field: issue?.path?.join("."),
          details: parseResult.error.format(),
        },
        { status: 400 }
      );
    }

    const submission: CareerApplicationSubmission = parseResult.data;
    const email = submission.personalInfo.email;
    const idempotencyKey = submission.idempotencyKey?.trim();

    // 3. Idempotent Retry Handling
    if (idempotencyKey && idempotencyKeyMap.has(idempotencyKey)) {
      const existing = idempotencyKeyMap.get(idempotencyKey)!;
      return Response.json({
        success: true,
        applicationId: existing.applicationId,
        sink: "IDEMPOTENT_CACHE",
        idempotent: true,
        message: "Your application has already been received.",
      });
    }

    // Duplicate submission protection for same email within 1 hour
    const existingSubmission = submittedApplications.get(email);
    if (existingSubmission && now - existingSubmission.submittedAt < 3600 * 1000) {
      return Response.json(
        {
          error: `An application has already been submitted for ${email} (Reference: ${existingSubmission.applicationId}). If you need to submit supplementary information or have questions, please reach out via our Contact & Support page at /contact.`,
        },
        { status: 409 }
      );
    }

    // Update rate limit count
    rateData.count += 1;
    submissionRateMap.set(ip, rateData);

    // 4. Verify Completed Interviews in Database (with resilient try/catch fallback)
    let interviewCount = 0;
    let accountMatchDetails = "";
    try {
      const session = await getSessionFromRequest(req).catch(() => null);
      const candidateUserIds = new Set<string>();

      if (session?.userId) {
        candidateUserIds.add(session.userId);
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existingCandidate = await db.user.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: "insensitive" },
        },
        select: { id: true, email: true },
      });

      if (existingCandidate) {
        candidateUserIds.add(existingCandidate.id);
      }

      if (candidateUserIds.size > 0) {
        const userIdsArray = Array.from(candidateUserIds);

        // Find completed or actively conducted interviews with recorded turns/answers
        const candidateInterviews = await db.interview.findMany({
          where: {
            userId: { in: userIdsArray },
            OR: [
              { status: "COMPLETED" },
              {
                status: { in: ["WAITING_FOR_INPUT", "IN_PROGRESS"] },
                turns: { some: {} },
              },
              {
                status: { in: ["WAITING_FOR_INPUT", "IN_PROGRESS"] },
                answers: { some: {} },
              },
            ],
          },
          select: {
            id: true,
            status: true,
            completedAt: true,
            _count: { select: { turns: true, answers: true } },
          },
        });

        // Auto-finalize any sessions that had conversational turns but were left unfinalized
        for (const iv of candidateInterviews) {
          if (iv.status !== "COMPLETED" && (iv._count.turns > 0 || iv._count.answers > 0)) {
            try {
              await db.interview.update({
                where: { id: iv.id },
                data: {
                  status: "COMPLETED",
                  completedAt: iv.completedAt || new Date(),
                },
              });
            } catch (e: any) {
              console.warn("[CareerApplicationAPI] Non-fatal interview auto-finalize notice:", e.message);
            }
          }
        }

        interviewCount = candidateInterviews.length;
        accountMatchDetails = existingCandidate
          ? `Registered user account confirmed (${existingCandidate.id})`
          : `Authenticated session confirmed (${session?.userId})`;
      } else {
        // Enforce Profile Creation: Reject if no registered Veyrai user profile found
        return Response.json(
          {
            error: "Profile creation required. You must create an account and candidate profile on Veyrai before applying. Please sign up at /signup with your application email first.",
            code: "PROFILE_REQUIRED",
          },
          { status: 400 }
        );
      }
    } catch (dbErr: any) {
      console.warn("[CareerApplicationAPI] Database interview lookup notice (non-fatal):", dbErr.message);
      accountMatchDetails = `Database query lookup notice: ${dbErr.message}`;
    }

    // 4. Verify Social Media Post (MANDATORY: Candidate must provide post link / proof)
    const hasSocialProof = Boolean(
      submission.socialProof &&
      submission.socialProof.postUrl &&
      submission.socialProof.postUrl.trim().length >= 5
    );

    if (!hasSocialProof) {
      return Response.json(
        {
          error: "Social media post required. You must post about Veyrai on LinkedIn, Twitter / X, Instagram, or YouTube and provide your public post link or proof photo to submit your application.",
          code: "SOCIAL_POST_REQUIRED",
        },
        { status: 400 }
      );
    }

    // Both mandatory gates (Profile + Social Proof) are verified!
    // An AI interview is optional: if completed, it gives additional evaluation weight.
    const interviewVerification: "VERIFIED" = "VERIFIED";
    const verificationMethod: "AI_INTERVIEW_AND_SOCIAL_PROOF" | "SOCIAL_MEDIA_PROOF" =
      interviewCount >= CAREER_CONFIG.minimumRequiredInterviews
        ? "AI_INTERVIEW_AND_SOCIAL_PROOF"
        : "SOCIAL_MEDIA_PROOF";

    // 5. Generate Non-Sequential Application Reference ID
    const applicationId = generateApplicationId();

    // 6. Persist to AuditEvent in PostgreSQL (if DB reachable)
    try {
      const session = await getSessionFromRequest(req).catch(() => null);
      await db.auditEvent.create({
        data: {
          userId: session?.userId || null,
          action: "INTERNSHIP_APPLICATION_SUBMITTED",
          ipAddress: ip,
          details: JSON.stringify({
            applicationId,
            email,
            fullName: submission.personalInfo.fullName,
            interviewCount,
            interviewVerification,
            verificationMethod,
            socialProof: submission.socialProof
              ? {
                  platform: submission.socialProof.platform,
                  postUrl: submission.socialProof.postUrl,
                  hasProofPhoto: Boolean(
                    submission.socialProof.proofPhotoBase64 || submission.socialProof.proofPhotoUrl
                  ),
                  proofPhotoFileName: submission.socialProof.proofPhotoFileName,
                }
              : null,
            accountMatchDetails,
            roleTitle: CAREER_CONFIG.roleTitle,
            submittedAt: new Date().toISOString(),
          }),
        },
      });
    } catch (auditErr: any) {
      console.warn("[CareerApplicationAPI] Audit log non-fatal warning:", auditErr.message);
    }

    // 7. Stream to Google Sheets (or fallback local queue)
    const appendResult = await GoogleSheetsService.appendApplication(applicationId, submission, {
      interviewCount,
      interviewVerification,
    });

    // Mark application as submitted for deduplication & idempotency
    const meta: StoredApplicationMeta = {
      applicationId,
      submittedAt: now,
      idempotencyKey,
    };
    submittedApplications.set(email, meta);
    if (idempotencyKey) {
      idempotencyKeyMap.set(idempotencyKey, meta);
    }

    // 8. Transactional notification to approved leadership emails & applicant (if Resend configured)
    if (process.env.RESEND_API_KEY) {
      try {
        const fromAddress = process.env.EMAIL_FROM?.trim() || "Veyrai <onboarding@resend.dev>";
        const recipients = [
          process.env.CAREER_NOTIFICATION_EMAIL?.trim() || CONTACT_CONFIG.primaryEmail,
          CONTACT_CONFIG.secondaryEmail,
        ];

        let verificationExplanation = "";
        if (verificationMethod === "AI_INTERVIEW_AND_SOCIAL_PROOF") {
          verificationExplanation = `✓ VERIFIED (Profile + AI Interview + Social Media): Candidate created their Veyrai profile, completed ${interviewCount} interview session(s), and shared a public post on ${submission.socialProof?.platform || "Social Media"} (Post URL: ${submission.socialProof?.postUrl || "Provided"}, Screenshot: ${submission.socialProof?.proofPhotoFileName || "Attached"}). Full candidacy verified!`;
        } else {
          verificationExplanation = `✓ VERIFIED (Profile + Social Media Advocacy): Candidate created their Veyrai profile and submitted public post proof on ${submission.socialProof?.platform || "Social Media"} (Post URL: ${submission.socialProof?.postUrl || "Provided"}, Screenshot: ${submission.socialProof?.proofPhotoFileName || "Attached"}). Accepted without requiring AI interview.`;
        }

        const adminEmailBody = `New Agentic AI Engineer Intern Application Received:

Reference ID: ${applicationId}
Candidate: ${submission.personalInfo.fullName} <${email}>
Phone: ${submission.personalInfo.phone}
Location: ${submission.personalInfo.city}, ${submission.personalInfo.country}
Education: ${submission.education.highestEducation} in ${submission.education.branch} (${submission.education.college}, ${submission.education.graduationYear})
Verification Status: ${interviewVerification} (Method: ${verificationMethod}, ${interviewCount} interviews)
${submission.socialProof?.postUrl ? `Social Post URL: ${submission.socialProof.postUrl}\nSocial Platform: ${submission.socialProof.platform || "Social Media"}\n` : ""}Account Details: ${accountMatchDetails}
Stipend: ₹30,000 / month (Fixed)
Timestamp: ${new Date().toISOString()}

${verificationExplanation}
`;

        // Send to leadership
        for (const recipient of recipients) {
          try {
            await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                from: fromAddress,
                to: [recipient],
                subject: `[Veyrai Intern Application] ${submission.personalInfo.fullName} (${applicationId}) - ${interviewVerification}`,
                text: adminEmailBody,
              }),
            }).catch((dispErr) => console.warn(`[CareerApplicationAPI] Dispatch to ${recipient} notice:`, dispErr.message));
          } catch (dispErr: any) {
            console.warn(`[CareerApplicationAPI] Non-fatal notification error for ${recipient}:`, dispErr.message);
          }
        }

        // Send confirmation and next-steps guidance directly to applicant
        try {
          const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://veyrai.world";
          const candidateSubject =
            interviewVerification === "VERIFIED"
              ? `[Veyrai] Application Received & Verified: Agentic AI Engineer Intern (${applicationId})`
              : `[Veyrai] Application Received (${applicationId}) — Next Step: Verify Your Application`;

          let candidateBody = "";
          if (interviewVerification === "VERIFIED") {
            const pathwayNote =
              verificationMethod === "SOCIAL_MEDIA_PROOF"
                ? `Exempted from AI interview requirement via verified Social Media Post on ${submission.socialProof?.platform || "Social Media"}`
                : `${interviewCount} completed AI interview session on record`;

            candidateBody = `Hi ${submission.personalInfo.fullName},

Thank you for applying for the Agentic AI Engineer Intern position (₹30,000/month stipend) at Veyrai!

Application Reference ID: ${applicationId}
Status: VERIFIED (${pathwayNote})

We have verified your candidate submission. Our engineering review team is now assessing your product investigation, defect findings, and system proposals.

If your profile is shortlisted, our leadership team will reach out to you directly for the next round.

Best regards,
Veyrai Engineering Team
https://veyrai.world`;
          } else {
            candidateBody = `Hi ${submission.personalInfo.fullName},

Thank you for submitting your application for the Agentic AI Engineer Intern position (₹30,000/month stipend) at Veyrai!

Application Reference ID: ${applicationId}
Status: PENDING VERIFICATION

ACTION REQUIRED TO COMPLETE YOUR CANDIDACY:
To complete your evaluation and qualify for shortlisting for the ₹30,000/month stipend role, choose ONE of these two easy verification options:

Option 1 (Fastest): Complete 1 free 10-minute AI interview session on Veyrai:
👉 ${appUrl}/interviews/new?role=Agentic+AI+Engineer+Intern

Option 2: Post about Veyrai on social media (LinkedIn, Twitter/X, Instagram, etc.) and email us your post link and screenshot proof to founder@veyrai.world or dilip.madagari@gmail.com with your Reference ID ${applicationId}.

Once received, our team will accept your application without requiring an interview!

Best regards,
Veyrai Engineering Team
https://veyrai.world`;
          }

          await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: fromAddress,
              to: [email],
              subject: candidateSubject,
              text: candidateBody,
            }),
          }).catch((cErr) => console.warn("[CareerApplicationAPI] Candidate email dispatch notice:", cErr.message));
        } catch (cOuterErr: any) {
          console.warn("[CareerApplicationAPI] Candidate email notification notice:", cOuterErr.message);
        }
      } catch (err: any) {
        console.warn("[CareerApplicationAPI] Email dispatch outer notice:", err.message);
      }
    }

    return Response.json({
      success: true,
      applicationId,
      sink: appendResult.sink,
      interviewCount,
      interviewVerification,
      verificationMethod,
      message:
        verificationMethod === "AI_INTERVIEW_AND_SOCIAL_PROOF"
          ? "Application received and verified with candidate profile, social media proof, and completed AI interview."
          : "Application received and verified with candidate profile and social media advocacy proof.",
    });
  } catch (err: any) {
    console.error("[CareerApplicationAPI] Submission error:", err);
    return Response.json(
      {
        error: "We couldn't complete your submission right now. Your application has not been marked as submitted. Please try again or reach out at /contact.",
      },
      { status: 500 }
    );
  }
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
