import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionFromRequest } from "@/lib/auth";
import { AuthorizationService, AuthorizationError } from "@/lib/auth/authorization";
import { ProjectDefenseService } from "@/lib/services/projectDefenseService";
import { ConversationUnderstandingService } from "@/lib/services/conversationUnderstandingService";
import { InterviewStrategyEngine } from "@/lib/services/interviewStrategyEngine";
import { ConversationalResponseGenerator } from "@/lib/services/conversationalResponseGenerator";
import { BehaviorController } from "@/lib/services/behaviorController";
import { InterviewTurnResponse } from "@/types";

export const runtime = "nodejs";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: interviewId } = await params;

  try {
    const body = await req.json();
    const candidateAnswer = (body.candidateAnswer || body.transcript || "").trim();
    const elapsedSeconds = typeof body.elapsedSeconds === "number" ? Math.max(0, body.elapsedSeconds) : 0;
    const codeState = body.codeState;
    const whiteboardState = body.whiteboardState;

    // Load interview with full relational context
    const interview = await db.interview.findUnique({
      where: { id: interviewId },
      include: {
        stages: { orderBy: { order: "asc" } },
        questions: { include: { answers: true }, orderBy: { order: "asc" } },
        claims: true,
        resume: true,
        project: { include: { repositories: true } },
        jobDescription: true,
        events: {
          where: { eventType: "MEMORY_UPDATED" },
          orderBy: { timestamp: "desc" },
          take: 1,
        },
      },
    });

    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    // Tenant / Organization Access Control
    try {
      AuthorizationService.assertInterviewAccess(session, interview);
    } catch (authErr: any) {
      if (authErr instanceof AuthorizationError) {
        return NextResponse.json({ error: authErr.message }, { status: authErr.statusCode });
      }
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (interview.status === "COMPLETED") {
      return NextResponse.json(
        { error: "This interview session has already been completed." },
        { status: 400 }
      );
    }

    // Parse Blueprint for persona and initial question
    let interviewerName = "Marcus Vance";
    let interviewerGender: "female" | "male" = "female";
    let initialQuestionText = "Welcome to our session. To start, give me a concise overview of your background and the most architecturally challenging project you've owned recently.";
    try {
      const parsedBp = JSON.parse(interview.blueprint || "{}");
      if (parsedBp.interviewerName) interviewerName = parsedBp.interviewerName;
      if (parsedBp.interviewerGender) interviewerGender = parsedBp.interviewerGender;
      if (parsedBp.initialQuestion) initialQuestionText = parsedBp.initialQuestion;
    } catch {}

    // Ensure Question 1 exists in DB so history and repeat requests always have context
    if (interview.questions.length === 0) {
      const firstStage = interview.stages[0];
      const seededQ = await db.interviewQuestion.create({
        data: {
          interviewId: interview.id,
          stageId: firstStage?.id || null,
          objective: "initial_introduction_and_background",
          questionText: initialQuestionText,
          difficulty: "EASY",
          followUpReason: "Initial welcome question",
          expectedEvidence: JSON.stringify(["Technical background", "Candidate introduction"]),
          order: 1,
        },
      });
      interview.questions.push({ ...seededQ, answers: [] } as any);
    }

    // Retrieve previous conversation turns from ConversationTurn table
    const existingTurns = await db.conversationTurn.findMany({
      where: { interviewId: interview.id },
      orderBy: { sequence: "asc" },
    });

    // Build chronological conversation history
    const history: { role: string; speaker: string; text: string }[] = [];
    if (existingTurns.length > 0) {
      for (const t of existingTurns) {
        history.push({
          role: "candidate",
          speaker: "Candidate",
          text: t.candidateTranscript,
        });
        history.push({
          role: "interviewer",
          speaker: interviewerName,
          text: t.assistantResponse,
        });
      }
    } else {
      for (const q of interview.questions) {
        history.push({
          role: "interviewer",
          speaker: interviewerName,
          text: q.questionText,
        });
        for (const a of q.answers) {
          history.push({
            role: "candidate",
            speaker: "Candidate",
            text: a.transcriptText,
          });
        }
      }
    }

    // Parse Project Defense items if project / repository is attached
    let projectDefenseItems: any[] = [];
    if (interview.project) {
      let techStack: string[] = [];
      try {
        techStack = JSON.parse(interview.project.techStack || "[]");
      } catch {}

      const repo = interview.project.repositories?.[0];
      const repoAnalysis = repo
        ? {
            owner: repo.owner,
            repoName: repo.repoName,
            description: interview.project.description,
            stars: 0,
            languages: JSON.parse(repo.languages || "{}"),
            primaryLanguage: Object.keys(JSON.parse(repo.languages || "{}"))[0] || "TypeScript",
            tree: [],
            readme: repo.readmeContent || "",
            architectureSummary: interview.project.architectureSummary || repo.structureSummary,
            dependencySummary: JSON.parse(repo.dependencySummary || "{}"),
            detectedFrameworks: techStack,
            testSuitesFound: [],
            defenseQuestions: [],
          }
        : null;

      projectDefenseItems = ProjectDefenseService.generateDefensePlan(
        interview.project.name,
        repoAnalysis,
        techStack
      );
    }

    // Active technical question in play
    const lastQuestionObj = interview.questions[interview.questions.length - 1];
    const activeQuestionText = lastQuestionObj?.questionText || initialQuestionText;

    const totalDurationSeconds = Math.max(300, (interview.durationMinutes || 45) * 60);
    const timeRemainingSeconds = Math.max(0, totalDurationSeconds - elapsedSeconds);

    const turnStartTime = Date.now();

    // ── STEP 1: CONVERSATION UNDERSTANDING ─────────────────────────────────
    const understanding = await ConversationUnderstandingService.understandUtterance({
      candidateTranscript: candidateAnswer,
      conversationHistory: history,
      candidateProfile: { targetRole: interview.role },
      currentQuestion: activeQuestionText,
      interviewType: interview.role,
    });

    // ── STEP 2: INTERVIEW STRATEGY DECISION ────────────────────────────────
    const strategyDecision = InterviewStrategyEngine.decideNextStep(
      understanding,
      activeQuestionText,
      existingTurns.length,
      timeRemainingSeconds
    );

    // ── STEP 3: CONVERSATIONAL RESPONSE GENERATION ─────────────────────────
    const genResult = await ConversationalResponseGenerator.generateResponse({
      candidateTranscript: candidateAnswer,
      understandingResult: understanding,
      strategyDecision,
      currentQuestion: activeQuestionText,
      role: interview.role,
      interviewerName,
      interviewerTitle: "Principal Technical Architect",
      interviewerGender,
      resumeText: interview.resume?.rawText || undefined,
      projectInfo: projectDefenseItems?.[0]?.question || undefined,
      history,
    });

    const turnLatencyMs = Date.now() - turnStartTime;

    // ── STEP 4: INTERVIEWER BEHAVIOR METADATA ──────────────────────────────
    const behavior = BehaviorController.computeBehavior(
      strategyDecision.behaviorMode || "QUESTIONING",
      (interview.interviewerStyle as any) || "PROFESSIONAL"
    );

    // ── STEP 5: QUESTION ADVANCEMENT DECISION ──────────────────────────────
    // Greetings, meta-questions, repeats, and pauses MUST NOT create new InterviewQuestions
    // or advance stages. Only genuine technical answers or stage transitions do so.
    const nonAdvancingIntents = new Set([
      "greeting",
      "meta_question",
      "repeat_request",
      "pause",
      "thinking",
    ]);

    const nonAdvancingActions = new Set([
      "ACKNOWLEDGE_AND_CONTINUE",
      "ANSWER_META_QUESTION",
      "REPEAT_QUESTION",
      "PAUSE",
    ]);

    const shouldAdvanceQuestion =
      !nonAdvancingIntents.has(understanding.intent) &&
      !nonAdvancingActions.has(strategyDecision.action) &&
      (understanding.intent === "answer" ||
        understanding.shouldAdvanceInterview ||
        strategyDecision.action === "MOVE_TO_NEXT_TOPIC" ||
        strategyDecision.action === "PROBE_DEPTH" ||
        strategyDecision.action === "ASK_FOLLOW_UP");

    let stageTransitionOccurred = false;

    // ── STEP 6: PERSISTENCE & STAGE ADVANCEMENT ────────────────────────────
    if (shouldAdvanceQuestion) {
      // 1. Record candidate answer for the current technical question
      if (lastQuestionObj) {
        await db.interviewAnswer.create({
          data: {
            interviewId: interview.id,
            questionId: lastQuestionObj.id,
            transcriptText: candidateAnswer,
            durationSeconds: elapsedSeconds,
            analysis: JSON.stringify({
              correctness: understanding.answerCompleteness === "complete" ? "clearly_correct" : "partially_correct",
              depth: understanding.answerCompleteness,
              entities: understanding.entities,
              meaning: understanding.meaning,
              confidence: understanding.confidence,
            }),
          },
        });
      }

      // 2. Persist new follow-up or next technical question
      const currentStage = interview.stages[interview.currentStageIndex] || interview.stages[0];
      const newQuestion = await db.interviewQuestion.create({
        data: {
          interviewId: interview.id,
          stageId: currentStage?.id || null,
          objective: strategyDecision.action.toLowerCase(),
          questionText: genResult.spokenResponse,
          difficulty: ((interview.difficulty === "ADAPTIVE" ? "MEDIUM" : interview.difficulty) || "MEDIUM") as any,
          followUpReason: strategyDecision.directive,
          expectedEvidence: JSON.stringify(understanding.entities || []),
          order: interview.questions.length + 1,
        },
      });

      // 3. Handle stage advancement transactionally if warranted
      if (strategyDecision.shouldAdvanceStage && interview.currentStageIndex < interview.stages.length - 1) {
        const prevIndex = interview.currentStageIndex;
        const nextIndex = prevIndex + 1;
        const prevStage = interview.stages[prevIndex];
        const nextStage = interview.stages[nextIndex];

        await db.$transaction([
          db.interview.update({
            where: { id: interview.id },
            data: { currentStageIndex: nextIndex },
          }),
          ...(prevStage
            ? [
                db.interviewStage.update({
                  where: { id: prevStage.id },
                  data: { status: "COMPLETED" },
                }),
              ]
            : []),
          ...(nextStage
            ? [
                db.interviewStage.update({
                  where: { id: nextStage.id },
                  data: { status: "IN_PROGRESS" },
                }),
              ]
            : []),
          db.interviewEvent.create({
            data: {
              interviewId: interview.id,
              eventType: "STAGE_TRANSITION",
              payload: JSON.stringify({
                fromStageIndex: prevIndex,
                toStageIndex: nextIndex,
                fromStageName: prevStage?.name,
                toStageName: nextStage?.name,
                timestamp: elapsedSeconds,
              }),
            },
          }),
        ]);
        stageTransitionOccurred = true;
      }

      // 4. Record any newly detected candidate claims
      if (Array.isArray(understanding.entities) && understanding.entities.length > 0) {
        for (const ent of understanding.entities) {
          if (
            typeof ent === "string" &&
            ent.trim() &&
            !interview.claims.some((c) => c.claimText.toLowerCase() === ent.toLowerCase())
          ) {
            await db.candidateClaim.create({
              data: {
                userId: session.userId,
                interviewId: interview.id,
                claimText: ent.trim(),
                domain: "INTERVIEW_DEMONSTRATION",
                source: "INTERVIEW_ANSWER",
                status: "UNTESTED",
                evidenceNotes: `Mentioned in answer at ${elapsedSeconds}s: "${candidateAnswer.slice(0, 100)}"`,
              },
            });

            await db.interviewEvent.create({
              data: {
                interviewId: interview.id,
                eventType: "CLAIM_DETECTED",
                payload: JSON.stringify({ claimText: ent.trim(), timestamp: elapsedSeconds }),
              },
            });
          }
        }
      }

      await db.interviewEvent.create({
        data: {
          interviewId: interview.id,
          eventType: "QUESTION_GENERATED",
          payload: JSON.stringify({
            questionId: newQuestion.id,
            objective: strategyDecision.action.toLowerCase(),
            speaker: interviewerName,
          }),
        },
      });
    }

    // ── STEP 7: PERSIST EVERY UTTERANCE IN CONVERSATION TURN ───────────────
    const nextSequence = existingTurns.length + 1;
    await db.conversationTurn.create({
      data: {
        interviewId: interview.id,
        sequence: nextSequence,
        candidateTranscript: candidateAnswer,
        intent: understanding.intent,
        meaning: understanding.meaning,
        answerCompleteness: understanding.answerCompleteness,
        confidence: understanding.confidence,
        candidateQuery: understanding.candidateQuery || null,
        strategy: strategyDecision.action,
        assistantResponse: genResult.spokenResponse,
        activeQuestionId: lastQuestionObj?.id || null,
        shouldAdvanceQuestion,
        shouldAdvanceStage: Boolean(strategyDecision.shouldAdvanceStage),
        latencies: JSON.stringify({ turnElapsedSeconds: elapsedSeconds, turnLatencyMs }),
        providerUsed: "groq",
      },
    });

    // ── STEP 8: LOG AUDIT EVENTS & UPDATE STATUS ───────────────────────────
    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "CANDIDATE_FINISHED_SPEAKING",
        payload: JSON.stringify({
          answerLength: candidateAnswer.split(/\s+/).length,
          timestamp: elapsedSeconds,
          intent: understanding.intent,
        }),
      },
    });

    await db.interviewEvent.create({
      data: {
        interviewId: interview.id,
        eventType: "ANSWER_ANALYZED",
        payload: JSON.stringify({
          understanding,
          strategy: strategyDecision,
          timestamp: elapsedSeconds,
        }),
      },
    });

    if (interview.status === "SCHEDULED") {
      await db.interview.update({
        where: { id: interview.id },
        data: { status: "IN_PROGRESS", startedAt: new Date() },
      });
    }

    if (strategyDecision.action === "END_INTERVIEW") {
      await db.interview.update({
        where: { id: interview.id },
        data: { status: "COMPLETED", completedAt: new Date() },
      });
    }

    // ── STEP 9: RETURN FORMATTED CLIENT TURN RESPONSE ──────────────────────
    const turnResponse: InterviewTurnResponse = {
      speaker: interviewerName,
      question: genResult.spokenResponse,
      objective: strategyDecision.action.toLowerCase(),
      difficulty: (((interview.difficulty === "ADAPTIVE" ? "MEDIUM" : interview.difficulty) || "MEDIUM") as any),
      followUpReason: strategyDecision.directive,
      expectedEvidence: understanding.entities || [],
      behavior,
      isStageTransition: stageTransitionOccurred,
      isComplete: strategyDecision.action === "END_INTERVIEW",
      timeRemainingSeconds,
      turnEvaluation: {
        correctness: understanding.answerCompleteness === "complete" ? "clearly_correct" : "incomplete",
        depth: understanding.answerCompleteness === "complete" ? "adequate" : "shallow",
        clarificationDetected: understanding.intent === "clarification",
        alternativeDesignArgued: understanding.intent === "disagreement" || understanding.intent === "correction",
        claimsDetected: understanding.entities || [],
        evidenceExtracted: understanding.entities || [],
        unresolvedGaps: understanding.intent === "off_topic" ? ["Candidate addressed background rather than question"] : [],
      },
    };

    return NextResponse.json(turnResponse);
  } catch (err: any) {
    console.error("[Turn Route] Fatal error in turn handler:", err);
    return NextResponse.json(
      { error: err.message || "Failed to process interview turn" },
      { status: 500 }
    );
  }
}
