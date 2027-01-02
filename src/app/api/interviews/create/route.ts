import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService } from "@/lib/auth/authorization";
import { JobDescriptionService } from "@/lib/services/jobDescriptionService";
import {
  checkOrgQuotaAndRecordInterview,
  enforceOrganizationExecutionAllowance,
  isSchemaNotMigratedError,
} from "@/lib/services/organizationProvisioningService";
import { ResumeService } from "@/lib/services/resumeService";
import { generateAdaptiveOpeningQuestion } from "@/lib/services/adaptiveQuestionOrchestrator";
import {
  extractRecentUserInterviewHistory,
  generatePersonalizedGreeting,
} from "@/lib/services/questionDistributionService";
import {
  EntitlementService,
  PaymentRequiredError,
  DeviceTrialLimitError,
  PRICE_PER_INTERVIEW_PAISE,
  PRICE_PER_INTERVIEW_INR,
  PAYMENT_CURRENCY,
} from "@/lib/services/entitlementService";
import { TrialEligibilityService } from "@/lib/services/trialEligibilityService";
import { recordLiveAnalyticsEventPrisma } from "@/lib/analytics/liveAnalyticsLedger";
import { resolveIntegrityModeConfig } from "@/lib/integrity/assessmentIntegrityModes";
import { resolveVeyraiModuleFlags } from "@/lib/config/moduleFlags";

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { RateLimitService } = await import("@/lib/services/rateLimitService");
  const { DeviceService } = await import("@/lib/services/deviceService");
  const deviceContext = DeviceService.extractDeviceContext(req);

  try {
    await RateLimitService.assertRateLimit(
      `iv_create:${session.userId}`,
      8,
      300,
      "Too many interview sessions created in a short period. Please wait a few minutes."
    );
  } catch (rateErr: any) {
    return NextResponse.json({ error: rateErr.message }, { status: 429 });
  }

  let reservedCredit: any = null;

  try {
    const {
      role = "Senior Full Stack Engineer",
      interviewType = "TECHNICAL",
      durationMinutes = 30,
      difficulty = "ADAPTIVE",
      interviewerStyle = "PROFESSIONAL",
      interviewerName,
      interviewerTitle,
      gender,
      jobDescriptionId,
      resumeId,
      projectId,
      selectedProjectId,
      secureAssessmentMode,
      proctoringConsent,
      pastedResumeText,
      manualProjectDescription,
      manualProjectName,
      githubUsername,
      integrityMode,
      mode,
      policyTier,
      enableWorkforceStudioRound,
    } = await req.json();

    // 0. Auto-resolve candidate resources
    let resolvedResumeId = resumeId || null;
    let resolvedProjectId = selectedProjectId || projectId || null;
    let resolvedJobDescriptionId = jobDescriptionId || null;

    // Auto-ingest pasted resume text if provided and no resumeId attached
    if (!resolvedResumeId && pastedResumeText && typeof pastedResumeText === "string" && pastedResumeText.trim()) {
      try {
        const { ResumeService } = await import("@/lib/services/resumeService");
        const cleanResumeText = ResumeService.sanitizeResumeText(pastedResumeText.trim());
        if (cleanResumeText.length >= 15) {
          const parsed = ResumeService.parseResumeText(cleanResumeText);
          const createdResume = await db.resume.create({
            data: {
              userId: session.userId,
              filename: "Pasted_Resume.txt",
              fileUrl: "",
              rawText: cleanResumeText,
              parsedData: JSON.stringify(parsed),
            },
          });
          resolvedResumeId = createdResume.id;
          for (const claim of parsed.claims.slice(0, 5)) {
            try {
              await db.candidateClaim.create({
                data: {
                  userId: session.userId,
                  claimText: ResumeService.sanitizeResumeText(claim).slice(0, 500),
                  domain: "RESUME_EXPERIENCE",
                  source: "RESUME",
                  status: "UNTESTED",
                },
              });
            } catch {}
          }
        }
      } catch (e: any) {
        console.warn("[Interview Create] Auto-ingestion of pasted resume text failed:", e?.message);
      }
    }

    // Auto-ingest manual project description if provided and no projectId attached
    if (!resolvedProjectId && manualProjectDescription && typeof manualProjectDescription === "string" && manualProjectDescription.trim()) {
      try {
        const { ResumeService } = await import("@/lib/services/resumeService");
        const cleanProjectName = ResumeService.sanitizeResumeText(manualProjectName || "Primary System Architecture").slice(0, 150);
        const cleanProjectDesc = ResumeService.sanitizeResumeText(manualProjectDescription.trim());
        const createdProject = await db.project.create({
          data: {
            userId: session.userId,
            name: cleanProjectName,
            description: cleanProjectDesc.slice(0, 500),
            architectureSummary: cleanProjectDesc.slice(0, 1000),
            techStack: JSON.stringify(["Full Stack", "Distributed Systems"]),
          },
        });
        resolvedProjectId = createdProject.id;
        try {
          await db.candidateClaim.create({
            data: {
              userId: session.userId,
              claimText: ResumeService.sanitizeResumeText(`Architect of: ${cleanProjectDesc.slice(0, 200)}`),
              domain: "PROJECT_ARCHITECTURE",
              source: "MANUAL",
              status: "UNTESTED",
            },
          });
        } catch {}
      } catch (e: any) {
        console.warn("[Interview Create] Auto-creation of manual project failed:", e?.message);
      }
    }

    // Persist GitHub username handle to candidate profile if provided
    if (githubUsername && typeof githubUsername === "string" && githubUsername.trim()) {
      try {
        await db.candidateProfile.upsert({
          where: { userId: session.userId },
          update: { githubHandle: githubUsername.trim() },
          create: { userId: session.userId, githubHandle: githubUsername.trim() },
        });
      } catch {}
    }

    if (!resolvedResumeId) {
      const latestResume = await db.resume.findFirst({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (latestResume) resolvedResumeId = latestResume.id;
    }

    if (!resolvedProjectId) {
      const latestProject = await db.project.findFirst({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (latestProject) resolvedProjectId = latestProject.id;
    }

    if (!resolvedJobDescriptionId) {
      const latestJd = await db.jobDescription.findFirst({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      if (latestJd) resolvedJobDescriptionId = latestJd.id;
    }

    // Verify server-side ownership of all attached resources
    await AuthorizationService.validateResourceOwnership(session, {
      resumeId: resolvedResumeId || undefined,
      projectId: resolvedProjectId || undefined,
      jobDescriptionId: resolvedJobDescriptionId || undefined,
    });

    // Query candidate profile & recent interview history for anti-repetition across 20+ runs
    const [candidateProfile, recentInterviews] = await Promise.all([
      db.candidateProfile.findUnique({ where: { userId: session.userId } }),
      db.interview.findMany({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { blueprint: true },
      }),
    ]);
    const recentHistory = extractRecentUserInterviewHistory(
      recentInterviews.map((iv) => iv.blueprint)
    );

    const effectiveRole = role || candidateProfile?.targetRole || "Senior Full Stack Engineer";
    const effectiveStyle = interviewerStyle || candidateProfile?.interviewerStyle || "PROFESSIONAL";
    const effectiveDifficulty = difficulty || candidateProfile?.defaultDifficulty || "ADAPTIVE";

    // Strictly honor chosen persona
    const resolvedGender: "female" | "male" =
      gender === "male" || (interviewerName && interviewerName.toLowerCase().includes("marcus"))
        ? "male"
        : "female";
    const resolvedName = resolvedGender === "male" ? "Marcus Vance" : "Elena Rostova";
    const resolvedTitle =
      resolvedGender === "male"
        ? "Senior Engineering Director"
        : "VP of Engineering & Principal Technical Architect";

    // 1. Fetch real Job Description if provided
    let jdText = `Role: ${effectiveRole}\nTarget seniority: ${candidateProfile?.experienceLevel || "Senior"}\nFocus: Architecture, System Design, Scalability, and Code Execution`;
    if (resolvedJobDescriptionId) {
      const realJd = await db.jobDescription.findUnique({ where: { id: resolvedJobDescriptionId } });
      if (realJd?.rawText) {
        jdText = realJd.rawText;
      }
    }

    // 2. Candidate Intelligence Memory & Gap Analysis Integration
    let candidateMemory = null;
    let gapAnalysis = null;
    try {
      const { CandidateIntelligenceService } = await import("@/lib/services/candidateIntelligenceService");
      candidateMemory = await CandidateIntelligenceService.getInterviewPrepMemory(session.userId);
    } catch (e: any) {
      console.warn("[Interview Create] Failed to load candidate memory:", e.message);
    }

    if (resolvedJobDescriptionId) {
      try {
        const { GapAnalysisService } = await import("@/lib/services/gapAnalysisService");
        gapAnalysis = await GapAnalysisService.analyzeCandidateForJob(session.userId, resolvedJobDescriptionId);
      } catch (e: any) {
        console.warn("[Interview Create] Failed to load gap analysis:", e.message);
      }
    }

    // Generate dynamic blueprint informed by JD, gaps, and past memory
    const parsedJD = JobDescriptionService.parseJobDescription(jdText, effectiveRole);
    const blueprint = JobDescriptionService.generateBlueprint(
      parsedJD,
      durationMinutes,
      effectiveStyle,
      effectiveDifficulty
    );

    if (gapAnalysis && gapAnalysis.probeObjectives.length > 0) {
      const { GapAnalysisService } = await import("@/lib/services/gapAnalysisService");
      blueprint.stages = GapAnalysisService.generateGapInformedStages(effectiveRole, gapAnalysis, durationMinutes);
    }

    let tailoredInitialQuestion = blueprint.initialQuestion;
    let topTechs: string[] = [];
    let topProjectName = "";
    let resumeRawText = "";
    let projectArch = "";

    if (resolvedResumeId) {
      const resumeDoc = await db.resume.findUnique({ where: { id: resolvedResumeId } });
      if (resumeDoc?.rawText) resumeRawText = String(resumeDoc.rawText).slice(0, 700);
      if (resumeDoc?.parsedData) {
        try {
          const { sanitizeResumeParsedDataForVersion } = await import("@/lib/services/resumeProjectCleanupService");
          const { parsed } = sanitizeResumeParsedDataForVersion(resumeDoc.parsedData);
          if (Array.isArray(parsed.technologies)) topTechs = parsed.technologies.slice(0, 4);
          if (Array.isArray(parsed.projects) && parsed.projects[0]?.name) {
            topProjectName = parsed.projects[0].name;
          }
        } catch {}
      }
    }

    if (resolvedProjectId) {
      const proj = await db.project.findUnique({ where: { id: resolvedProjectId } });
      if (proj?.name && !topProjectName) topProjectName = proj.name;
      if (proj?.architectureSummary) projectArch = proj.architectureSummary;
    }

    const resolvedModeCfg = resolveIntegrityModeConfig({
      integrityMode: integrityMode || mode,
      policyTier,
      interviewType,
    });
    const studioFlags = resolveVeyraiModuleFlags(process.env as Record<string, string | undefined>);
    (blueprint as any).interviewerGender = resolvedGender;
    (blueprint as any).interviewerName = resolvedName;
    (blueprint as any).interviewerTitle = resolvedTitle;
    (blueprint as any).integrityMode = resolvedModeCfg.mode;
    (blueprint as any).policyTier = resolvedModeCfg.mappedPolicyTier;
    (blueprint as any).assistancePolicy = resolvedModeCfg.assistancePolicy;
    (blueprint as any).pastePolicy = resolvedModeCfg.pastePolicy;
    (blueprint as any).allowTextMode = resolvedModeCfg.allowTextMode;
    (blueprint as any).requireCamera = resolvedModeCfg.requireCamera;
    (blueprint as any).requireScreenShare = resolvedModeCfg.requireScreenShare;
    (blueprint as any).requireVoice = resolvedModeCfg.requireVoice;
    (blueprint as any).autoConnectVoice = resolvedModeCfg.autoConnectVoice;
    (blueprint as any).enableWorkforceStudioRound =
      studioFlags.aiWorkforceStudio &&
      (resolvedModeCfg.mode === "HUMAN_AI_COLLABORATION" || Boolean(enableWorkforceStudioRound));
    (blueprint as any).secureAssessmentMode = resolvedModeCfg.mode === "VERIFIED_ASSESSMENT";
    (blueprint as any).proctoringConsent = resolvedModeCfg.supportCameraControl;
    (blueprint as any).candidateMemory = candidateMemory;
    (blueprint as any).gapAnalysis = gapAnalysis;
    (blueprint as any).candidateContext = {
      targetRole: effectiveRole,
      experienceLevel: (candidateMemory as any)?.experienceLevel || "Senior",
      technicalDomains: topTechs,
      projectName: topProjectName,
      projectArchitecture: projectArch,
      resumeExcerpt: resumeRawText,
    };

    const openingAi = await generateAdaptiveOpeningQuestion(
      {
        interviewId: `pending_${Date.now()}`,
        userId: session.userId,
        orgId: session.orgId || null,
        role: effectiveRole,
        experienceLevel: (candidateMemory as any)?.experienceLevel || candidateProfile?.experienceLevel || "Senior",
        interviewType,
        difficulty: effectiveDifficulty,
        interviewerName: resolvedName,
        candidateName: session.name || undefined,
        resumeExcerpt: resumeRawText || undefined,
        technicalDomains: topTechs,
        projectName: topProjectName || undefined,
        githubOrProjectSummary: [topProjectName, projectArch].filter(Boolean).join(" — ") || undefined,
        recentGreetings: recentHistory.recentGreetings,
        recentQuestionIds: recentHistory.recentQuestionIds,
        exposureCounts: recentHistory.exposureCounts,
        currentRound: "avatar",
      },
      { env: process.env as Record<string, string | undefined> }
    );
    if (openingAi.ok && openingAi.questionText) {
      tailoredInitialQuestion = openingAi.questionText;
      (blueprint as any).initialQuestionSource =
        openingAi.provider === "veyrai_greeting_engine" ? "DYNAMIC_GREETING_ENGINE" : "AI_GENERATED";
      (blueprint as any).initialQuestionMeta = {
        provider: openingAi.provider,
        model: openingAi.model,
        traceId: openingAi.traceId,
      };
    } else {
      tailoredInitialQuestion = generatePersonalizedGreeting({
        candidateName: session.name || undefined,
        role: effectiveRole,
        interviewType,
        experienceLevel: (candidateMemory as any)?.experienceLevel || candidateProfile?.experienceLevel,
        interviewerName: resolvedName,
        skills: topTechs,
        projectName: topProjectName || undefined,
        recentGreetings: recentHistory.recentGreetings,
      }).greeting;
      (blueprint as any).initialQuestionSource = "DYNAMIC_GREETING_ENGINE";
    }

    blueprint.initialQuestion = tailoredInitialQuestion;
    // Universal Mandatory Examination Security Protocol: Enforced globally for all interviews
    (blueprint as any).secureAssessmentMode = true;
    (blueprint as any).policyTier = "PROCTORED";
    (blueprint as any).proctoringConsent = true;

    const requiredOrgFeature =
      interviewType === "CODING"
        ? "LIVE_CODING"
        : interviewType === "SYSTEM_DESIGN"
          ? "SYSTEM_DESIGN"
          : "VOICE_INTERVIEWS";

    if (session.orgId) {
      try {
        const policyCheck = await enforceOrganizationExecutionAllowance({
          actor: session,
          orgId: session.orgId,
          requiredFeature: requiredOrgFeature,
          consumeSlot: false,
        });
        if (!policyCheck.allowed) {
          return NextResponse.json(
            {
              error: policyCheck.reason || "Monthly organisation interview quota has been reached.",
              code: "ORG_QUOTA_EXCEEDED",
            },
            { status: 403 }
          );
        }
      } catch (orgPolicyErr: any) {
        if (orgPolicyErr?.name === "AuthorizationError" || orgPolicyErr?.statusCode === 403) {
          return NextResponse.json(
            { error: orgPolicyErr.message || "Forbidden: Organisation policy restriction." },
            { status: 403 }
          );
        }
        if (!isSchemaNotMigratedError(orgPolicyErr)) {
          throw orgPolicyErr;
        }
      }
    }

    // Re-use existing unstarted scheduled session if user created one within the last 24 hours
    // (Prevents burning free trials or locking users out when backing out at the camera/preflight check)
    const existingScheduled = await db.interview.findFirst({
      where: {
        userId: session.userId,
        status: "SCHEDULED",
        turns: { none: {} },
        createdAt: {
          gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
        },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    if (existingScheduled) {
      console.log(`[Interview Create] Reusing unstarted scheduled session ${existingScheduled.id}`);
      await db.interview.update({
        where: { id: existingScheduled.id },
        data: {
          title: `${effectiveRole} Interview with ${resolvedName}`,
          role: effectiveRole,
          durationMinutes,
          difficulty: effectiveDifficulty,
          interviewerStyle: effectiveStyle,
          blueprint: JSON.stringify(blueprint),
          jobDescriptionId: resolvedJobDescriptionId || null,
          resumeId: resolvedResumeId || null,
          projectId: resolvedProjectId || null,
        },
      }).catch(() => {});

      return NextResponse.json({
        interviewId: existingScheduled.id,
        blueprint,
      });
    }

    // Check trial access status across active subscriptions, purchased credits, account status, and device history
    const accessStatus = await EntitlementService.getInterviewAccessStatus(session.userId, deviceContext.installationId);

    if (!accessStatus.canStartInterview) {
      if (accessStatus.statusCode === "DEVICE_TRIAL_ALREADY_USED") {
        const errorResponse = NextResponse.json(
          {
            error:
              accessStatus.supportingText ||
              accessStatus.subtext ||
              "You've reached the free-trial limit on this device. A free trial has already been used on this device. Creating another account or signing in with a different email, Google account, Microsoft account, or phone number will not provide another free trial. Choose a plan to continue using Veyrai.",
            code: "DEVICE_TRIAL_ALREADY_USED",
            statusCode: "DEVICE_TRIAL_ALREADY_USED",
            deviceTrialAlreadyUsed: true,
            requiresPayment: true,
            accessStatus,
          },
          { status: 403 }
        );
        DeviceService.setDeviceCookies(errorResponse, deviceContext.signedToken, deviceContext.installationId);
        return errorResponse;
      }

      if (accessStatus.statusCode === "FREE_TRIAL_EXHAUSTED") {
        const errorResponse = NextResponse.json(
          {
            error:
              accessStatus.subtext ||
              "You've already used your free interview. You can purchase additional interview credits or choose a subscription to continue.",
            code: "FREE_TRIAL_EXHAUSTED",
            statusCode: "FREE_TRIAL_EXHAUSTED",
            requiresPayment: true,
            pricePaise: PRICE_PER_INTERVIEW_PAISE,
            priceInr: PRICE_PER_INTERVIEW_INR,
            currency: PAYMENT_CURRENCY,
            accessStatus,
          },
          { status: 402 }
        );
        DeviceService.setDeviceCookies(errorResponse, deviceContext.signedToken, deviceContext.installationId);
        return errorResponse;
      }

      const errorResponse = NextResponse.json(
        {
          error:
            accessStatus.subtext ||
            "Your free interview is complete. Please choose a subscription plan to continue practicing.",
          code: accessStatus.statusCode || "PAYMENT_REQUIRED",
          statusCode: accessStatus.statusCode || "PAYMENT_REQUIRED",
          requiresPayment: true,
          pricePaise: PRICE_PER_INTERVIEW_PAISE,
          priceInr: PRICE_PER_INTERVIEW_INR,
          currency: PAYMENT_CURRENCY,
          accessStatus,
        },
        { status: accessStatus.statusCode === "ACCESS_DENIED" ? 403 : 402 }
      );
      DeviceService.setDeviceCookies(errorResponse, deviceContext.signedToken, deviceContext.installationId);
      return errorResponse;
    }

    // Check and atomically reserve interview credit (Subscription first, then PURCHASE, then FREE)
    try {
      reservedCredit = await EntitlementService.reserveCredit(session.userId, deviceContext.installationId);
    } catch (entitlementErr: any) {
      if (
        entitlementErr instanceof DeviceTrialLimitError ||
        entitlementErr?.code === "DEVICE_TRIAL_ALREADY_USED" ||
        entitlementErr?.name === "DeviceTrialLimitError"
      ) {
        const errRes = NextResponse.json(
          {
            error: entitlementErr.message,
            code: "DEVICE_TRIAL_ALREADY_USED",
            statusCode: "DEVICE_TRIAL_ALREADY_USED",
            deviceTrialAlreadyUsed: true,
            requiresPayment: true,
          },
          { status: 403 }
        );
        DeviceService.setDeviceCookies(errRes, deviceContext.signedToken, deviceContext.installationId);
        return errRes;
      }
      if (
        entitlementErr instanceof PaymentRequiredError ||
        entitlementErr?.code === "PAYMENT_REQUIRED" ||
        entitlementErr?.name === "PaymentRequiredError"
      ) {
        const errRes = NextResponse.json(
          {
            error:
              entitlementErr.message ||
              "You've already used your free interview. You can purchase additional interview credits or choose a subscription to continue.",
            code: "FREE_TRIAL_EXHAUSTED",
            statusCode: "FREE_TRIAL_EXHAUSTED",
            requiresPayment: true,
            pricePaise: PRICE_PER_INTERVIEW_PAISE,
            priceInr: PRICE_PER_INTERVIEW_INR,
            currency: PAYMENT_CURRENCY,
          },
          { status: 402 }
        );
        DeviceService.setDeviceCookies(errRes, deviceContext.signedToken, deviceContext.installationId);
        return errRes;
      }
      throw entitlementErr;
    }

    // 3. Create Interview record with dual-serialization resilience
    if (session.orgId) {
      try {
        const orgAllowance = await enforceOrganizationExecutionAllowance({
          actor: session,
          orgId: session.orgId,
          requiredFeature: requiredOrgFeature,
          consumeSlot: true,
        });
        if (!orgAllowance.allowed) {
          if (reservedCredit?.id && !reservedCredit.id.startsWith("founder_")) {
            await EntitlementService.releaseCredit(reservedCredit.id).catch(() => {});
          }
          return NextResponse.json(
            {
              error: orgAllowance.reason || "Monthly organisation interview quota has been reached.",
              code: "ORG_QUOTA_EXCEEDED",
            },
            { status: 403 }
          );
        }
      } catch (orgPolicyErr: any) {
        if (orgPolicyErr?.name === "AuthorizationError" || orgPolicyErr?.statusCode === 403) {
          if (reservedCredit?.id && !reservedCredit.id.startsWith("founder_")) {
            await EntitlementService.releaseCredit(reservedCredit.id).catch(() => {});
          }
          return NextResponse.json(
            { error: orgPolicyErr.message || "Forbidden: Organisation policy restriction." },
            { status: 403 }
          );
        }
        if (!isSchemaNotMigratedError(orgPolicyErr)) {
          throw orgPolicyErr;
        }
      }
    }

    const baseInterviewData: any = {
      userId: session.userId,
      orgId: session.orgId || null,
      title: `${effectiveRole} Interview with ${resolvedName}`,
      role: effectiveRole,
      interviewType,
      durationMinutes,
      difficulty: effectiveDifficulty,
      interviewerStyle: effectiveStyle,
      status: "SCHEDULED",
      blueprint: JSON.stringify(blueprint),
      jobDescriptionId: resolvedJobDescriptionId || null,
      resumeId: resolvedResumeId || null,
      projectId: resolvedProjectId || null,
    };

    const interview = await db.interview.create({
      data: baseInterviewData,
    });

    // Attach reserved credit to interview (credit is finalized on turn 1 to protect users from losing trial at camera check)
    if (reservedCredit?.id && !reservedCredit.id.startsWith("founder_")) {
      await db.interviewEntitlement.update({
        where: { id: reservedCredit.id },
        data: { interviewSessionId: interview.id },
      }).catch(() => {});
    }

    // 4. Create Interview Stages
    let firstStageId: string | null = null;
    for (let i = 0; i < blueprint.stages.length; i++) {
      const stage = blueprint.stages[i];
      const createdStage = await db.interviewStage.create({
        data: {
          interviewId: interview.id,
          name: stage.name,
          order: i + 1,
          targetMinutes: stage.targetMinutes,
          status: i === 0 ? "ACTIVE" : "PENDING",
        },
      });
      if (i === 0) firstStageId = createdStage.id;
    }

    // 5. Seed initial question in database
    // Fetch attached project and resume for personalized opener
    const project = resolvedProjectId
      ? await db.project.findUnique({ where: { id: resolvedProjectId }, include: { repositories: true } })
      : null;
    const resume = resolvedResumeId
      ? await db.resume.findUnique({ where: { id: resolvedResumeId } })
      : null;

    let topSkills: string[] = [];
    if (resume) {
      try {
        const parsed = JSON.parse(resume.parsedData || "{}");
        if (Array.isArray(parsed.skills)) topSkills = parsed.skills;
      } catch {}
    }
    if (topSkills.length === 0 && candidateProfile?.technicalDomains) {
      try {
        topSkills = JSON.parse(candidateProfile.technicalDomains);
      } catch {}
    }

    const initialQuestionText = tailoredInitialQuestion;

    await db.interviewQuestion.create({
      data: {
        interviewId: interview.id,
        stageId: firstStageId,
        objective: "initial_introduction_and_background",
        questionText: initialQuestionText,
        difficulty: "EASY",
        followUpReason: "Personalized dynamic opening question anchored in candidate profile and target role",
        expectedEvidence: JSON.stringify(["Technical introduction", "Background overview", "Project context"]),
        order: 1,
      },
    });

    // Store personalized initial question and stratified preloaded Knowledge Bank candidates in blueprint
    const { preloadCandidateIdsForRole } = await import("@/lib/knowledge-bank");
    const { hydrateRoundStateFromBlueprint } = await import("@/lib/services/interviewRoundService");
    const preloadedCandidates = preloadCandidateIdsForRole(effectiveRole, [], {
      recentQuestionIds: recentHistory.recentQuestionIds,
      exposureCounts: recentHistory.exposureCounts,
      difficultyBias: effectiveDifficulty === "ADAPTIVE" ? undefined : effectiveDifficulty,
      seedSalt: interview.id,
    });
    const initialRoundHydrated = hydrateRoundStateFromBlueprint(
      interviewType,
      effectiveRole,
      effectiveDifficulty,
      blueprint as Record<string, any>
    );
    initialRoundHydrated.preloadedCodingIds = preloadedCandidates.codingIds;
    initialRoundHydrated.preloadedDesignIds = preloadedCandidates.systemDesignIds;
    (blueprint as any).roundState = initialRoundHydrated;
    (blueprint as any).initialQuestion = initialQuestionText;
    (blueprint as any).recentQuestionIds = recentHistory.recentQuestionIds;
    (blueprint as any).exposureCounts = recentHistory.exposureCounts;
    (blueprint as any).candidateContext = {
      targetRole: effectiveRole,
      experienceLevel: candidateProfile?.experienceLevel || "Senior",
      technicalDomains: topSkills,
      targetCompanies: candidateProfile?.targetCompanies || "",
      interviewGoals: candidateProfile?.interviewGoals || "",
      projectName: project?.name || "",
      projectTechStack: project?.techStack || "[]",
      projectArchitecture: project?.architectureSummary || "",
    };

    // Update interview blueprint in database with personalized question and candidateContext
    await db.interview.update({
      where: { id: interview.id },
      data: { blueprint: JSON.stringify(blueprint) },
    });

    // 6. Ingest claims into CandidateClaim table from both resume and project
    if (resume) {
      let parsedResumeData: any = {};
      try {
        parsedResumeData = JSON.parse(resume.parsedData || "{}");
      } catch {}

      const claimsToSeed = parsedResumeData.claims || [];
      for (const claimText of claimsToSeed.slice(0, 5)) {
        await db.candidateClaim.create({
          data: {
            userId: session.userId,
            interviewId: interview.id,
            claimText,
            domain: "RESUME_ACHIEVEMENT",
            source: "RESUME",
            status: "UNTESTED",
            evidenceNotes: "Extracted from candidate resume",
          },
        });
      }
    }

    if (project?.claims) {
      let projectClaims: string[] = [];
      try {
        projectClaims = JSON.parse(project.claims || "[]");
      } catch {}
      for (const claimText of projectClaims.slice(0, 5)) {
        await db.candidateClaim.create({
          data: {
            userId: session.userId,
            interviewId: interview.id,
            claimText,
            domain: "PROJECT_ARCHITECTURE",
            source: "PROJECT",
            status: "UNTESTED",
            evidenceNotes: `Extracted from project ${project.name}`,
          },
        });
      }
    }

    // 7. Log interview scheduled event
    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "INTERVIEW_SCHEDULED",
        payload: JSON.stringify({
          role,
          interviewerName: resolvedName,
          gender: resolvedGender,
          durationMinutes,
          stagesCount: blueprint.stages.length,
        }),
      },
    });

    const clientBlueprint = {
      role: effectiveRole,
      interviewerName: resolvedName,
      interviewerTitle: resolvedTitle,
      interviewerGender: resolvedGender,
      durationMinutes,
      difficulty: effectiveDifficulty,
      interviewerStyle: effectiveStyle,
      initialQuestion: tailoredInitialQuestion,
    };

    const res = NextResponse.json({
      success: true,
      interviewId: interview.id,
      blueprint: clientBlueprint,
    });

    if (!String(session.email || "").toLowerCase().endsWith("@example.test")) {
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "NEW_INTERVIEW",
        entityId: interview.id,
        userId: session.userId,
        metadata: { interviewType },
      }).catch(() => {});
      await recordLiveAnalyticsEventPrisma(db as any, {
        eventType: "USER_ACTIVITY",
        entityId: session.userId,
        userId: session.userId,
      }).catch(() => {});
    }

    DeviceService.setDeviceCookies(res, deviceContext.signedToken, deviceContext.installationId);
    return res;
  } catch (err: any) {
    const errorRefId = `ERR_IV_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    console.error(`[Interview Create] [${errorRefId}] Internal failure during interview creation:`, {
      refId: errorRefId,
      userId: session?.userId,
      errorMessage: err?.message,
      errorCode: err?.code,
      stack: err?.stack,
    });

    if (reservedCredit?.id && !reservedCredit.id.startsWith("founder_")) {
      try {
        await EntitlementService.releaseCredit(reservedCredit.id);
        console.log(`[Interview Create] [${errorRefId}] Released reserved credit ${reservedCredit.id}`);
      } catch (releaseErr) {
        console.error(`[Interview Create] [${errorRefId}] Failed to release reserved credit:`, releaseErr);
      }
    }

    // Never leak raw PostgreSQL/Prisma internal errors to the candidate UI
    return NextResponse.json(
      {
        error:
          "We couldn't start your interview right now. Your interview access has not been consumed unless the session was successfully initialized. Please try again or contact support if the issue continues.",
        refId: errorRefId,
        canRetry: true,
      },
      { status: 500 }
    );
  }
}
