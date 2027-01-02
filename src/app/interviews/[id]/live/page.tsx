import React from "react";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { LiveRoom } from "@/components/interview/LiveRoom";
import type { TranscriptItem } from "@/components/interview/LiveTranscript";
import { AssessmentPolicyService } from "@/lib/services/assessmentPolicyService";
import {
  hydrateRoundStateFromBlueprint,
  sanitizeRoundStateForClient,
} from "@/lib/services/interviewRoundService";

export default async function LiveInterviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  const { id } = await params;

  const interview = await db.interview.findUnique({
    where: { id },
  });

  if (!interview) {
    notFound();
  }

  if (!session) {
    redirect(`/login?callbackUrl=/interviews/${id}/live`);
  }

  const { AuthorizationService } = await import("@/lib/auth/authorization");
  if (!AuthorizationService.canAccessInterview(session, interview)) {
    redirect("/dashboard");
  }

  // If already completed, redirect immediately to evaluation report
  if (interview.status === "COMPLETED") {
    redirect(`/interviews/${id}/report`);
  }

  const blueprint = JSON.parse(interview.blueprint || "{}");
  const initialQuestion =
    blueprint.initialQuestion ||
    `Welcome to our session for the ${interview.role} position. To start, give me a concise overview of your background and the most architecturally challenging project you've owned recently.`;

  const isEmployerReview =
    session.userId !== interview.userId &&
    (session.role === "ADMIN" ||
      (session.role === "EMPLOYER" && Boolean(session.orgId) && session.orgId === interview.orgId));

  const bp = JSON.parse(interview.blueprint || "{}");
  const interviewerGender: "female" | "male" =
    bp.interviewerGender === "male" || interview.title?.includes("Marcus")
      ? "male"
      : "female";
  const interviewerName = interviewerGender === "male" ? "Marcus Vance" : "Elena Rostova";
  const interviewerTitle =
    interviewerGender === "male"
      ? "Senior Engineering Director"
      : "VP of Engineering & Principal Technical Architect";

  // Reconstruct conversation transcript from persisted turns for seamless session recovery
  const priorTurns = await db.conversationTurn.findMany({
    where: { interviewId: id },
    orderBy: { sequence: "asc" },
  });

  const isSessionStarted =
    interview.status === "ACTIVE_INTERVIEW" ||
    interview.status === "IN_PROGRESS" ||
    priorTurns.length > 0;

  const initialTranscript: TranscriptItem[] = [];

  if (isSessionStarted) {
    initialTranscript.push({
      id: "init",
      role: "interviewer",
      speaker: interviewerName,
      text: initialQuestion,
      timestampSeconds: 0,
    });

    for (const t of priorTurns) {
      if (t.candidateTranscript) {
        initialTranscript.push({
          id: `turn_cand_${t.id}`,
          role: "candidate" as const,
          speaker: "Candidate",
          text: t.candidateTranscript,
          timestampSeconds: Math.max(0, t.sequence * 30),
        });
      }
      if (t.assistantResponse) {
        initialTranscript.push({
          id: `turn_asst_${t.id}`,
          role: "interviewer" as const,
          speaker: interviewerName,
          text: t.assistantResponse,
          timestampSeconds: Math.max(0, t.sequence * 30 + 5),
        });
      }
    }
  }

  const effectivePolicy = AssessmentPolicyService.resolveEffectivePolicy(interview);
  const initialSecureMode =
    Boolean((interview as any).secureAssessmentMode ?? bp.secureAssessmentMode) ||
    effectivePolicy.tier !== "STANDARD";
  const initialProctoringConsent = Boolean(
    (interview as any).proctoringConsent ?? bp.proctoringConsent ?? effectivePolicy.monitorCameraAttention
  );

  const orgRow = interview.orgId
    ? await db.organization
        .findUnique({
          where: { id: interview.orgId },
          select: {
            name: true,
            slug: true,
            displayName: true,
            logoUrl: true,
            primaryColor: true,
            secondaryColor: true,
            aiInterviewerName: true,
          },
        })
        .catch(() => null)
    : null;

  const orgBrand = orgRow
    ? {
        displayName: orgRow.displayName || orgRow.name,
        slug: orgRow.slug,
        logoUrl: orgRow.logoUrl ?? null,
        primaryColor: orgRow.primaryColor || "#D4AF37",
        secondaryColor: orgRow.secondaryColor || "#4F46E5",
        aiInterviewerName: orgRow.aiInterviewerName ?? null,
      }
    : null;

  const initialRoundState = sanitizeRoundStateForClient(
    hydrateRoundStateFromBlueprint(
      interview.interviewType,
      interview.role,
      interview.difficulty,
      bp
    )
  );

  return (
    <LiveRoom
      interviewId={interview.id}
      roleTitle={interview.role}
      durationMinutes={interview.durationMinutes}
      initialQuestion={initialQuestion}
      interviewerGender={interviewerGender}
      interviewerName={orgBrand?.aiInterviewerName || interviewerName}
      interviewerTitle={interviewerTitle}
      isEmployerReview={isEmployerReview}
      initialTranscript={initialTranscript}
      initialSecureMode={initialSecureMode}
      initialProctoringConsent={initialProctoringConsent}
      isSessionStarted={isSessionStarted}
      candidateName={session.name || "Candidate"}
      candidateEmail={session.email || undefined}
      policyTier={effectivePolicy.tier}
      integrityMode={bp.integrityMode || (interview.interviewType === "FORK" ? "HUMAN_AI_COLLABORATION" : "VERIFIED_ASSESSMENT")}
      interviewType={interview.interviewType}
      initialRoundState={initialRoundState}
      orgBrand={orgBrand}
    />
  );
}
