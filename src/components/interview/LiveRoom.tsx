"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { PhotorealisticAvatar } from "@/components/avatar/PhotorealisticAvatar";
import { VoiceController, playWebAudioChime, SpeechEvent } from "@/components/voice/VoiceController";
import { TimerDisplay } from "./TimerDisplay";
import { LiveTranscript, TranscriptItem } from "./LiveTranscript";
import { HumanTakeoverBar } from "./HumanTakeoverBar";
import { trackAnalyticsEvent } from "@/lib/analytics";
import { generatePersonalizedGreeting } from "@/lib/services/questionDistributionService";

const CodeEditorPane = dynamic(
  () => import("@/components/coding/CodeEditorPane").then((m) => m.CodeEditorPane),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center bg-slate-900 text-xs text-slate-400 p-6">
        Loading Live Coding Environment...
      </div>
    ),
  }
);

const SystemDesignCanvas = dynamic(
  () => import("@/components/whiteboard/SystemDesignCanvas").then((m) => m.SystemDesignCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center bg-slate-900 text-xs text-slate-400 p-6">
        Loading System Design Whiteboard...
      </div>
    ),
  }
);
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Share2,
  Code,
  Layers,
  User,
  Users,
  MessageSquare,
  PhoneOff,
  Send,
  Sparkles,
  Play,
  Pause,
  Volume2,
  AlertTriangle,
  CheckCircle,
  Minimize2,
  Maximize2,
  Move,
  SlidersHorizontal,
  ShieldCheck,
  ShieldAlert,
  X,
  Check,
  Smartphone,
  Loader2,
  Activity,
} from "lucide-react";
import { AiIntegrityAuditor } from "@/lib/services/aiIntegrityAuditor";
import { SecureAssessmentModal, AssessmentConsentState } from "./SecureAssessmentModal";
import { CameraGazeMonitor } from "./CameraGazeMonitor";
import { CameraController, useCameraController } from "@/lib/services/cameraController";
import { AudioIsolationService } from "@/lib/services/audioIsolationService";
import { AssessmentPolicyService } from "@/lib/services/assessmentPolicyService";
import { DynamicAssessmentWatermark } from "@/components/watermark/DynamicAssessmentWatermark";
import { DeveloperDiagnosticsDrawer } from "./DeveloperDiagnosticsDrawer";
import {
  detectNaturalLanguageRoundSwitch,
  sanitizeInterviewerSpokenText,
  getRoundDisplayName,
  type CodingProblemSpec,
  type InterviewRoundMode,
  type InterviewRoundState,
  type SavedCodeDraft,
  type SwitchableRoundMode,
  type SystemDesignProblemSpec,
} from "@/lib/services/interviewRoundService";
import { AIInfrastructureBadge } from "@/components/ai/AIInfrastructureBadge";
import {
  AuthoritativeInterviewState,
  BehaviorState,
  Emotion,
  GazeTarget,
  GestureType,
  InterviewTurnResponse,
  CodeRunResult,
  CodeEvolutionSnapshot,
  WhiteboardGraph,
  AssessmentPolicyTier,
  AssessmentIntegrityMode,
  AssessmentLifecycleState,
  MicrophoneRecordingState,
} from "@/types";
import { resolveIntegrityModeConfig } from "@/lib/integrity/assessmentIntegrityModes";
import { computeStableHash } from "@/lib/ai/workspaceContextBridge";

const DynamicWorkforceStudio = dynamic(
  () => import("@/components/workforce/WorkforceStudioWorkspace").then((mod) => mod.WorkforceStudioWorkspace),
  {
    ssr: false,
    loading: () => (
      <div className="flex-1 flex items-center justify-center bg-[#06070d] text-xs text-slate-400">
        Loading AI Workforce Studio...
      </div>
    ),
  }
);

interface LiveRoomProps {
  interviewId: string;
  roleTitle: string;
  durationMinutes: number;
  initialQuestion?: string;
  interviewerGender?: "female" | "male";
  interviewerName?: string;
  interviewerTitle?: string;
  isEmployerReview?: boolean;
  initialTranscript?: TranscriptItem[];
  initialSecureMode?: boolean;
  initialProctoringConsent?: boolean;
  isSessionStarted?: boolean;
  candidateName?: string;
  candidateEmail?: string;
  policyTier?: AssessmentPolicyTier;
  integrityMode?: AssessmentIntegrityMode;
  interviewType?: string;
  initialRoundState?: InterviewRoundState | null;
  orgBrand?: {
    displayName: string;
    slug: string;
    logoUrl?: string | null;
    primaryColor: string;
    secondaryColor: string;
    aiInterviewerName?: string | null;
  } | null;
}

export const LiveRoom: React.FC<LiveRoomProps> = ({
  interviewId,
  roleTitle,
  durationMinutes,
  initialQuestion,
  interviewerGender,
  interviewerName,
  interviewerTitle,
  isEmployerReview = false,
  initialTranscript,
  initialSecureMode = false,
  initialProctoringConsent = false,
  candidateName,
  candidateEmail,
  policyTier = "PROCTORED",
  integrityMode,
  interviewType = "TECHNICAL",
  initialRoundState = null,
  isSessionStarted = false,
  orgBrand = null,
}) => {
  const router = useRouter();

  // Resumed session determination
  const isResumedSession = Boolean(
    isSessionStarted || (initialTranscript && initialTranscript.length > 1)
  );

  // Formal Assessment Lifecycle State:
  // PREPARING -> POLICY_REVIEW -> CONSENT_PENDING -> READY_TO_START ->
  // STARTING_ASSESSMENT -> INITIALIZING_MONITORING -> INITIALIZING_INTERVIEW -> ACTIVE_INTERVIEW
  const [assessmentState, setAssessmentState] = useState<AssessmentLifecycleState>(() => {
    if (isResumedSession) return "ACTIVE_INTERVIEW";
    return "POLICY_REVIEW";
  });

  const [hasStartedSession, setHasStartedSession] = useState<boolean>(isResumedSession);
  const [isStartingAssessment, setIsStartingAssessment] = useState<boolean>(false);
  const [startError, setStartError] = useState<string | null>(null);

  // Unique client session token for concurrent session detection
  const [sessionId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const existing = sessionStorage.getItem(`sess_${interviewId}`);
      if (existing) return existing;
      const generated = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      sessionStorage.setItem(`sess_${interviewId}`, generated);
      return generated;
    }
    return `sess_${Date.now()}`;
  });
  const [concurrentSessionDetected, setConcurrentSessionDetected] = useState(false);

  // Universal Mandatory Examination Security Protocol (Active for all interview types)
  const [isSecureMode, setIsSecureMode] = useState<boolean>(true);
  const [proctoringConsent, setProctoringConsent] = useState<boolean>(true);
  const [showSecureModal, setShowSecureModal] = useState<boolean>(!isResumedSession);
  const [isFullscreenActive, setIsFullscreenActive] = useState<boolean>(false);
  const [fullscreenExitedWarning, setFullscreenExitedWarning] = useState<boolean>(false);

  // Fullscreen State Machine and Persistent Root Container
  const fullscreenRootRef = useRef<HTMLDivElement>(null);
  const startLockRef = useRef<boolean>(false);
  const fullscreenConfirmedRef = useRef<boolean>(isResumedSession);
  const wasFullscreenRef = useRef<boolean>(isResumedSession);
  const hasStartedSessionRef = useRef<boolean>(isResumedSession);
  const isIntentionalExitRef = useRef<boolean>(false);
  const assessmentStateRef = useRef<AssessmentLifecycleState>(assessmentState);
  const isSessionTerminatedRef = useRef<boolean>(false);

  useEffect(() => {
    hasStartedSessionRef.current = hasStartedSession;
  }, [hasStartedSession]);

  useEffect(() => {
    assessmentStateRef.current = assessmentState;
  }, [assessmentState]);

  // Mode: "avatar" | "coding" | "whiteboard" | "screen"
  const [activeMode, setActiveMode] = useState<InterviewRoundMode>(
    () => initialRoundState?.activeMode || "avatar"
  );
  const [roundState, setRoundState] = useState<InterviewRoundState | null>(initialRoundState);
  const [codingProblem, setCodingProblem] = useState<CodingProblemSpec | null>(
    () => initialRoundState?.codingProblem || null
  );
  const [systemDesignProblem, setSystemDesignProblem] = useState<SystemDesignProblemSpec | null>(
    () => initialRoundState?.systemDesignProblem || null
  );
  const [savedCodeByProblem, setSavedCodeByProblem] = useState<Record<string, SavedCodeDraft>>(
    () => initialRoundState?.savedCodeByProblem || {}
  );
  const [whiteboardGraph, setWhiteboardGraph] = useState<WhiteboardGraph | null>(() =>
    initialRoundState?.whiteboardState?.nodes
      ? {
          nodes: initialRoundState.whiteboardState.nodes || [],
          edges: initialRoundState.whiteboardState.edges || [],
        }
      : null
  );
  const [isSwitchingRound, setIsSwitchingRound] = useState<boolean>(false);
  const [roundNotice, setRoundNotice] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const roundSwitchLockRef = useRef<boolean>(false);
  const transitionSeqRef = useRef<number>(0);
  const transitionAbortRef = useRef<AbortController | null>(null);
  const activeModeRef = useRef<InterviewRoundMode>(activeMode);
  const roundStateRef = useRef<InterviewRoundState | null>(roundState);
  useEffect(() => { activeModeRef.current = activeMode; }, [activeMode]);
  useEffect(() => { roundStateRef.current = roundState; }, [roundState]);

  // Background preload Monaco Editor, CodeEditorPane, and SystemDesignCanvas for <1s round switches
  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = window.setTimeout(() => {
      void import("@/components/coding/CodeEditorPane").catch(() => {});
      void import("@monaco-editor/react").catch(() => {});
      void import("@/components/whiteboard/SystemDesignCanvas").catch(() => {});
    }, 250);
    return () => window.clearTimeout(t);
  }, []);
  const latestCodeDraftRef = useRef<{
    problemId?: string;
    problemTitle?: string;
    language: string;
    code: string;
    codeVersion?: string;
    codeHash?: string;
    updatedAtIso?: string;
    updatedAtMs?: number;
    lastRunSummary?: string;
    compilerError?: string;
    stdout?: string;
    passedCount?: number;
    totalCount?: number;
    exitCode?: number;
    timedOut?: boolean;
    executionVersion?: string;
    executedCodeVersion?: string;
    executedCodeHash?: string;
    executedAtIso?: string;
    executionTimeMs?: number;
    isExecutionStale?: boolean;
    visibleTestResults?: Array<Record<string, unknown>>;
    hiddenTestsSummary?: { total: number; passed: number; failed: number; allPassed: boolean };
  } | null>(null);
  const workspaceVersionRef = useRef<number>(1);
  const latestWhiteboardRef = useRef<WhiteboardGraph | null>(whiteboardGraph);
  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const consecutiveCodeFailRef = useRef<number>(0);
  const greetingSpokenForSessionRef = useRef<boolean>(false);
  const [voiceTransportMode, setVoiceTransportMode] = useState<"probing" | "managed_agent" | "standalone">("probing");

  const applyAuthoritativeRoundPayload = useCallback((payload: Record<string, any>) => {
    const nextRs = (payload.roundState || null) as InterviewRoundState | null;
    if (nextRs) {
      setRoundState(nextRs);
      if (nextRs.savedCodeByProblem) {
        setSavedCodeByProblem((prev) => {
          const merged: Record<string, SavedCodeDraft> = { ...prev };
          for (const [pid, draft] of Object.entries(nextRs.savedCodeByProblem || {})) {
            const prevTs = prev[pid]?.updatedAt ? Date.parse(String(prev[pid].updatedAt)) || 0 : 0;
            const nextTs = draft?.updatedAt ? Date.parse(String(draft.updatedAt)) || 0 : 0;
            if (!prev[pid] || nextTs >= prevTs) {
              merged[pid] = draft;
            }
          }
          return merged;
        });
      }
      if (nextRs.whiteboardState?.nodes) {
        const g: WhiteboardGraph = {
          nodes: nextRs.whiteboardState.nodes || [],
          edges: nextRs.whiteboardState.edges || [],
        };
        setWhiteboardGraph(g);
        latestWhiteboardRef.current = g;
      }
    }
    if (payload.codingProblem) {
      const nextProb = payload.codingProblem as CodingProblemSpec;
      setCodingProblem(nextProb);
      if (latestCodeDraftRef.current?.problemId && latestCodeDraftRef.current.problemId !== nextProb.id) {
        const storedForNext = nextRs?.savedCodeByProblem?.[nextProb.id];
        if (storedForNext?.code) {
          const h = computeStableHash(storedForNext.code);
          latestCodeDraftRef.current = {
            problemId: nextProb.id,
            problemTitle: nextProb.title,
            language: storedForNext.language || "python",
            code: storedForNext.code,
            codeHash: h,
            codeVersion: `cv_${++workspaceVersionRef.current}_${h.slice(0, 6)}`,
            updatedAtIso: storedForNext.updatedAt,
            updatedAtMs: Date.parse(storedForNext.updatedAt || "") || Date.now(),
            lastRunSummary: storedForNext.lastRunSummary,
            compilerError: storedForNext.compilerError,
            passedCount: storedForNext.passedCount,
            totalCount: storedForNext.totalCount,
            exitCode: storedForNext.exitCode,
          };
        } else {
          latestCodeDraftRef.current = null;
        }
      }
    } else if (nextRs?.codingProblem) {
      setCodingProblem(nextRs.codingProblem);
    }
    if (payload.systemDesignProblem) {
      setSystemDesignProblem(payload.systemDesignProblem as SystemDesignProblemSpec);
    } else if (nextRs?.systemDesignProblem) {
      setSystemDesignProblem(nextRs.systemDesignProblem);
    }
    const targetMode = (payload.shouldSwitchMode || payload.activeMode || nextRs?.activeMode) as
      | InterviewRoundMode
      | undefined;
    if (targetMode && (targetMode === "avatar" || targetMode === "coding" || targetMode === "whiteboard" || targetMode === "screen")) {
      setActiveMode(targetMode);
      if (targetMode === "coding" || targetMode === "whiteboard") {
        setMobileWorkspaceTab("workspace");
      }
    }
  }, []);

  const pendingDraftStorageKey = `veyra_liveroom_pending_draft_${interviewId}`;
  const writeLocalDraftSnapshot = useCallback(
    (
      pendingSync: boolean,
      codeDraft?: typeof latestCodeDraftRef.current,
      wbDraft?: WhiteboardGraph | null
    ) => {
      if (typeof window === "undefined") return;
      try {
        const snapshot = {
          savedAt: Date.now(),
          pendingSync,
          activeMode: activeModeRef.current,
          codeDraft: codeDraft ?? latestCodeDraftRef.current,
          whiteboard: wbDraft ?? latestWhiteboardRef.current,
        };
        window.localStorage.setItem(pendingDraftStorageKey, JSON.stringify(snapshot));
      } catch {}
    },
    [pendingDraftStorageKey]
  );

  const persistDraftNow = useCallback(
    (
      codeDraft?: typeof latestCodeDraftRef.current,
      wbDraft?: WhiteboardGraph | null,
      codeSnapshot?: CodeEvolutionSnapshot
    ) => {
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
      const effectiveCode = codeDraft || latestCodeDraftRef.current || undefined;
      const effectiveWb = wbDraft || latestWhiteboardRef.current || undefined;
      writeLocalDraftSnapshot(true, effectiveCode ?? null, effectiveWb ?? null);
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      fetch(`/api/interviews/${encodeURIComponent(interviewId)}/round`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          action: "save_draft",
          currentCodeState: effectiveCode,
          currentWhiteboardState: effectiveWb,
          ...(codeSnapshot ? { codeEvolutionSnapshot: codeSnapshot } : {}),
        }),
      })
        .then((res) => {
          if (res.ok) {
            writeLocalDraftSnapshot(false, effectiveCode ?? null, effectiveWb ?? null);
          }
        })
        .catch(() => {
          writeLocalDraftSnapshot(true, effectiveCode ?? null, effectiveWb ?? null);
        });
    },
    [interviewId, writeLocalDraftSnapshot]
  );

  const scheduleDraftPersist = useCallback(
    (codeDraft?: typeof latestCodeDraftRef.current, wbDraft?: WhiteboardGraph | null) => {
      const effectiveCode = codeDraft ?? latestCodeDraftRef.current;
      const effectiveWb = wbDraft ?? latestWhiteboardRef.current;
      writeLocalDraftSnapshot(true, effectiveCode, effectiveWb);
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = setTimeout(() => {
        persistDraftNow(codeDraft, wbDraft);
      }, 550);
    },
    [persistDraftNow, writeLocalDraftSnapshot]
  );

  // Restore any unsaved/offline-queued local draft on reload & auto-flush when network reconnects
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(pendingDraftStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.codeDraft?.code && parsed.codeDraft.problemId) {
          latestCodeDraftRef.current = parsed.codeDraft;
          setSavedCodeByProblem((prev) => ({
            ...prev,
            [parsed.codeDraft.problemId]: prev[parsed.codeDraft.problemId] || {
              code: String(parsed.codeDraft.code),
              language: String(parsed.codeDraft.language || "python"),
              updatedAt: new Date(parsed.savedAt || Date.now()).toISOString(),
              lastRunSummary: parsed.codeDraft.lastRunSummary,
            },
          }));
        }
        if (parsed?.whiteboard?.nodes && Array.isArray(parsed.whiteboard.nodes) && parsed.whiteboard.nodes.length > 0) {
          latestWhiteboardRef.current = parsed.whiteboard;
          setWhiteboardGraph(parsed.whiteboard);
        }
        if (parsed?.pendingSync) {
          persistDraftNow(parsed.codeDraft || undefined, parsed.whiteboard || undefined);
        }
      }
    } catch {}

    const handleOnline = () => {
      try {
        const raw = window.localStorage.getItem(pendingDraftStorageKey);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed?.pendingSync) {
          persistDraftNow(
            parsed.codeDraft || latestCodeDraftRef.current || undefined,
            parsed.whiteboard || latestWhiteboardRef.current || undefined
          );
        }
      } catch {}
    };

    const handlePageHide = () => {
      try {
        const raw = window.localStorage.getItem(pendingDraftStorageKey);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed?.pendingSync || latestCodeDraftRef.current || latestWhiteboardRef.current) {
          persistDraftNow(latestCodeDraftRef.current || undefined, latestWhiteboardRef.current || undefined);
        }
      } catch {}
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [pendingDraftStorageKey, persistDraftNow]);

  const autoRoundInitRef = useRef<string | null>(null);
  const handleRoundTransition = useCallback(
    async (
      targetRound: SwitchableRoundMode | "previous",
      opts?: {
        forceNewProblem?: boolean;
        focusArea?: string;
        difficultyOverride?: "EASY" | "MEDIUM" | "HARD";
        source?: "manual_ui" | "voice_turn" | "voice_agent";
        speakAck?: boolean;
      }
    ) => {
      if (isSessionTerminatedRef.current) return;

      const mySeq = ++transitionSeqRef.current;
      if (transitionAbortRef.current) {
        try { transitionAbortRef.current.abort(); } catch {}
      }
      const controller = new AbortController();
      transitionAbortRef.current = controller;

      roundSwitchLockRef.current = true;
      setIsSwitchingRound(true);
      setRoundNotice(null);

      // Interrupt any active interviewer speech or in-flight conversational turn immediately
      if (currentAbortControllerRef.current) {
        try { currentAbortControllerRef.current.abort(); } catch {}
        currentAbortControllerRef.current = null;
      }
      if (typeof window !== "undefined") {
        try { (window as unknown as { __veyraStopTTS?: () => void }).__veyraStopTTS?.(); } catch {}
      }
      setIsAiSpeaking(false);
      setIsWelcomePlaying(false);

      const resolvedOptimisticMode =
        targetRound === "previous"
          ? (roundStateRef.current?.previousRound && roundStateRef.current.previousRound !== "screen"
              ? roundStateRef.current.previousRound
              : "avatar")
          : targetRound;

      const resolvedInterviewerSpeaker =
        (interviewerGender || (interviewerName?.toLowerCase().includes("marcus") ? "male" : "female")) === "male"
          ? "Marcus Vance"
          : "Elena Rostova";

      const rs = roundStateRef.current;
      const canOptimisticSwap =
        !rs ||
        (!rs.strictMandatoryOrder &&
          (!Array.isArray(rs.allowedRounds) || rs.allowedRounds.includes(resolvedOptimisticMode)));

      const prevModeSnapshot = activeModeRef.current;
      if (canOptimisticSwap) {
        setActiveMode(resolvedOptimisticMode);
        if (resolvedOptimisticMode === "coding" || resolvedOptimisticMode === "whiteboard") {
          setMobileWorkspaceTab("workspace");
        }
        if (opts?.speakAck) {
          const ackText =
            resolvedOptimisticMode === "coding"
              ? "Sure, let's move to the coding round."
              : resolvedOptimisticMode === "whiteboard"
                ? "Absolutely, let's move to system design."
                : "Sure, let's go back to the technical interview.";
          const ackTurnId = `ack_${mySeq}_${Date.now()}`;
          setTranscript((prev) => [
            ...prev,
            {
              id: ackTurnId,
              role: "interviewer",
              speaker: resolvedInterviewerSpeaker,
              text: ackText,
              timestampSeconds: Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)),
            },
          ]);
          if (voiceTransportMode === "standalone") {
            setSpeechEvent({ turnId: ackTurnId, text: ackText, timestamp: Date.now() });
            setSpeechTextToPlay(ackText);
            setIsAiSpeaking(true);
          }
        }
      }

      try {
        const transitionId = `rt_${mySeq}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const res = await fetch(`/api/interviews/${encodeURIComponent(interviewId)}/round`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            targetRound,
            source: opts?.source || "manual_ui",
            forceNewProblem: Boolean(opts?.forceNewProblem),
            focusArea: opts?.focusArea,
            difficultyOverride: opts?.difficultyOverride,
            transitionId,
            currentCodeState: latestCodeDraftRef.current || undefined,
            currentWhiteboardState: latestWhiteboardRef.current || undefined,
          }),
        });
        if (transitionSeqRef.current !== mySeq) return;
        const data = (await res.json().catch(() => ({}))) as Record<string, any>;
        if (!res.ok || data.ok === false) {
          if (canOptimisticSwap && data.blockedByPolicy) {
            setActiveMode(prevModeSnapshot);
          }
          setRoundNotice({
            kind: "error",
            text: String(data.error || "Unable to switch round or load a challenge right now."),
          });
          return;
        }
        applyAuthoritativeRoundPayload(data);
        setRoundNotice({
          kind: "info",
          text: opts?.forceNewProblem
            ? `New AI ${getRoundDisplayName((data.activeMode || "avatar") as InterviewRoundMode)} Challenge Ready`
            : `Switched to ${getRoundDisplayName((data.activeMode || "avatar") as InterviewRoundMode)}`,
        });
        setTimeout(() => {
          setRoundNotice((cur) => (cur?.kind === "info" ? null : cur));
        }, 2800);
      } catch (err: any) {
        if (err?.name === "AbortError" || transitionSeqRef.current !== mySeq) return;
        setRoundNotice({
          kind: "error",
          text: "Couldn't synchronize round change right now. Please retry.",
        });
      } finally {
        if (transitionSeqRef.current === mySeq) {
          roundSwitchLockRef.current = false;
          setIsSwitchingRound(false);
        }
      }
    },
    [interviewId, applyAuthoritativeRoundPayload, interviewerGender, interviewerName, voiceTransportMode]
  );

  // Sync round metadata cleanly if LiveRoom starts in coding/whiteboard via initialType without problem loaded
  useEffect(() => {
    const needsProblem =
      (activeMode === "coding" && !codingProblem) ||
      (activeMode === "whiteboard" && !systemDesignProblem);
    if (!needsProblem) return;
    if (autoRoundInitRef.current === activeMode) return;
    autoRoundInitRef.current = activeMode;
    setIsSwitchingRound(true);
    fetch(`/api/interviews/${encodeURIComponent(interviewId)}/round`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetRound: activeMode, source: "manual_ui" }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: any) => {
        if (d?.ok) applyAuthoritativeRoundPayload(d);
      })
      .catch(() => {})
      .finally(() => setIsSwitchingRound(false));
  }, [activeMode, codingProblem, systemDesignProblem, interviewId, applyAuthoritativeRoundPayload]);

  // Interviewer Persona is fixed at session setup (no mid-interview role/persona switching)
  const gender: "female" | "male" =
    interviewerGender || (interviewerName?.toLowerCase().includes("marcus") ? "male" : "female");
  const currentInterviewerName = gender === "male" ? "Marcus Vance" : "Elena Rostova";
  const currentInterviewerTitle = gender === "male" ? "Senior Engineering Director" : "VP of Engineering & Principal Technical Architect";

  // Session Connection & Audio Unlocking
  const [isSessionTerminated, setIsSessionTerminated] = useState<boolean>(false);
  useEffect(() => {
    isSessionTerminatedRef.current = isSessionTerminated;
  }, [isSessionTerminated]);
  const sessionStartTimeRef = useRef<number>(Date.now());

  // Media states
  const [isMicActive, setIsMicActive] = useState<boolean>(true);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [isScreenSharing, setIsScreenSharing] = useState<boolean>(false);
  const [mobileWorkspaceTab, setMobileWorkspaceTab] = useState<"workspace" | "avatar">("workspace");
  const candidateVideoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);

  const {
    cameraState,
    isCameraActive: isControllerCameraActive,
    togglePreview: toggleCameraPreviewController,
    attachPreview: attachCameraPreview,
    detachPreview: detachCameraPreview,
    initialize: initializeCamera,
  } = useCameraController();

  useEffect(() => {
    setIsCameraActive(isControllerCameraActive);
  }, [isControllerCameraActive]);

  // Check on mount if camera was pre-authorized in Secure Assessment Preflight or browser
  useEffect(() => {
    if (typeof window !== "undefined") {
      const globalStream = (window as unknown as { __veyraLocalCameraStream?: MediaStream }).__veyraLocalCameraStream;
      if (globalStream && globalStream.active) {
        initializeCamera({ stream: globalStream, enablePreview: true });
      } else if (navigator.permissions?.query) {
        navigator.permissions
          .query({ name: "camera" as PermissionName })
          .then((p) => {
            if (p.state === "granted") {
              initializeCamera({ enablePreview: true }).catch(() => {});
            }
          })
          .catch(() => {});
      }
    }
  }, [initializeCamera]);

  // Real microphone permission state: "PROMPT" | "GRANTED" | "DENIED" | "UNSUPPORTED"
  const [micPermissionState, setMicPermissionState] = useState<"PROMPT" | "GRANTED" | "DENIED" | "UNSUPPORTED">("PROMPT");
  const [micChecking, setMicChecking] = useState<boolean>(false);

  useEffect(() => {
    let isSubscribed = true;
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((permissionStatus) => {
          if (!isSubscribed) return;
          if (permissionStatus.state === "granted") setMicPermissionState("GRANTED");
          else if (permissionStatus.state === "denied") setMicPermissionState("DENIED");
          else setMicPermissionState("PROMPT");

          permissionStatus.onchange = () => {
            if (!isSubscribed) return;
            if (permissionStatus.state === "granted") setMicPermissionState("GRANTED");
            else if (permissionStatus.state === "denied") setMicPermissionState("DENIED");
            else setMicPermissionState("PROMPT");
          };
        })
        .catch(() => {
          if (isSubscribed) setMicPermissionState("PROMPT");
        });
    }

    return () => {
      isSubscribed = false;
    };
  }, []);

  const requestMicPermission = async () => {
    setMicChecking(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermissionState("GRANTED");
      setIsMicActive(true);
    } catch (err: any) {
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        setMicPermissionState("DENIED");
      } else {
        setMicPermissionState("UNSUPPORTED");
      }
    } finally {
      setMicChecking(false);
    }
  };

  const toggleCameraPreview = async () => {
    await toggleCameraPreviewController();
  };

  // Avatar & Behavior states
  const [behaviorState, setBehaviorState] = useState<BehaviorState>("INTRODUCING");
  const [emotion, setEmotion] = useState<Emotion>("warm");
  const [gaze, setGaze] = useState<GazeTarget>("CANDIDATE");
  const [gesture, setGesture] = useState<GestureType>("open_hand");
  const [audioAnalyser, setAudioAnalyser] = useState<AnalyserNode | null>(null);

  // Speech & Dialog states
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false);
  const [isWelcomePlaying, setIsWelcomePlaying] = useState<boolean>(false);
  const [speechTextToPlay, setSpeechTextToPlay] = useState<string | null>(null);
  const [speechEvent, setSpeechEvent] = useState<SpeechEvent | null>(null);
  const activeTurnIdRef = useRef<string | null>(null);
  const currentAbortControllerRef = useRef<AbortController | null>(null);
  const turnRecoveryTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [textInput, setTextInput] = useState<string>("");
  const [isProcessingTurn, setIsProcessingTurn] = useState<boolean>(false);

  // End Interview Confirmation Modal
  const [showEndModal, setShowEndModal] = useState<boolean>(false);
  const [isEnding, setIsEnding] = useState<boolean>(false);
  const [isQuestionCardCollapsed, setIsQuestionCardCollapsed] = useState<boolean>(false);

  // Settings & Controls Drawer
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState<boolean>(false);

  // Authoritative 15-state interview lifecycle state
  const [authoritativeState, setAuthoritativeState] = useState<AuthoritativeInterviewState>("INITIALIZING");

  // Keyboard shortcut to toggle Developer Diagnostics (Ctrl+Shift+D)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "D" || e.key === "d")) {
        e.preventDefault();
        setIsDiagnosticsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Candidate PIP Corner Positioning & Minimization
  const [isPipMinimized, setIsPipMinimized] = useState<boolean>(false);
  const [pipPosition, setPipPosition] = useState<"top-right" | "top-left" | "bottom-right" | "bottom-left">("top-right");

  const cyclePipPosition = () => {
    setPipPosition((prev) => {
      if (prev === "top-right") return "top-left";
      if (prev === "top-left") return "bottom-left";
      if (prev === "bottom-left") return "bottom-right";
      return "top-right";
    });
  };

  const lastCandidateAnswerRef = useRef<string | null>(null);
  const textInputStartTimeRef = useRef<number>(0);
  const maxBulkDeltaRef = useRef<number>(0);
  const accessibilityToolActiveRef = useRef<boolean>(false);
  const wasPastedRef = useRef<boolean>(false);

  const [resolvedIntegrityMode, setResolvedIntegrityMode] = useState<AssessmentIntegrityMode>(() =>
    resolveIntegrityModeConfig({ integrityMode, policyTier }).mode
  );
  const integrityModeConfig = React.useMemo(
    () => resolveIntegrityModeConfig({ integrityMode: resolvedIntegrityMode, policyTier }),
    [resolvedIntegrityMode, policyTier]
  );

  // Answer Delivery Mode: "voice_first" | "allow_text"
  const [answerMode, setAnswerMode] = useState<"voice_first" | "allow_text">("voice_first");

  // Effective Policy Rules
  const policyRules = React.useMemo(
    () => AssessmentPolicyService.getRules(policyTier),
    [policyTier]
  );
  const [phoneDetectedModalOpen, setPhoneDetectedModalOpen] = useState<boolean>(false);

  // Realtime Direct Paste Integrity Detection
  const [pasteIntegrityWarning, setPasteIntegrityWarning] = useState<{
    detected: boolean;
    charCount: number;
    wordCount: number;
    timestamp: number;
    blocked?: boolean;
  } | null>(null);

  const [integrityViolationsCount, setIntegrityViolationsCount] = useState<number>(0);

  // Secure Assessment Event Logging
  const logIntegrityEvent = useCallback(
    async (
      eventType: string,
      contextMsg: string,
      durationMs: number = 0,
      severity?: string,
      details?: Record<string, any>
    ) => {
      if (eventType !== "HEARTBEAT" && eventType !== "FULLSCREEN_ENTER") {
        setIntegrityViolationsCount((c) => c + 1);
      }
      try {
        const res = await fetch(`/api/interviews/${interviewId}/integrity-event`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType,
            context: contextMsg,
            durationMs,
            timestamp: Date.now(),
            sessionId,
            severity,
            details,
          }),
        });
        const data = await res.json();
        if (data?.concurrentSession) {
          setConcurrentSessionDetected(true);
        }
      } catch (e) {
        console.warn("[LiveRoom] Integrity event logging warning:", e);
      }
    },
    [interviewId, sessionId]
  );

  // Periodic session heartbeat (every 60s when visible) to ensure continuous presence & detect concurrent sessions
  useEffect(() => {
    if (!hasStartedSession || isSessionTerminated) return;
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      logIntegrityEvent("HEARTBEAT", "Active assessment heartbeat");
    }, 60000);
    return () => clearInterval(interval);
  }, [hasStartedSession, isSessionTerminated, logIntegrityEvent]);

  // Fullscreen State Listener with Guarded Exit Classification (Section 7)
  useEffect(() => {
    const handleFullscreenChange = () => {
      const currentFs = document.fullscreenElement;
      const root = fullscreenRootRef.current || document.documentElement;
      const isExpectedRoot = Boolean(
        currentFs && (currentFs === root || currentFs === document.documentElement)
      );

      if (isExpectedRoot) {
        setIsFullscreenActive(true);
        wasFullscreenRef.current = true;
        fullscreenConfirmedRef.current = true;
        setFullscreenExitedWarning(false);
        return;
      }

      // Fullscreen is currently null / inactive
      setIsFullscreenActive(false);

      // Section 7 Guard:
      // An exit event is eligible for integrity classification ONLY when:
      // 1. The fullscreen request has successfully completed previously (fullscreenConfirmedRef.current).
      // 2. The correct examination root was previously fullscreen (wasFullscreenRef.current).
      // 3. The assessment has entered its active monitoring state (assessmentState === "ACTIVE_INTERVIEW").
      // 4. The application did not intentionally initiate the exit (!isIntentionalExitRef.current).
      // 5. The session has started and is not terminated.
      const isEligibleExit =
        fullscreenConfirmedRef.current &&
        wasFullscreenRef.current &&
        assessmentStateRef.current === "ACTIVE_INTERVIEW" &&
        hasStartedSessionRef.current &&
        !isIntentionalExitRef.current &&
        !isSessionTerminatedRef.current;

      if (isEligibleExit) {
        wasFullscreenRef.current = false;
        setFullscreenExitedWarning(true);
        // Pause speech to prevent interview progress while candidate is outside fullscreen
        setIsAiSpeaking(false);
        logIntegrityEvent(
          "FULLSCREEN_EXIT",
          "Candidate exited browser fullscreen mode during active assessment",
          0,
          "LOW"
        );
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, [logIntegrityEvent]);

  // Tab Visibility Change Listener
  const tabHiddenTimeRef = useRef<number | null>(null);
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!hasStartedSession || isSessionTerminated) return;
      if (document.hidden) {
        tabHiddenTimeRef.current = Date.now();
        logIntegrityEvent("TAB_HIDDEN", "Candidate switched away from assessment tab");
      } else {
        const durationAway = tabHiddenTimeRef.current ? Date.now() - tabHiddenTimeRef.current : 0;
        tabHiddenTimeRef.current = null;
        logIntegrityEvent("TAB_VISIBLE", "Candidate returned to assessment tab", durationAway);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [hasStartedSession, isSessionTerminated, logIntegrityEvent]);

  // Window Focus / Blur Listener
  useEffect(() => {
    const handleWindowBlur = () => {
      if (hasStartedSession && !isSessionTerminated) {
        logIntegrityEvent("WINDOW_BLUR", "Browser window lost focus");
      }
    };
    const handleWindowFocus = () => {
      if (hasStartedSession && !isSessionTerminated) {
        logIntegrityEvent("WINDOW_FOCUS", "Browser window regained focus");
      }
    };

    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    return () => {
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
    };
  }, [hasStartedSession, isSessionTerminated, logIntegrityEvent]);

  // Prevent Accidental Page Close / Reload
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasStartedSession && !isSessionTerminated) {
        e.preventDefault();
        e.returnValue = "Assessment in progress. Exiting will be recorded in your integrity audit.";
        logIntegrityEvent("RELOAD_DETECTED", "Candidate triggered page navigation or reload");
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasStartedSession, isSessionTerminated, logIntegrityEvent]);

  // Explicit Assessment Start Transaction (Sole trigger for starting assessment)
  const handleExecuteStart = async (
    consents: AssessmentConsentState = {
      identityCertified: true,
      rulesAcknowledged: true,
      cameraConsent: false,
    },
    mode: "CONTROLLED" | "PROCTORED" | "HIGH_ASSURANCE" = "CONTROLLED"
  ) => {
    if (startLockRef.current || isStartingAssessment || hasStartedSession) return;
    startLockRef.current = true;
    setIsStartingAssessment(true);
    setStartError(null);

    // 1. Request fullscreen ONLY when integrity mode enforces fullscreen lock
    const root = fullscreenRootRef.current || document.documentElement;
    let fullscreenBlockedReason: string | null = null;
    try {
      if (integrityModeConfig.requireFullscreenIfSupported && typeof document !== "undefined" && !document.fullscreenElement) {
        const fsTarget =
          typeof root?.requestFullscreen === "function"
            ? root
            : typeof document.documentElement?.requestFullscreen === "function"
            ? document.documentElement
            : null;
        if (fsTarget) {
          const fsResult = await Promise.race([
            fsTarget.requestFullscreen().then(() => "GRANTED" as const),
            new Promise<"TIMEOUT">((resolve) => setTimeout(() => resolve("TIMEOUT"), 1500)),
          ]);
          if (fsResult === "TIMEOUT") {
            fullscreenBlockedReason = "Fullscreen request did not settle within 1.5s";
          }
        } else {
          fullscreenBlockedReason = "Fullscreen API unavailable in browser context";
        }
      }
    } catch (fsErr: any) {
      fullscreenBlockedReason = fsErr?.message || "Fullscreen request rejected";
    }

    // Record fullscreen confirmation or graceful accommodation fallback
    if (document.fullscreenElement) {
      fullscreenConfirmedRef.current = true;
      wasFullscreenRef.current = true;
      setIsFullscreenActive(true);
      logIntegrityEvent("FULLSCREEN_ENTER", "Candidate initiated fullscreen secure assessment mode");
    } else if (fullscreenBlockedReason) {
      console.warn("[LiveRoom] Proceeding with browser-fallback integrity telemetry:", fullscreenBlockedReason);
      logIntegrityEvent("FULLSCREEN_UNAVAILABLE", fullscreenBlockedReason);
    }

    try {
      setAssessmentState("INITIALIZING_INTERVIEW");

      // Call backend start transaction with idempotency key
      const startOpId = `start_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      const res = await fetch(`/api/interviews/${interviewId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startOperationId: startOpId,
          mode,
          consents,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to initialize examination session");
      }

      // Resume WebAudio context on candidate click gesture ONLY when voice auto-connects
      if (integrityModeConfig.autoConnectVoice && activeMode !== "ai_collaboration") {
        playWebAudioChime();
        try {
          (window as unknown as { __veyraResumeAudio?: () => Promise<void> }).__veyraResumeAudio?.();
        } catch {}
      }

      const questionTextToUse =
        data.questionText ||
        initialQuestion ||
        generatePersonalizedGreeting({
          candidateName,
          role: roleTitle,
          interviewType,
          interviewerName: currentInterviewerName,
          sessionSalt: interviewId,
        }).greeting;
      const questionIdToUse = data.questionId || "init";
      if (data.questionId) {
        activeQuestionIdRef.current = String(data.questionId);
      }
      if (data.integrityMode) {
        setResolvedIntegrityMode(resolveIntegrityModeConfig({ integrityMode: data.integrityMode }).mode);
      }
      if (consents?.accommodationRequested) {
        accessibilityToolActiveRef.current = true;
      }

      // Seed exactly one initial question into transcript
      setTranscript((prev) =>
        prev.some((t) => t.id === questionIdToUse || t.text.trim() === questionTextToUse.trim())
          ? prev
          : [
              {
                id: questionIdToUse,
                role: "interviewer",
                speaker: currentInterviewerName,
                text: questionTextToUse,
                timestampSeconds: 0,
              },
            ]
      );

      sessionStartTimeRef.current = data.startedAt ? new Date(data.startedAt).getTime() : Date.now();
      setIsSecureMode(true);
      setProctoringConsent(Boolean(consents.cameraConsent));
      setShowSecureModal(false);
      setHasStartedSession(true);
      trackAnalyticsEvent("interview_started", { mode: mode.toLowerCase() }, "session_started");

      // Prevent duplicate greeting playback; suppress speech auto-start in Human-AI Collaboration / AI Studio
      if (!greetingSpokenForSessionRef.current && integrityModeConfig.autoConnectVoice && activeMode !== "ai_collaboration") {
        greetingSpokenForSessionRef.current = true;
        const initTurnId = `init_${Date.now()}`;
        activeTurnIdRef.current = initTurnId;
        setIsWelcomePlaying(true);
        setBehaviorState("INTRODUCING");
        setEmotion("warm");
        setGaze("CANDIDATE");

        setSpeechEvent({
          turnId: initTurnId,
          text: questionTextToUse,
          timestamp: Date.now(),
        });
        setSpeechTextToPlay(questionTextToUse);
      }

      // Transition to ACTIVE_INTERVIEW
      setAssessmentState("ACTIVE_INTERVIEW");
    } catch (err: any) {
      console.error("[LiveRoom] Start assessment failed:", err);
      setStartError(err.message || "Failed to initialize examination room. Please check your connection and try again.");
      setAssessmentState("POLICY_REVIEW");
    } finally {
      setIsStartingAssessment(false);
      startLockRef.current = false;
    }
  };

  const handleReenterFullscreen = async () => {
    try {
      const root = fullscreenRootRef.current || document.documentElement;
      if (root && root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      setFullscreenExitedWarning(false);
      wasFullscreenRef.current = true;
      logIntegrityEvent("FULLSCREEN_ENTER", "Candidate resumed browser fullscreen mode");
    } catch (e: any) {
      console.warn("[LiveRoom] Fullscreen re-entry rejected:", e.message);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const pastedData = e.clipboardData.getData("text") || "";
    const words = pastedData.trim() ? pastedData.trim().split(/\s+/).length : 0;
    const chars = pastedData.trim().length;

    if (policyRules.pastePolicy === "STRICT") {
      e.preventDefault();
      setPasteIntegrityWarning({
        detected: true,
        charCount: chars,
        wordCount: words,
        timestamp: Date.now(),
        blocked: true,
      });
      logIntegrityEvent(
        "CHAT_PASTE_BLOCKED",
        `Paste blocked under Strict Assessment Policy: ${words} words (${chars} chars) prevented`,
        0,
        "HIGH",
        { words, chars }
      );
      return;
    }

    wasPastedRef.current = true;
    if (chars > 15) {
      setPasteIntegrityWarning({
        detected: true,
        charCount: chars,
        wordCount: words,
        timestamp: Date.now(),
        blocked: false,
      });
      logIntegrityEvent(
        "CHAT_PASTE_LOGGED",
        `Pasted ${words} words (${chars} chars) into answer field under supervision`,
        0,
        words > 40 ? "MEDIUM" : "LOW",
        { words, chars }
      );
      console.warn(`[Integrity Audit] Clipboard paste detected: ${chars} chars, ${words} words`);
    }
  };

  // Transcript state
  const [isTranscriptOpen, setIsTranscriptOpen] = useState<boolean>(false);
  const [transcript, setTranscript] = useState<TranscriptItem[]>(
    initialTranscript && initialTranscript.length > 0 ? initialTranscript : []
  );

  // Human Takeover state
  const [isHumanInControl, setIsHumanInControl] = useState<boolean>(false);

  // Audio Replay Ref
  const triggerReplayRef = useRef<(() => void) | null>(null);

  // 1. Candidate Camera Stream: Synchronized with unified CameraController
  useEffect(() => {
    if (isCameraActive && candidateVideoRef.current) {
      attachCameraPreview(candidateVideoRef.current);
    } else if (!isCameraActive && candidateVideoRef.current) {
      candidateVideoRef.current.srcObject = null;
    }
  }, [isCameraActive, attachCameraPreview]);

  // Overall component unmount cleanup: safely detach video element references.
  // Note: Shared camera tracks remain managed by CameraController.stopAll()
  useEffect(() => {
    return () => {
      if (candidateVideoRef.current) {
        candidateVideoRef.current.srcObject = null;
      }
      if (screenVideoRef.current && screenVideoRef.current.srcObject) {
        const s = screenVideoRef.current.srcObject as MediaStream;
        s.getTracks().forEach((t) => t.stop());
        screenVideoRef.current.srcObject = null;
      }
    };
  }, []);

  // 2. Screen Sharing (strictly video-only: never capture system/tab playback audio into assessment)
  const toggleScreenShare = async () => {
    if (!isScreenSharing) {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        // Defense-in-depth: strip any system audio tracks if a browser grants audio anyway
        for (const audioTrack of stream.getAudioTracks()) {
          try { audioTrack.stop(); } catch {}
          try { stream.removeTrack(audioTrack); } catch {}
        }
        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = stream;
        }
        setIsScreenSharing(true);
        setActiveMode("screen");
        logIntegrityEvent("SCREEN_SHARE_STARTED", "Consented screen-share started cleanly.", 0, "LOW");
        stream.getVideoTracks()[0].onended = () => {
          setIsScreenSharing(false);
          setActiveMode("avatar");
          if (hasStartedSession && !isSessionTerminated && !isEnding) {
            logIntegrityEvent(
              "SCREEN_SHARE_INTERRUPTED",
              "Consented screen-share ended during an active assessment session.",
              0,
              "MEDIUM"
            );
          }
        };
      } catch {
        setIsScreenSharing(false);
      }
    } else {
      if (screenVideoRef.current && screenVideoRef.current.srcObject) {
        const s = screenVideoRef.current.srcObject as MediaStream;
        s.getTracks().forEach(t => t.stop());
      }
      setIsScreenSharing(false);
      setActiveMode("avatar");
    }
  };

  // Formal 12-State Realtime Conversation State Machine
  const [conversationState, setConversationState] = useState<
    | "INITIALIZING"
    | "READY"
    | "ASKING_QUESTION"
    | "WAITING_FOR_CANDIDATE"
    | "RECORDING_RESPONSE"
    | "PROCESSING_TRANSCRIPT"
    | "GENERATING_FOLLOW_UP"
    | "SPEAKING_RESPONSE"
    | "PAUSED"
    | "RECOVERING_CONNECTION"
    | "COMPLETED"
    | "FAILED"
  >("INITIALIZING");

  const [isInterviewPaused, setIsInterviewPaused] = useState<boolean>(false);
  const [pausedDurationMs, setPausedDurationMs] = useState<number>(0);
  const lastPauseStartTimeRef = useRef<number>(0);
  const activeQuestionIdRef = useRef<string>("q_initial");

  // Realtime Conversation Pipeline State (kept synchronized for UI and backwards compatibility)
  const [pipelineState, setPipelineState] = useState<
    "WAITING_FOR_CANDIDATE" | "CANDIDATE_SPEAKING" | "UNDERSTANDING" | "RESPONDING" | "TTS_PLAYING" | "INTERRUPTED"
  >("WAITING_FOR_CANDIDATE");

  // Realtime Recording & VAD States
  const [recordingState, setRecordingState] = useState<MicrophoneRecordingState>("IDLE");
  const [livePartialTranscript, setLivePartialTranscript] = useState<string>("");
  const [micAudioEnergy, setMicAudioEnergy] = useState<number>(0);
  const finishAnswerRef = useRef<(() => void) | null>(null);

  // Keep authoritativeState and avatar behaviorState strictly synchronized
  useEffect(() => {
    let nextState: AuthoritativeInterviewState = "INITIALIZING";

    if (isSessionTerminated || isEnding || assessmentState === "COMPLETED") {
      nextState = "COMPLETED";
    } else if (isInterviewPaused) {
      nextState = "PAUSED";
    } else if (!hasStartedSession) {
      nextState = "INITIALIZING";
    } else if (isProcessingTurn) {
      nextState = "PROCESSING_RESPONSE";
    } else if (isAiSpeaking) {
      nextState = "INTERVIEWER_SPEAKING";
    } else if (recordingState === "RECORDING" || recordingState === "SPEECH_DETECTED") {
      nextState = "CANDIDATE_SPEAKING";
    } else if (recordingState === "TRANSCRIBING") {
      nextState = "TRANSCRIBING";
    } else if (recordingState === "FINALIZING_TRANSCRIPT" || recordingState === "SPEECH_END_DETECTED") {
      nextState = "FINALIZING";
    } else if (recordingState === "ERROR") {
      nextState = "ERROR";
    } else {
      nextState = "WAITING_FOR_CANDIDATE";
    }

    setAuthoritativeState(nextState);

    // Synchronize avatar behavior state so Elena's badge never gets stuck
    switch (nextState) {
      case "INTERVIEWER_SPEAKING":
        setBehaviorState(isWelcomePlaying ? "INTRODUCING" : "QUESTIONING");
        break;
      case "WAITING_FOR_CANDIDATE":
      case "CANDIDATE_SPEAKING":
      case "TRANSCRIBING":
        setBehaviorState("LISTENING");
        break;
      case "FINALIZING":
      case "PROCESSING_RESPONSE":
        setBehaviorState("THINKING");
        break;
      case "PAUSED":
      case "INITIALIZING":
        setBehaviorState("WAITING");
        break;
      case "COMPLETED":
        setBehaviorState("CLOSING");
        break;
      default:
        setBehaviorState("LISTENING");
        break;
    }
  }, [
    hasStartedSession,
    isSessionTerminated,
    isEnding,
    assessmentState,
    isInterviewPaused,
    isProcessingTurn,
    isAiSpeaking,
    isWelcomePlaying,
    recordingState,
  ]);

  // Silence Inactivity Nudge (never fabricates candidate responses or advances question count)
  const silencePromptSentForTurnRef = useRef<string | null>(null);
  useEffect(() => {
    const isWaitingCalmly =
      hasStartedSession &&
      !isSessionTerminated &&
      !isEnding &&
      !isInterviewPaused &&
      !isProcessingTurn &&
      !isAiSpeaking &&
      !isWelcomePlaying &&
      authoritativeState === "WAITING_FOR_CANDIDATE" &&
      recordingState !== "RECORDING" &&
      recordingState !== "TRANSCRIBING";

    if (!isWaitingCalmly) return;

    const currentTurnAnchor = `${activeQuestionIdRef.current}:${transcript.length}`;
    if (silencePromptSentForTurnRef.current === currentTurnAnchor) return;

    const timer = setTimeout(() => {
      silencePromptSentForTurnRef.current = currentTurnAnchor;
      const gentleNudge = "Take your time. Let me know when you're ready.";
      setTranscript((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "interviewer" && last.text === gentleNudge) return prev;
        return [
          ...prev,
          {
            id: `silence_nudge_${Date.now()}`,
            role: "interviewer",
            speaker: currentInterviewerName,
            text: gentleNudge,
            timestampSeconds: Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)),
          },
        ];
      });
      if (voiceTransportMode !== "managed_agent") {
        setSpeechEvent({
          turnId: `nudge_${Date.now()}`,
          text: gentleNudge,
          timestamp: Date.now(),
        });
        setSpeechTextToPlay(gentleNudge);
      }
    }, 25000);

    return () => clearTimeout(timer);
  }, [
    hasStartedSession,
    isSessionTerminated,
    isEnding,
    isInterviewPaused,
    isProcessingTurn,
    isAiSpeaking,
    isWelcomePlaying,
    authoritativeState,
    recordingState,
    transcript.length,
    currentInterviewerName,
    voiceTransportMode,
  ]);

  const handleCandidateSpeechReset = useCallback(() => {
    setConversationState("WAITING_FOR_CANDIDATE");
    setPipelineState("WAITING_FOR_CANDIDATE");
    setLivePartialTranscript("");
  }, []);

  const togglePauseInterview = useCallback(() => {
    setIsInterviewPaused((prev) => {
      const next = !prev;
      if (next) {
        lastPauseStartTimeRef.current = Date.now();
        if (typeof window !== "undefined") {
          const w = window as any;
          w.__veyraStopTTS?.();
        }
        setIsAiSpeaking(false);
        setConversationState("PAUSED");
      } else {
        if (lastPauseStartTimeRef.current > 0) {
          const pausedDelta = Date.now() - lastPauseStartTimeRef.current;
          setPausedDurationMs((p) => p + pausedDelta);
          lastPauseStartTimeRef.current = 0;
        }
        setConversationState("WAITING_FOR_CANDIDATE");
        setPipelineState("WAITING_FOR_CANDIDATE");
      }
      return next;
    });
  }, []);

  // Handle Interview Timer Expiry Gracefully
  const handleTimeExpired = useCallback(() => {
    console.log("[LiveRoom] Interview duration expired. Prompting wrap-up.");
    const wrapupTurnId = `expired_${Date.now()}`;
    const wrapupText = "Our scheduled interview time is up. Please wrap up any final thoughts, or click End Interview when you are ready to view your evaluation report.";
    setTranscript(prev => [
      ...prev,
      {
        id: wrapupTurnId,
        role: "interviewer",
        speaker: currentInterviewerName,
        text: wrapupText,
        timestampSeconds: Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)),
      },
    ]);
    setSpeechEvent({
      turnId: wrapupTurnId,
      text: wrapupText,
      timestamp: Date.now(),
    });
    setSpeechTextToPlay(wrapupText);
    setIsAiSpeaking(true);
    setConversationState("ASKING_QUESTION");
    setBehaviorState("QUESTIONING");
  }, [currentInterviewerName]);

  // 4. Process Candidate Answer & Invoke Turn API
  const handleCandidateAnswer = useCallback(
    async (
      answerText: string,
      extraContext?: {
        codeState?: { code?: string; testResults?: string; language?: string; hasErrors?: boolean };
        whiteboardState?: { nodes?: any[]; edges?: any[] };
        pasteIntegrity?: { detected: boolean; charCount: number; wordCount: number; timestamp: number };
      }
    ) => {
      const trimmed = answerText.trim();
      // 1. Never submit empty, terminated, or concurrently processing turns
      if (!trimmed || isProcessingTurn || isSessionTerminated || isEnding) {
        handleCandidateSpeechReset();
        return;
      }

      // 2. Candidate response window is inactive if session is paused
      if (isInterviewPaused) {
        console.warn("[LiveRoom] Candidate answer rejected while session is paused:", trimmed);
        handleCandidateSpeechReset();
        return;
      }

      // 3. Acoustic Echo Suppression: reject candidate answer if it echoes interviewer question while AI is speaking
      if (isAiSpeaking) {
        const currentActiveQuestion = speechTextToPlay || speechEvent?.text || initialQuestion || "";
        if (AudioIsolationService.isAcousticEcho(trimmed, [currentActiveQuestion, initialQuestion])) {
          console.warn("[LiveRoom] Candidate answer rejected as acoustic echo bleed:", trimmed);
          handleCandidateSpeechReset();
          return;
        }
      }

      // If AI was speaking, halt speech immediately
      if (isAiSpeaking) {
        if (typeof window !== "undefined") {
          const w = window as any;
          w.__veyraStopTTS?.();
        }
        setIsAiSpeaking(false);
        setIsWelcomePlaying(false);
      }

      // Prevent duplicate turn submission unless carrying updated workspace artifacts
      if (!extraContext?.codeState && !extraContext?.whiteboardState && lastCandidateAnswerRef.current === trimmed) {
        console.log("[LiveRoom] Ignored duplicate candidate answer:", trimmed);
        handleCandidateSpeechReset();
        return;
      }
      lastCandidateAnswerRef.current = trimmed;
      setLivePartialTranscript("");

      // Sub-millisecond deterministic round-switch fast-path (avoids slow full-LLM /turn block)
      const detectedSwitch = detectNaturalLanguageRoundSwitch(
        trimmed,
        activeModeRef.current,
        roundStateRef.current?.previousRound || null
      );
      if (detectedSwitch && detectedSwitch.targetRound) {
        const fastSec = Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000));
        setTranscript((prev) => [
          ...prev,
          {
            id: String(Date.now()),
            role: "candidate",
            speaker: "Candidate",
            text: trimmed,
            timestampSeconds: fastSec,
          },
        ]);
        setTextInput("");
        handleCandidateSpeechReset();
        void handleRoundTransition(detectedSwitch.targetRound, {
          forceNewProblem: detectedSwitch.forceNewProblem,
          focusArea: detectedSwitch.focusArea,
          difficultyOverride: detectedSwitch.difficultyOverride,
          source: "voice_turn",
          speakAck: true,
        });
        return;
      }

      // Audit response for LLM copying or rapid/bulk insertion (no global OS tracking or clipboard scraping)
      const typingDuration = textInputStartTimeRef.current > 0 ? Date.now() - textInputStartTimeRef.current : 0;
      const bulkInsertionDelta = maxBulkDeltaRef.current;
      maxBulkDeltaRef.current = 0;
      const integrityAudit = AiIntegrityAuditor.auditResponse(trimmed, typingDuration, wasPastedRef.current);
      wasPastedRef.current = false;
      textInputStartTimeRef.current = 0;

      const currentPasteWarning = extraContext?.pasteIntegrity || (integrityAudit.flagged ? {
        detected: true,
        charCount: integrityAudit.metrics.charCount,
        wordCount: integrityAudit.metrics.wordCount,
        timestamp: Date.now(),
      } : undefined);
      setPasteIntegrityWarning(null);

      // Abort any in-flight turn fetch to prevent stale responses
      if (currentAbortControllerRef.current) {
        currentAbortControllerRef.current.abort();
        currentAbortControllerRef.current = null;
      }
      if (turnRecoveryTimerRef.current) {
        clearTimeout(turnRecoveryTimerRef.current);
        turnRecoveryTimerRef.current = null;
      }

      const turnId = `turn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      activeTurnIdRef.current = turnId;

      const controller = new AbortController();
      currentAbortControllerRef.current = controller;

      setIsProcessingTurn(true);
      setConversationState("PROCESSING_TRANSCRIPT");
      setPipelineState("UNDERSTANDING");
      setBehaviorState("THINKING");
      setEmotion("thoughtful");
      setGaze("UP_THINKING");

      // Auto-recovery timeout in case network stalls (15s)
      turnRecoveryTimerRef.current = setTimeout(() => {
        if (activeTurnIdRef.current === turnId) {
          setIsProcessingTurn(false);
          setConversationState("WAITING_FOR_CANDIDATE");
          setPipelineState("WAITING_FOR_CANDIDATE");
        }
      }, 15000);

      // Compute REAL elapsed seconds since session start
      const realElapsedSeconds = Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000));

      // Add candidate turn to transcript
      const candidateTurn: TranscriptItem = {
        id: String(Date.now()),
        role: "candidate",
        speaker: "Candidate",
        text: trimmed,
        timestampSeconds: realElapsedSeconds,
      };
      setTranscript(prev => [...prev, candidateTurn]);
      setTextInput("");

      try {
        const res = await fetch(`/api/interviews/${interviewId}/turn`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            candidateAnswer: trimmed,
            elapsedSeconds: realElapsedSeconds,
            codeState:
              extraContext?.codeState ||
              (latestCodeDraftRef.current
                ? {
                    problemId: latestCodeDraftRef.current.problemId,
                    language: latestCodeDraftRef.current.language,
                    code: latestCodeDraftRef.current.code,
                    lastRunSummary: latestCodeDraftRef.current.lastRunSummary,
                    compilerError: latestCodeDraftRef.current.compilerError,
                    passedCount: latestCodeDraftRef.current.passedCount,
                    totalCount: latestCodeDraftRef.current.totalCount,
                    exitCode: latestCodeDraftRef.current.exitCode,
                  }
                : undefined),
            whiteboardState: extraContext?.whiteboardState || latestWhiteboardRef.current || undefined,
            interviewerGender: gender,
            interviewerName: currentInterviewerName,
            pasteIntegrity: currentPasteWarning,
            integritySignals: {
              pasteDetected: Boolean(currentPasteWarning?.detected),
              bulkInsertionDelta,
              editingDurationMs: typingDuration,
              inputMethod: answerMode === "allow_text" ? "text" : "voice",
              accessibilityToolActive: accessibilityToolActiveRef.current,
            },
            questionId: activeQuestionIdRef.current,
            turnId,
          }),
        });

        // If turn was superseded while fetch was in flight, discard response
        if (activeTurnIdRef.current !== turnId) {
          console.log("[LiveRoom] Dropping response for superseded turn:", turnId);
          return;
        }

        if (!res.ok) {
          const errPayload = await res.json().catch(() => ({}));
          if (errPayload?.activeQuestionId) {
            activeQuestionIdRef.current = String(errPayload.activeQuestionId);
          }
          throw new Error(errPayload?.error || "Failed to evaluate turn");
        }

        const data: InterviewTurnResponse & Record<string, any> = await res.json();
        if (data.activeQuestionId) {
          activeQuestionIdRef.current = String(data.activeQuestionId);
        }

        // Check again after JSON parsing
        if (activeTurnIdRef.current !== turnId) return;

        // Apply any backend-initiated round switch from voice or chat command
        if (data.roundState || data.shouldSwitchMode || data.codingProblem || data.systemDesignProblem) {
          applyAuthoritativeRoundPayload(data);
        }

        // Anti-JSON & Anti-ID Guard for Spoken Question
        let cleanSpokenText = sanitizeInterviewerSpokenText(data.question);
        if (cleanSpokenText.startsWith("{") || cleanSpokenText.includes('"intent":')) {
          console.warn("[LiveRoom] Intercepted raw JSON in turn response, extracting text:", cleanSpokenText);
          try {
            const parsed = JSON.parse(cleanSpokenText);
            cleanSpokenText = parsed.spokenResponse || parsed.speech || parsed.question || "Let's continue with our technical discussion.";
          } catch {
            cleanSpokenText = cleanSpokenText.replace(/\{[\s\S]*\}/g, "").replace(/[{}"]/g, "").trim();
          }
        }

        // Apply Interviewer Behavior
        setBehaviorState(data.behavior.state);
        setEmotion(data.behavior.emotion);
        setGaze(data.behavior.gaze);
        setGesture(data.behavior.gesture);

        // Queue speech; speaking state activates when actual playback starts
        setConversationState("ASKING_QUESTION");
        setPipelineState("RESPONDING");
        setIsAiSpeaking(true);
        setSpeechEvent({
          turnId,
          text: cleanSpokenText,
          timestamp: Date.now(),
        });
        setSpeechTextToPlay(cleanSpokenText);

        // Add to transcript
        setTranscript(prev => [
          ...prev,
          {
            id: String(Date.now() + 1),
            role: "interviewer",
            speaker: data.speaker || currentInterviewerName,
            text: cleanSpokenText,
            timestampSeconds: realElapsedSeconds + 1,
          },
        ]);
      } catch (err: any) {
        if (controller.signal.aborted || activeTurnIdRef.current !== turnId) {
          console.log("[LiveRoom] Turn aborted or superseded; skipping error state");
          return;
        }
        console.error("[LiveRoom] Turn processing error:", err);
        // Preserve typed input so candidate does not lose their response on network issue
        setTextInput(trimmed);
        setBehaviorState("LISTENING");
        setEmotion("thoughtful");
        setPipelineState("WAITING_FOR_CANDIDATE");
        const fallbackText =
          gender === "male"
            ? "I didn't quite catch all of that. Could you clarify your approach or walk me through the key details?"
            : "I wasn't able to catch all of that. Could you please elaborate on your thought or architectural design?";
        setSpeechEvent({
          turnId: `err_${Date.now()}`,
          text: fallbackText,
          timestamp: Date.now(),
        });
        setSpeechTextToPlay(fallbackText);
      } finally {
        if (activeTurnIdRef.current === turnId) {
          if (turnRecoveryTimerRef.current) {
            clearTimeout(turnRecoveryTimerRef.current);
            turnRecoveryTimerRef.current = null;
          }
          setIsProcessingTurn(false);
        }
      }
    },
    [interviewId, isProcessingTurn, isSessionTerminated, isEnding, isInterviewPaused, isAiSpeaking, gender, currentInterviewerName]
  );

  // Stop all local media tracks (camera, screen, mic, Cartesia TTS/STT)
  const stopAllMediaTracks = () => {
    try {
      CameraController.getInstance().stopAll();
      if (candidateVideoRef.current && candidateVideoRef.current.srcObject) {
        const stream = candidateVideoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => {
          try { track.stop(); } catch {}
        });
        candidateVideoRef.current.srcObject = null;
      }
      if (screenVideoRef.current && screenVideoRef.current.srcObject) {
        const stream = screenVideoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => {
          try { track.stop(); } catch {}
        });
        screenVideoRef.current.srcObject = null;
      }
      if (typeof window !== "undefined") {
        const w = window as unknown as {
          __veyraLocalMicStream?: MediaStream;
          __veyraStopTTS?: () => void;
          __veyraDisconnectSTT?: () => void;
        };

        // Stop mic stream
        if (w.__veyraLocalMicStream && typeof w.__veyraLocalMicStream.getTracks === "function") {
          w.__veyraLocalMicStream.getTracks().forEach((track) => {
            try { track.stop(); } catch {}
          });
          w.__veyraLocalMicStream = undefined;
        }

        // Stop Cartesia TTS (audio playback)
        if (typeof w.__veyraStopTTS === "function") {
          try { w.__veyraStopTTS(); } catch {}
        }

        // Disconnect Cartesia STT WebSocket relay
        if (typeof w.__veyraDisconnectSTT === "function") {
          try { w.__veyraDisconnectSTT(); } catch {}
        }

        // Cancel browser speechSynthesis fallback if active
        if ("speechSynthesis" in window && typeof window.speechSynthesis.cancel === "function") {
          try { window.speechSynthesis.cancel(); } catch {}
        }
      }
    } catch (e) {
      console.error("Error shutting down media tracks:", e);
    }
  };

  useEffect(() => {
    return () => {
      stopAllMediaTracks();
    };
  }, []);

  const handleInterruption = () => {
    if (currentAbortControllerRef.current) {
      currentAbortControllerRef.current.abort();
      currentAbortControllerRef.current = null;
    }
    if (turnRecoveryTimerRef.current) {
      clearTimeout(turnRecoveryTimerRef.current);
      turnRecoveryTimerRef.current = null;
    }
    activeTurnIdRef.current = null;
    setIsAiSpeaking(false);
    setIsWelcomePlaying(false);
    setSpeechTextToPlay(null);
    setSpeechEvent(null);
    setBehaviorState("LISTENING");
    setEmotion("attentive");
    setGaze("CANDIDATE");
  };

  const handleConfirmEnd = async () => {
    if (isEnding) return;
    isIntentionalExitRef.current = true;
    activeTurnIdRef.current = null;
    if (currentAbortControllerRef.current) {
      currentAbortControllerRef.current.abort();
      currentAbortControllerRef.current = null;
    }
    if (turnRecoveryTimerRef.current) {
      clearTimeout(turnRecoveryTimerRef.current);
      turnRecoveryTimerRef.current = null;
    }
    setIsEnding(true);
    setIsSessionTerminated(true);
    setIsAiSpeaking(false);
    setIsWelcomePlaying(false);
    setSpeechTextToPlay(null);
    setSpeechEvent(null);
    stopAllMediaTracks();

    if (typeof document !== "undefined" && document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }

    const payload = JSON.stringify({
      clientTranscript: transcript,
      durationSeconds: Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)),
      whiteboardState: latestWhiteboardRef.current || whiteboardGraph || undefined,
      latestCodeState: latestCodeDraftRef.current || undefined,
    });

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(`/api/interviews/${interviewId}/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
        });
        if (res.ok) {
          trackAnalyticsEvent("interview_completed", { status: "completed" }, "session_completed");
          // Kick off idempotent Stage 2 scorecard evaluation immediately before navigating to /report
          fetch(`/api/interviews/${encodeURIComponent(interviewId)}/evaluate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ regenerate: false }),
            keepalive: true,
          }).catch(() => {});
          break;
        }
      } catch (e) {
        console.warn(`[LiveRoom] Interview completion attempt ${attempt + 1} warning:`, e);
      }
    }

    // Hard navigate cleanly to scorecard page which automatically handles Stage 2 evaluation
    window.location.href = `/interviews/${interviewId}/report`;
  };

  if (isSessionTerminated) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-slate-950 text-slate-100 p-6 space-y-6">
        <div className="w-16 h-16 rounded-full bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 animate-pulse shadow-2xl">
          <Sparkles className="w-8 h-8" />
        </div>
        <div className="text-center space-y-2 max-w-md">
          <h2 className="text-xl font-bold text-white">Interview Concluded</h2>
          <p className="text-xs text-slate-400">
            Microphone, camera, and display feeds have been cleanly released.
          </p>
          <p className="text-xs text-indigo-400 font-mono animate-pulse">
            Compiling evidence-based evaluation scorecard...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={fullscreenRootRef}
      className="flex flex-col h-screen h-[100dvh] max-h-[100dvh] bg-slate-950 text-slate-100 overflow-hidden select-none relative"
    >
      {/* Dynamic Session Watermarking (Anti-Leak / Photographing Deterrent) */}
      {policyRules.dynamicWatermark && (
        <DynamicAssessmentWatermark
          candidateId={candidateEmail || candidateName || "candidate"}
          candidateEmail={candidateEmail}
          assessmentId={interviewId}
          policyTier={policyTier}
          onTamperDetected={(details) => {
            logIntegrityEvent("WATERMARK_TAMPER_ATTEMPT", details, 0, "HIGH");
          }}
        />
      )}

      {/* Phone / Secondary Device Observed Warning Modal */}
      {phoneDetectedModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="max-w-md w-full bg-slate-900 border border-rose-500/50 rounded-2xl p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 mx-auto">
              <Smartphone className="w-6 h-6" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-lg font-bold text-white">Secondary Device Observed</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                A potential handheld electronic device was observed in camera view and recorded as observable evidence for human review. Your assessment continues automatically without automatic disqualification—please keep mobile phones out of camera frame.
              </p>
            </div>
            <button
              onClick={() => setPhoneDetectedModalOpen(false)}
              className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-lg shadow-indigo-600/30"
            >
              I Understand — Continuing Assessment
            </button>
          </div>
        </div>
      )}

      {/* Human Recruiter Takeover Bar if authorized (Desktop only, never crowds mobile) */}
      {isEmployerReview && (
        <div className="hidden md:block">
          <HumanTakeoverBar
            interviewId={interviewId}
            isHumanControl={isHumanInControl}
            onTakeoverToggled={setIsHumanInControl}
          />
        </div>
      )}

      {/* Universal Enterprise Responsive Header */}
      <header className="relative bg-slate-900/95 border-b border-slate-800 z-40 shrink-0 backdrop-blur-md">
        {/* Tier 1: Primary Session Identity, Timer, and Controls */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-5 py-2 max-w-[1600px] mx-auto w-full">
          {/* Left: Connection Status, Brand, Readable Role Title & Compact AI Stack Badge */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="font-bold text-xs sm:text-sm text-slate-100 tracking-tight shrink-0 flex items-center gap-1.5">
              {orgBrand?.logoUrl && (
                <img
                  src={orgBrand.logoUrl}
                  alt={orgBrand.displayName}
                  className="w-4 h-4 rounded object-contain bg-white/10"
                />
              )}
              <span>{orgBrand ? orgBrand.displayName : "Veyrai Live"}</span>
            </span>
            <span className="text-slate-700 shrink-0 hidden sm:inline">•</span>
            <span
              className="text-[11px] sm:text-xs text-slate-300 font-medium truncate max-w-[110px] sm:max-w-[260px] lg:max-w-[360px]"
              title={roleTitle}
            >
              {roleTitle}
            </span>
            <AIInfrastructureBadge
              transportMode={voiceTransportMode === "managed_agent" ? "managed_agent" : "standalone"}
              className="hidden md:block ml-1 shrink-0"
            />
          </div>

          {/* Mobile-Only Row 1 Right: Timer and RED End Button */}
          <div className="flex items-center gap-1.5 sm:hidden shrink-0">
            <TimerDisplay
              initialMinutes={durationMinutes}
              isActive={hasStartedSession && assessmentState === "ACTIVE_INTERVIEW" && !isSessionTerminated}
              startedAt={sessionStartTimeRef.current}
              onTimeExpired={handleTimeExpired}
              isPaused={isInterviewPaused}
              pausedDurationMs={pausedDurationMs}
            />
            <button
              type="button"
              onClick={() => setShowEndModal(true)}
              className="flex items-center gap-1 min-h-[44px] px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold shadow-md shadow-rose-900/30 transition-all cursor-pointer shrink-0"
              aria-label="End Interview"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>End</span>
            </button>
          </div>

          {/* Desktop/Tablet Right Action Cluster */}
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <TimerDisplay
              initialMinutes={durationMinutes}
              isActive={hasStartedSession && assessmentState === "ACTIVE_INTERVIEW" && !isSessionTerminated}
              startedAt={sessionStartTimeRef.current}
              onTimeExpired={handleTimeExpired}
              isPaused={isInterviewPaused}
              pausedDurationMs={pausedDurationMs}
            />

            <button
              type="button"
              onClick={togglePauseInterview}
              className={`px-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-semibold ${
                isInterviewPaused
                  ? "bg-amber-500/20 border-amber-500 text-amber-300"
                  : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
              }`}
              title={isInterviewPaused ? "Resume Interview" : "Pause Interview"}
            >
              {isInterviewPaused ? (
                <>
                  <Play className="w-3.5 h-3.5 fill-current text-amber-400" />
                  <span className="hidden md:inline text-amber-300">Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 text-slate-300" />
                  <span className="hidden md:inline">Pause</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="p-2 rounded-xl border bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Interview Controls & Settings"
              aria-label="Interview Settings"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsTranscriptOpen(!isTranscriptOpen)}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                isTranscriptOpen
                  ? "bg-indigo-950 border-indigo-600 text-indigo-300"
                  : "bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
              title="Toggle Live Transcript Drawer"
              aria-label="Toggle Transcript"
            >
              <MessageSquare className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setIsDiagnosticsOpen(!isDiagnosticsOpen)}
              className={`hidden lg:inline-flex p-2 rounded-xl border transition-colors cursor-pointer ${
                isDiagnosticsOpen
                  ? "bg-indigo-950 border-indigo-600 text-indigo-300"
                  : "bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200"
              }`}
              title="Toggle Developer Diagnostics (Ctrl+Shift+D)"
              aria-label="Developer Diagnostics"
            >
              <Activity className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowEndModal(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-500 border border-rose-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-rose-900/30 cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>End</span>
            </button>
          </div>
        </div>

        {/* Dedicated Non-Overlapping Interview Status & Audio Telemetry Bar (Tier 2: Mode Tabs + Proctoring + Audio Status) */}
        <div className="bg-slate-950/75 border-t border-slate-800/70 px-2.5 sm:px-5 py-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 max-w-[1600px] mx-auto w-full">
            {/* Dedicated Round & Workspace Mode Navigation Controls */}
            <div className="flex items-center gap-2 flex-wrap">
              <nav
                aria-label="Interview workspace rounds"
                className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0"
              >
                {(
                  [
                    { id: "avatar", label: "Technical Interview", shortLabel: "Technical", icon: User },
                    { id: "coding", label: "Coding Round", shortLabel: "Coding", icon: Code },
                    { id: "whiteboard", label: "System Design", shortLabel: "Design", icon: Layers },
                    { id: "ai_collaboration", label: "AI Collaboration", shortLabel: "AI Studio", icon: Sparkles },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const allowedList = roundState?.allowedRounds;
                  const isRestricted = Array.isArray(allowedList) && !allowedList.includes(tab.id);
                  const isActive = activeMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      disabled={isSwitchingRound || isRestricted}
                      onClick={() => handleRoundTransition(tab.id)}
                      title={
                        isRestricted
                          ? `${tab.label} is restricted by employer assessment policy`
                          : `Switch to ${tab.label}`
                      }
                      className={`flex items-center gap-1.5 min-h-[36px] sm:min-h-[30px] px-2.5 sm:px-3 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                        isActive
                          ? "bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 cursor-pointer"
                          : isRestricted
                            ? "text-slate-600 opacity-60 cursor-not-allowed"
                            : "text-slate-400 hover:text-slate-200 cursor-pointer"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="hidden sm:inline">{tab.label}</span>
                      <span className="sm:hidden">{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </nav>

              <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-950/60 border border-indigo-500/30 text-[11px] font-semibold text-indigo-200">
                <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />
                Active: {getRoundDisplayName(activeMode)}
              </span>

              {roundNotice && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${
                    roundNotice.kind === "error"
                      ? "bg-rose-950/80 border-rose-500/50 text-rose-200"
                      : "bg-emerald-950/70 border-emerald-500/40 text-emerald-200"
                  }`}
                >
                  {roundNotice.text}
                </span>
              )}
            </div>

            {/* Mobile Quick Utility Buttons + Single Non-Overlapping Proctoring & Mic Telemetry */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 ml-auto flex-wrap justify-end">
              {proctoringConsent && (
                <CameraGazeMonitor
                  interviewId={interviewId}
                  isActive={proctoringConsent && hasStartedSession && assessmentState === "ACTIVE_INTERVIEW" && !isSessionTerminated}
                  detectPhones={policyRules.detectPhones}
                  onDeviceDetected={() => {
                    setPhoneDetectedModalOpen(true);
                  }}
                />
              )}

              {/* Explicit Audio & Microphone Status Pill */}
              <div
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium whitespace-nowrap ${
                  micPermissionState === "DENIED"
                    ? "bg-rose-950/80 border-rose-500/50 text-rose-300"
                    : !isMicActive
                    ? "bg-amber-950/70 border-amber-500/40 text-amber-300"
                    : "bg-slate-900 border-slate-700/80 text-emerald-300"
                }`}
              >
                {micPermissionState === "DENIED" ? (
                  <>
                    <MicOff className="w-3 h-3 text-rose-400" />
                    <span>Microphone Blocked By Browser</span>
                  </>
                ) : !isMicActive ? (
                  <>
                    <MicOff className="w-3 h-3 text-amber-400" />
                    <span>Microphone Muted</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3 h-3 text-emerald-400" />
                    <span className="hidden md:inline">Microphone Active • Ready</span>
                    <span className="md:hidden">Mic Ready</span>
                  </>
                )}
              </div>

              {/* Mobile-Only Quick Drawer & Settings */}
              <div className="flex items-center gap-1 sm:hidden">
                <button
                  type="button"
                  onClick={() => setIsTranscriptOpen(!isTranscriptOpen)}
                  className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                    isTranscriptOpen
                      ? "bg-indigo-950 border-indigo-600 text-indigo-300"
                      : "bg-slate-800 border-slate-700 text-slate-300"
                  }`}
                  aria-label="Toggle Transcript"
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(true)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border bg-slate-800 border-slate-700 text-slate-300 cursor-pointer"
                  aria-label="Interview Settings"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Universal Mandatory Controlled Examination Preflight Modal */}
      {!hasStartedSession && (
        <SecureAssessmentModal
          isOpen={true}
          onEnterFullscreen={(consents) => handleExecuteStart(consents, "CONTROLLED")}
          isStarting={isStartingAssessment}
          startError={startError}
          requireCamera={integrityModeConfig.requireCamera}
          candidateName={candidateName}
          candidateEmail={candidateEmail}
          assessmentId={interviewId}
          targetRole={roleTitle}
          policyTier={policyTier}
          integrityMode={resolvedIntegrityMode}
        />
      )}

      {/* Concurrent Session Conflict Alert Modal */}
      {concurrentSessionDetected && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="max-w-md w-full bg-slate-900 border border-rose-600/50 rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Concurrent Session Detected</h3>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                Another browser or device has connected to this examination session simultaneously. Under assessment security policies, only one active window is permitted. Close any other tabs or devices to maintain assessment integrity.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConcurrentSessionDetected(false)}
              className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-rose-600/30 transition-all cursor-pointer"
            >
              Acknowledge & Continue from this Device
            </button>
          </div>
        </div>
      )}

      {/* Blocking Fullscreen Exited Warning */}
      {fullscreenExitedWarning && (
        <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="max-w-md w-full bg-slate-900 border border-amber-600/50 rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-2xl">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <AlertTriangle className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Fullscreen Mode Exited</h3>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                This assessment requires a controlled fullscreen environment. An exit event has been recorded in your audit trail. Please return to fullscreen to resume your evaluation.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReenterFullscreen}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
            >
              Resume Fullscreen Assessment
            </button>
          </div>
        </div>
      )}

      {/* Main Studio Viewport */}
      <main className="flex-1 relative flex overflow-hidden min-h-0">
        {/* Workspace Canvas (CSS Grid / Flex Zero-Overlap Conference Layout) */}
        <div className="flex-1 relative bg-slate-950 flex flex-col min-h-0 overflow-hidden">
          {/* Mode 1: Face-to-Face Enterprise Conference Grid */}
          {activeMode === "avatar" && (() => {
            const lastTurn = transcript.length > 0 ? transcript[transcript.length - 1] : null;
            const subtitleRole: "interviewer" | "candidate" = speechTextToPlay
              ? "interviewer"
              : lastTurn?.role === "candidate"
              ? "candidate"
              : "interviewer";
            const subtitleText = hasStartedSession ? (speechTextToPlay || lastTurn?.text || null) : null;

            return (
              <div className="flex-1 min-h-0 w-full max-w-[1600px] mx-auto p-2.5 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-2.5 sm:gap-4 overflow-hidden">
                {/* Primary Video Stage + Dedicated Question Card (Zero Obstruction Over Faces) */}
                <div className="lg:col-span-8 flex flex-col gap-2 sm:gap-3 min-h-0 overflow-hidden">
                  <div className="flex-1 min-h-[120px] sm:min-h-[260px] rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-950">
                    <PhotorealisticAvatar
                      gender={gender}
                      interviewerName={currentInterviewerName}
                      interviewerTitle={currentInterviewerTitle}
                      state={behaviorState}
                      emotion={emotion}
                      gaze={gaze}
                      gesture={gesture}
                      audioAnalyser={audioAnalyser}
                      isAiSpeaking={isAiSpeaking}
                      currentQuestionText={subtitleText}
                      subtitleRole={subtitleRole}
                      hideOverlaySubtitle={true}
                      onReplayAudio={() => triggerReplayRef.current?.()}
                      className="w-full h-full"
                    />
                  </div>

                  {/* Dedicated Non-Obstructive Interviewer Question / Candidate Response Panel */}
                  {subtitleText && (
                    <div
                      className={`shrink-0 rounded-2xl border bg-slate-900/90 backdrop-blur-md px-3.5 sm:px-5 py-2.5 sm:py-3 shadow-lg transition-all ${
                        subtitleRole === "candidate" ? "border-emerald-500/40" : "border-indigo-500/35"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div
                          className={`flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider font-bold ${
                            subtitleRole === "candidate" ? "text-emerald-400" : "text-indigo-400"
                          }`}
                        >
                          {subtitleRole === "candidate" ? (
                            <>
                              <Mic className="w-3 h-3 shrink-0" />
                              <span>Candidate Response</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3 shrink-0" />
                              <span>Interviewer Question</span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => triggerReplayRef.current?.()}
                            className="text-[11px] font-medium text-indigo-300 hover:text-white flex items-center gap-1 px-2 py-0.5 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Replay audio"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span className="hidden sm:inline">Replay</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsQuestionCardCollapsed((prev) => !prev)}
                            className="text-[11px] text-slate-400 hover:text-white px-2 py-0.5 rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            {isQuestionCardCollapsed ? "Expand" : "Hide"}
                          </button>
                        </div>
                      </div>
                      {!isQuestionCardCollapsed && (
                        <p className="mt-1.5 text-xs sm:text-sm text-slate-100 leading-relaxed max-h-20 sm:max-h-28 overflow-y-auto pr-1">
                          &ldquo;{subtitleText}&rdquo;
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Secondary Context Column: Candidate Camera + Docked Transcript (Desktop) */}
                <div className="lg:col-span-4 flex flex-col gap-2.5 sm:gap-3 min-h-0 shrink-0 lg:shrink">
                  {/* Dedicated Candidate Camera Region (Zero Float Collision) */}
                  {isCameraActive && (
                    <div className="flex items-center justify-between lg:block shrink-0 bg-slate-900/90 border border-slate-800 rounded-xl sm:rounded-2xl p-1.5 sm:p-2 shadow-xl">
                      <div className="w-24 sm:w-52 lg:w-full aspect-video bg-slate-950 rounded-lg sm:rounded-xl overflow-hidden relative">
                        <video
                          ref={(el) => {
                            (candidateVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
                            if (el) {
                              attachCameraPreview(el);
                            }
                          }}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-slate-950/85 border border-white/10 text-[9px] sm:text-[10px] text-slate-200 font-medium flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                          <span>You</span>
                        </div>
                      </div>
                      <div className="lg:hidden px-2.5 text-right text-[10px] sm:text-[11px] text-slate-400">
                        <div className="font-semibold text-slate-200">Proctored Camera</div>
                        <div className="text-[10px]">Active preview</div>
                      </div>
                    </div>
                  )}

                  {!isCameraActive && (
                    <div className="hidden lg:flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-900/60 border border-slate-800/90 shrink-0">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <VideoOff className="w-4 h-4 text-slate-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-300 truncate">Camera Preview Off</div>
                          <div className="text-[10px] text-slate-500 truncate">Enable anytime via bottom dock</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={toggleCameraPreview}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer shrink-0"
                      >
                        Enable
                      </button>
                    </div>
                  )}

                  {/* Docked Desktop Transcript Panel */}
                  <div className="hidden lg:flex flex-1 min-h-0 flex-col rounded-2xl bg-slate-900/75 border border-slate-800 overflow-hidden shadow-xl">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-slate-950/60 shrink-0">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="w-3.5 h-3.5 text-indigo-400" />
                        <span className="text-xs font-semibold text-slate-200">Session Transcript</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">{transcript.length} turns</span>
                    </div>
                    <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-0">
                      {transcript.length === 0 ? (
                        <div className="text-center text-xs text-slate-500 py-8">
                          Dialogue transcript will appear here once the session begins.
                        </div>
                      ) : (
                        transcript.map((item) => {
                          const isInterviewerTurn = item.role === "interviewer";
                          const mins = Math.floor(item.timestampSeconds / 60);
                          const secs = String(item.timestampSeconds % 60).padStart(2, "0");
                          return (
                            <div
                              key={item.id}
                              className={`p-2.5 rounded-xl text-xs space-y-1 border ${
                                isInterviewerTurn
                                  ? "bg-slate-800/70 border-slate-700/60 text-slate-200"
                                  : "bg-indigo-950/50 border-indigo-800/40 text-indigo-100"
                              }`}
                            >
                              <div className="flex items-center justify-between text-[10px] text-slate-400">
                                <span className={`font-semibold ${isInterviewerTurn ? "text-slate-300" : "text-indigo-400"}`}>
                                  {item.speaker}
                                </span>
                                <span className="font-mono">{mins}:{secs}</span>
                              </div>
                              <p className="leading-relaxed text-[11px]">{item.text}</p>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Mode 2: Live Coding Split-Screen (Lazy Loaded + Mobile Sub-Tab Switcher) */}
          {activeMode === "coding" && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-2 sm:p-3 gap-2">
              <div className="flex lg:hidden items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => setMobileWorkspaceTab("workspace")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    mobileWorkspaceTab === "workspace" ? "bg-indigo-600 text-white" : "text-slate-400"
                  }`}
                >
                  Code Editor
                </button>
                <button
                  type="button"
                  onClick={() => setMobileWorkspaceTab("avatar")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    mobileWorkspaceTab === "avatar" ? "bg-indigo-600 text-white" : "text-slate-400"
                  }`}
                >
                  Interviewer Video
                </button>
              </div>

              <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 min-h-0 overflow-hidden gap-2.5 sm:gap-3">
                <div
                  className={`${
                    mobileWorkspaceTab === "avatar" ? "flex flex-1" : "hidden"
                  } lg:flex lg:col-span-4 h-full min-h-0 flex-col gap-2.5`}
                >
                  <div className="flex-1 min-h-0 rounded-2xl overflow-hidden border border-slate-800 shadow-xl bg-slate-950">
                    <PhotorealisticAvatar
                      gender={gender}
                      interviewerName={currentInterviewerName}
                      interviewerTitle={currentInterviewerTitle}
                      state={behaviorState}
                      emotion={emotion}
                      gaze="SCREEN"
                      gesture={gesture}
                      audioAnalyser={audioAnalyser}
                      isAiSpeaking={isAiSpeaking}
                      hideOverlaySubtitle={true}
                      onReplayAudio={() => triggerReplayRef.current?.()}
                      className="w-full h-full"
                    />
                  </div>
                  {isCameraActive && (
                    <div className="shrink-0 bg-slate-900/90 border border-slate-800 rounded-2xl p-1.5 shadow-lg">
                      <div className="w-full max-h-36 aspect-video bg-slate-950 rounded-xl overflow-hidden relative">
                        <video
                          ref={(el) => {
                            (candidateVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
                            if (el) attachCameraPreview(el);
                          }}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-slate-950/85 text-[10px] text-slate-200 font-medium">
                          You
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  className={`${
                    mobileWorkspaceTab === "workspace" ? "flex flex-1" : "hidden"
                  } lg:flex lg:col-span-8 h-full min-h-0 rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl flex-col`}
                >
                  <CodeEditorPane
                    pastePolicy={policyRules.pastePolicy}
                    assessmentId={interviewId}
                    candidateId={candidateEmail || candidateName}
                    problem={codingProblem}
                    isGenerating={isSwitchingRound}
                    generationError={roundNotice?.kind === "error" ? roundNotice.text : null}
                    savedDraft={
                      codingProblem?.id
                        ? savedCodeByProblem[codingProblem.id] || null
                        : null
                    }
                    onRequestNewProblem={() =>
                      handleRoundTransition("coding", { forceNewProblem: true })
                    }
                    onDraftChange={(nextCode, nextLang, pid) => {
                      const resolvedPid = pid || codingProblem?.id || "default_coding_problem";
                      const prev = latestCodeDraftRef.current;
                      const sameProblem = prev?.problemId === resolvedPid;
                      const nextHash = computeStableHash(nextCode);
                      const ver = `cv_${++workspaceVersionRef.current}_${nextHash.slice(0, 6)}`;
                      const nowIso = new Date().toISOString();
                      const nowMs = Date.now();
                      const isStale = Boolean(sameProblem && prev?.executionVersion && prev.executedCodeHash !== nextHash);
                      const draft: SavedCodeDraft = {
                        code: nextCode,
                        language: nextLang,
                        updatedAt: nowIso,
                        lastRunSummary: sameProblem ? prev?.lastRunSummary : undefined,
                        compilerError: sameProblem ? prev?.compilerError : undefined,
                        passedCount: sameProblem ? prev?.passedCount : undefined,
                        totalCount: sameProblem ? prev?.totalCount : undefined,
                        exitCode: sameProblem ? prev?.exitCode : undefined,
                      };
                      latestCodeDraftRef.current = {
                        ...(sameProblem ? prev : {}),
                        problemId: resolvedPid,
                        problemTitle: codingProblem?.title,
                        language: nextLang,
                        code: nextCode,
                        codeVersion: ver,
                        codeHash: nextHash,
                        updatedAtIso: nowIso,
                        updatedAtMs: nowMs,
                        isExecutionStale: isStale,
                      };
                      setSavedCodeByProblem((p) => ({ ...p, [resolvedPid]: draft }));
                      scheduleDraftPersist(latestCodeDraftRef.current, undefined);
                    }}
                    onCodeContextUpdate={(ctx) => {
                      const resolvedPid = ctx.problemId || codingProblem?.id || "default_coding_problem";
                      const prev = latestCodeDraftRef.current;
                      const sameProblem = prev?.problemId === resolvedPid;
                      const nextHash = computeStableHash(ctx.code);
                      const ver = `cv_${++workspaceVersionRef.current}_${nextHash.slice(0, 6)}`;
                      const nowIso = new Date().toISOString();
                      const nowMs = Date.now();
                      const isExecAction = ctx.action === "run" || ctx.action === "submit";
                      const summaryParts: string[] = [];
                      if (typeof ctx.passedCount === "number" && typeof ctx.totalCount === "number") {
                        summaryParts.push(`${ctx.passedCount}/${ctx.totalCount} tests passed`);
                      }
                      if (typeof ctx.exitCode === "number" && ctx.exitCode !== 0) {
                        summaryParts.push(`Exit ${ctx.exitCode}`);
                      }
                      if (ctx.stdout) summaryParts.push(`stdout=${ctx.stdout.slice(0, 120)}`);

                      if (isExecAction) {
                        const execVer = `ev_${workspaceVersionRef.current}_${nextHash.slice(0, 6)}`;
                        latestCodeDraftRef.current = {
                          problemId: resolvedPid,
                          problemTitle: ctx.problemTitle || codingProblem?.title,
                          language: ctx.language,
                          code: ctx.code,
                          codeVersion: ver,
                          codeHash: nextHash,
                          updatedAtIso: nowIso,
                          updatedAtMs: nowMs,
                          lastRunSummary: summaryParts.join(" | ") || prev?.lastRunSummary,
                          compilerError: ctx.stderr ? ctx.stderr.slice(0, 400) : undefined,
                          stdout: ctx.stdout ? ctx.stdout.slice(0, 800) : undefined,
                          passedCount: ctx.passedCount,
                          totalCount: ctx.totalCount,
                          exitCode: ctx.exitCode,
                          timedOut: ctx.timedOut,
                          executionVersion: execVer,
                          executedCodeVersion: ver,
                          executedCodeHash: nextHash,
                          executedAtIso: nowIso,
                          executionTimeMs: ctx.executionTimeMs,
                          isExecutionStale: false,
                          visibleTestResults: ctx.visibleTestResults,
                          hiddenTestsSummary: ctx.hiddenTestsSummary,
                        };
                      } else {
                        const isStale = Boolean(sameProblem && prev?.executionVersion && prev.executedCodeHash !== nextHash);
                        latestCodeDraftRef.current = {
                          ...(sameProblem ? prev : {}),
                          problemId: resolvedPid,
                          problemTitle: ctx.problemTitle || codingProblem?.title,
                          language: ctx.language,
                          code: ctx.code,
                          codeVersion: ver,
                          codeHash: nextHash,
                          updatedAtIso: nowIso,
                          updatedAtMs: nowMs,
                          isExecutionStale: isStale,
                        };
                      }
                      if (isExecAction || ctx.action === "reset") {
                        persistDraftNow(latestCodeDraftRef.current, undefined);
                      } else {
                        scheduleDraftPersist(latestCodeDraftRef.current, undefined);
                      }
                    }}
                    onIntegrityEvent={(evt) => {
                      logIntegrityEvent(
                        evt.eventType || "CODE_INTEGRITY_EVENT",
                        evt.context || "Code editor event",
                        evt.durationMs || 0,
                        evt.severity || "LOW",
                        evt.details
                      );
                    }}
                    onEvolutionSnapshot={(snapshot) => {
                      if (snapshot?.source === "paste_logged" || snapshot?.source === "run" || Math.abs(snapshot?.deltaCharacters || 0) >= 80) {
                        persistDraftNow(latestCodeDraftRef.current, undefined, snapshot);
                      }
                    }}
                    onRequestCodeReview={(_code, _lang, res) => {
                      const resolvedPid = codingProblem?.id || "default_coding_problem";
                      const tests = res?.testResults || [];
                      const passedCnt = tests.filter((t) => t.passed).length;
                      const testSummary = tests.length
                        ? `${passedCnt}/${tests.length} public tests passed`
                        : res
                          ? `Exit ${res.exitCode}`
                          : "Submitted without run";
                      latestCodeDraftRef.current = {
                        problemId: resolvedPid,
                        language: _lang,
                        code: _code,
                        lastRunSummary: testSummary,
                        compilerError: res?.stderr ? res.stderr.slice(0, 240) : undefined,
                        passedCount: tests.length ? passedCnt : undefined,
                        totalCount: tests.length ? tests.length : undefined,
                        exitCode: res?.exitCode,
                      };
                      persistDraftNow(latestCodeDraftRef.current, undefined);
                      handleCandidateAnswer(`I submitted my ${_lang} solution (${testSummary}).`, {
                        codeState: {
                          code: _code,
                          language: _lang,
                          testResults: `${testSummary}${res?.stdout ? ` | Output: ${res.stdout.slice(0, 120)}` : ""}${res?.stderr ? ` | Err: ${res.stderr.slice(0, 120)}` : ""}`,
                          hasErrors: Boolean(res && res.exitCode !== 0),
                        },
                      });
                    }}
                    onCodeExecuted={(_code: string, _lang: string, res: CodeRunResult, pid?: string) => {
                      const tests = res.testResults || [];
                      const passedCnt = tests.filter((t) => t.passed).length;
                      const allPassed = res.exitCode === 0 && (tests.length === 0 || passedCnt === tests.length);
                      if (allPassed) {
                        consecutiveCodeFailRef.current = 0;
                        trackAnalyticsEvent("coding_assessment_completed", { language: _lang }, `code_${_lang}`);
                      } else {
                        consecutiveCodeFailRef.current += 1;
                      }
                      const resolvedPid = pid || codingProblem?.id || "default_coding_problem";
                      const runSummary = [
                        tests.length ? `${passedCnt}/${tests.length} tests passed` : `Exit ${res.exitCode}`,
                        res.stdout || "",
                        res.stderr || "",
                      ]
                        .filter(Boolean)
                        .join(" | ")
                        .slice(0, 320);
                      const resHash = computeStableHash(_code);
                      const prev = latestCodeDraftRef.current;
                      const sameProb = prev?.problemId === resolvedPid;
                      const codeVer = sameProb && prev?.codeHash === resHash && prev?.codeVersion
                        ? prev.codeVersion
                        : `cv_${++workspaceVersionRef.current}_${resHash.slice(0, 6)}`;
                      const execVer = `ev_${workspaceVersionRef.current}_${resHash.slice(0, 6)}`;
                      const nowIso = new Date().toISOString();
                      latestCodeDraftRef.current = {
                        problemId: resolvedPid,
                        problemTitle: codingProblem?.title,
                        language: _lang,
                        code: _code,
                        codeVersion: codeVer,
                        codeHash: resHash,
                        updatedAtIso: nowIso,
                        updatedAtMs: Date.now(),
                        lastRunSummary: runSummary,
                        compilerError: res.stderr ? res.stderr.slice(0, 400) : undefined,
                        stdout: res.stdout ? res.stdout.slice(0, 800) : undefined,
                        passedCount: tests.length ? passedCnt : undefined,
                        totalCount: tests.length ? tests.length : undefined,
                        exitCode: res.exitCode,
                        timedOut: Boolean((res as any).timedOut),
                        executionVersion: execVer,
                        executedCodeVersion: codeVer,
                        executedCodeHash: resHash,
                        executedAtIso: nowIso,
                        executionTimeMs: res.executionTimeMs,
                        isExecutionStale: false,
                        visibleTestResults: tests.filter((t: any) => !t?.isHidden).slice(0, 8),
                      };
                      setSavedCodeByProblem((prev) => ({
                        ...prev,
                        [resolvedPid]: {
                          code: _code,
                          language: _lang,
                          updatedAt: new Date().toISOString(),
                          lastRunSummary: runSummary,
                          compilerError: res.stderr ? res.stderr.slice(0, 240) : undefined,
                          passedCount: tests.length ? passedCnt : undefined,
                          totalCount: tests.length ? tests.length : undefined,
                          exitCode: res.exitCode,
                        },
                      }));
                      persistDraftNow(latestCodeDraftRef.current, undefined);
                      // Only interrupt automatically after >= 2 consecutive failing runs to avoid nagging on debug iterations
                      if (!allPassed && consecutiveCodeFailRef.current >= 2) {
                        consecutiveCodeFailRef.current = 0;
                        handleCandidateAnswer(
                          `My latest ${_lang} test run hit an issue (${runSummary.slice(0, 140)}). Can we discuss my current approach?`,
                          {
                            codeState: {
                              code: _code,
                              language: _lang,
                              testResults: runSummary,
                              hasErrors: true,
                            },
                          }
                        );
                      }
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Mode 3: System Design Whiteboard (Lazy Loaded + Mobile Sub-Tab Switcher) */}
          {activeMode === "whiteboard" && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-2 sm:p-3 gap-2">
              <div className="flex lg:hidden items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0 self-start">
                <button
                  type="button"
                  onClick={() => setMobileWorkspaceTab("workspace")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    mobileWorkspaceTab === "workspace" ? "bg-indigo-600 text-white" : "text-slate-400"
                  }`}
                >
                  System Design
                </button>
                <button
                  type="button"
                  onClick={() => setMobileWorkspaceTab("avatar")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    mobileWorkspaceTab === "avatar" ? "bg-indigo-600 text-white" : "text-slate-400"
                  }`}
                >
                  Interviewer Video
                </button>
              </div>

              <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 min-h-0 overflow-hidden gap-2.5 sm:gap-3">
                <div
                  className={`${
                    mobileWorkspaceTab === "avatar" ? "flex flex-1" : "hidden"
                  } lg:flex lg:col-span-4 h-full min-h-0 flex-col gap-2.5`}
                >
                  <div className="flex-1 min-h-0 rounded-2xl overflow-hidden border border-slate-800 shadow-xl bg-slate-950">
                    <PhotorealisticAvatar
                      gender={gender}
                      interviewerName={currentInterviewerName}
                      interviewerTitle={currentInterviewerTitle}
                      state={behaviorState}
                      emotion={emotion}
                      gaze="SCREEN"
                      gesture={gesture}
                      audioAnalyser={audioAnalyser}
                      isAiSpeaking={isAiSpeaking}
                      hideOverlaySubtitle={true}
                      onReplayAudio={() => triggerReplayRef.current?.()}
                      className="w-full h-full"
                    />
                  </div>
                  {isCameraActive && (
                    <div className="shrink-0 bg-slate-900/90 border border-slate-800 rounded-2xl p-1.5 shadow-lg">
                      <div className="w-full max-h-36 aspect-video bg-slate-950 rounded-xl overflow-hidden relative">
                        <video
                          ref={(el) => {
                            (candidateVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
                            if (el) attachCameraPreview(el);
                          }}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-slate-950/85 text-[10px] text-slate-200 font-medium">
                          You
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  className={`${
                    mobileWorkspaceTab === "workspace" ? "flex flex-1" : "hidden"
                  } lg:flex lg:col-span-8 h-full min-h-0 rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl flex-col`}
                >
                  <SystemDesignCanvas
                    problem={systemDesignProblem}
                    isGenerating={isSwitchingRound}
                    generationError={roundNotice?.kind === "error" ? roundNotice.text : null}
                    onRequestNewProblem={() =>
                      handleRoundTransition("whiteboard", { forceNewProblem: true })
                    }
                    initialGraph={whiteboardGraph}
                    storageScopeId={interviewId}
                    supervisedMode={isSecureMode && (policyRules.pastePolicy === "STRICT" || policyRules.pastePolicy === "SUPERVISED")}
                    onGraphChange={(nextGraph: WhiteboardGraph) => {
                      const nextVer = ++workspaceVersionRef.current;
                      const stamped = {
                        ...nextGraph,
                        architectureVersion: `av_${nextVer}_${computeStableHash(JSON.stringify({ n: nextGraph.nodes?.length || 0, e: nextGraph.edges?.length || 0, labels: (nextGraph.nodes || []).map((x: any) => x?.label) })).slice(0, 6)}`,
                      };
                      latestWhiteboardRef.current = stamped;
                      setWhiteboardGraph(stamped);
                      scheduleDraftPersist(undefined, stamped);
                    }}
                    onCanvasContextUpdate={(ctx) => {
                      const nextVer = ++workspaceVersionRef.current;
                      const stamped = {
                        ...ctx.graph,
                        architectureVersion: `av_${nextVer}_${computeStableHash(JSON.stringify({ n: ctx.graph.nodes?.length || 0, e: ctx.graph.edges?.length || 0, labels: (ctx.graph.nodes || []).map((x: any) => x?.label) })).slice(0, 6)}`,
                      };
                      latestWhiteboardRef.current = stamped;
                      if (ctx.action === "simulate_10x" || ctx.action === "simulate_outage" || ctx.action === "submit") {
                        persistDraftNow(undefined, stamped);
                      }
                    }}
                    onArchitectureSubmitted={(_graph: WhiteboardGraph) => {
                      latestWhiteboardRef.current = _graph;
                      setWhiteboardGraph(_graph);
                      persistDraftNow(undefined, _graph);
                      handleCandidateAnswer("I have updated and submitted my system architecture diagram.", {
                        whiteboardState: _graph,
                      });
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Mode 4: AI Collaboration (Veyrai AI Workforce Studio — Zero Auto-Voice) */}
          {activeMode === "ai_collaboration" && (
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden p-2 sm:p-3">
              <DynamicWorkforceStudio
                embeddedMode
                interviewId={interviewId}
                initialRole={roleTitle}
              />
            </div>
          )}

          {/* Mode 5: Screen Share Viewport */}
          {activeMode === "screen" && (
            <div className="flex-1 relative flex items-center justify-center p-4 min-h-0">
              <video
                ref={screenVideoRef}
                autoPlay
                playsInline
                className="max-h-full max-w-full rounded-2xl border border-indigo-500/50 shadow-2xl"
              />
            </div>
          )}

          {/* Repositionable PIP Camera ONLY for Screen Share mode so Code Editor & Whiteboard toolbars stay 100% unobstructed */}
          {activeMode === "screen" && isCameraActive && (
            <div
              className={`absolute z-30 pointer-events-auto transition-all duration-300 ${
                {
                  "top-right": "top-3 right-3 sm:top-4 sm:right-4",
                  "top-left": "top-3 left-3 sm:top-4 sm:left-4",
                  "bottom-right": "bottom-4 right-3 sm:bottom-5 sm:right-4",
                  "bottom-left": "bottom-4 left-3 sm:bottom-5 sm:left-4",
                }[pipPosition]
              }`}
            >
              {isPipMinimized ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsPipMinimized(false)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/90 border border-indigo-500/60 text-indigo-300 text-[10px] font-medium backdrop-blur-md shadow-xl hover:bg-slate-900 transition-colors cursor-pointer"
                    title="Expand camera view"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>You</span>
                    <Maximize2 className="w-3 h-3 text-indigo-400 ml-0.5" />
                  </button>
                  <button
                    type="button"
                    onClick={cyclePipPosition}
                    className="p-1 rounded-full bg-slate-950/90 border border-slate-700/80 text-slate-400 hover:text-white transition-colors cursor-pointer shadow-md"
                    title={`Move camera to other corner (currently ${pipPosition})`}
                  >
                    <Move className="w-2.5 h-2.5" />
                  </button>
                </div>
              ) : (
                <div className="w-28 sm:w-36 aspect-video bg-slate-950 rounded-xl border border-slate-700/80 overflow-hidden shadow-2xl relative group">
                  <video
                    ref={(el) => {
                      (candidateVideoRef as React.MutableRefObject<HTMLVideoElement | null>).current = el;
                      if (el) {
                        attachCameraPreview(el);
                      }
                    }}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-1 right-1 flex items-center gap-1 bg-slate-950/70 rounded-md p-0.5">
                    <button
                      type="button"
                      onClick={cyclePipPosition}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                      title={`Move camera corner (currently ${pipPosition})`}
                    >
                      <Move className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPipMinimized(true)}
                      className="p-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                      title="Minimize camera preview"
                    >
                      <Minimize2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-slate-950/80 text-[9px] text-slate-300 font-medium">
                    You
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Transcript Drawer */}
        <LiveTranscript
          isOpen={isTranscriptOpen}
          onClose={() => setIsTranscriptOpen(false)}
          transcript={transcript}
        />

        {/* Full-view Pause Overlay */}
        {isInterviewPaused && (
          <div className="absolute inset-0 z-30 bg-slate-950/85 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 text-center animate-in fade-in">
            <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl flex flex-col items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Pause className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-slate-100">Interview Session Paused</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Audio capture and technical questions are temporarily on hold. Your progress and remaining time are preserved.
                </p>
              </div>
              <button
                type="button"
                onClick={togglePauseInterview}
                className="mt-2 w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume Interview</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Communication & Media Control Bar */}
      <footer className="px-2.5 sm:px-6 py-2 sm:py-2.5 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 z-20 shrink-0 pb-safe">
        {micPermissionState === "DENIED" && (
          <div className="max-w-[1600px] mx-auto mb-2 px-3 py-1.5 rounded-xl bg-rose-950/80 border border-rose-500/40 flex items-center justify-between gap-2 text-xs text-rose-200">
            <span className="truncate">Microphone access is denied. Allow microphone access or type your answers.</span>
            <button
              type="button"
              onClick={requestMicPermission}
              disabled={micChecking}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              {micChecking ? "Checking..." : "Retry Permission"}
            </button>
          </div>
        )}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 max-w-[1600px] mx-auto w-full">
          {/* Row 1 / Center on desktop: Answer Input / Voice-First Mode Dock */}
          <div className="flex-1 w-full sm:order-2 sm:max-w-2xl min-w-0">
            {answerMode === "voice_first" ? (
              <div className="flex flex-col gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-slate-950 border border-slate-800 shadow-inner">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isInterviewPaused
                          ? "bg-amber-400"
                          : !isMicActive
                          ? "bg-rose-500 animate-pulse"
                          : conversationState === "ASKING_QUESTION" || conversationState === "SPEAKING_RESPONSE" || isAiSpeaking
                          ? "bg-indigo-400 animate-pulse"
                          : conversationState === "RECORDING_RESPONSE" || pipelineState === "CANDIDATE_SPEAKING" || recordingState === "RECORDING" || recordingState === "TRANSCRIBING"
                          ? "bg-sky-400 animate-ping"
                          : "bg-emerald-400 animate-pulse"
                      }`}
                    />
                    <span className="text-[11px] sm:text-xs font-medium text-slate-300 truncate">
                      {isInterviewPaused
                        ? "Interview session paused — click Resume when ready"
                        : !isMicActive
                        ? "Microphone is muted — click unmute to speak your response"
                        : conversationState === "ASKING_QUESTION" || conversationState === "SPEAKING_RESPONSE" || isAiSpeaking
                        ? "Interviewer is speaking... Listening will resume automatically"
                        : conversationState === "PROCESSING_TRANSCRIPT" || recordingState === "FINALIZING_TRANSCRIPT"
                        ? "Finalizing your answer..."
                        : pipelineState === "UNDERSTANDING" || conversationState === "GENERATING_FOLLOW_UP"
                        ? `Response received. ${gender === "male" ? "Marcus" : "Elena"} is preparing the next question...`
                        : conversationState === "RECORDING_RESPONSE" || pipelineState === "CANDIDATE_SPEAKING" || recordingState === "RECORDING" || recordingState === "TRANSCRIBING"
                        ? "Recording your spoken answer..."
                        : "Voice-First Mode • Speak naturally into your microphone to answer"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {(conversationState === "RECORDING_RESPONSE" || pipelineState === "CANDIDATE_SPEAKING" || recordingState === "RECORDING" || recordingState === "TRANSCRIBING") && (
                      <button
                        type="button"
                        onClick={() => finishAnswerRef.current?.()}
                        className="flex items-center gap-1 min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-md shadow-emerald-900/30 transition-all cursor-pointer whitespace-nowrap animate-in fade-in"
                        title="Finish and submit your answer immediately"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Finish Answer</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setAnswerMode("allow_text")}
                      className="min-h-[38px] sm:min-h-0 text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 whitespace-nowrap shrink-0 px-2.5 py-1 rounded-lg bg-indigo-950/50 border border-indigo-800/50 cursor-pointer transition-colors"
                    >
                      Type Answer
                    </button>
                  </div>
                </div>

                {livePartialTranscript && (conversationState === "RECORDING_RESPONSE" || pipelineState === "CANDIDATE_SPEAKING" || recordingState === "RECORDING" || recordingState === "TRANSCRIBING") && (
                  <div className="flex items-center gap-1.5 text-[11px] text-indigo-300 font-mono italic truncate bg-indigo-950/30 px-2 py-0.5 rounded border border-indigo-900/40 animate-in fade-in">
                    <span className="text-[10px] text-indigo-400 font-semibold not-italic uppercase tracking-wider shrink-0">Live:</span>
                    <span className="truncate">&ldquo;{livePartialTranscript}&rdquo;</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                {pasteIntegrityWarning?.detected && (
                  <div
                    className={`flex items-center justify-between text-[11px] px-2.5 py-1 rounded-lg border animate-in fade-in ${
                      pasteIntegrityWarning.blocked
                        ? "bg-rose-950/80 border-rose-800/80 text-rose-300"
                        : "bg-amber-950/70 border-amber-800/60 text-amber-300"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 ${
                          pasteIntegrityWarning.blocked ? "text-rose-400" : "text-amber-400"
                        }`}
                      />
                      <span className="truncate">
                        {pasteIntegrityWarning.blocked
                          ? `Paste Blocked (${pasteIntegrityWarning.wordCount} words) — responses must be authored directly under strict policy`
                          : `Clipboard paste recorded (${pasteIntegrityWarning.wordCount} words) — logged for integrity review`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPasteIntegrityWarning(null)}
                      className="text-[10px] text-amber-400 hover:text-amber-200 underline ml-2 shrink-0 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (textInput.trim() && !isProcessingTurn && !isInterviewPaused) {
                      handleCandidateAnswer(textInput);
                    }
                  }}
                  className="flex items-center gap-1.5 sm:gap-2"
                >
                  <textarea
                    rows={1}
                    value={textInput}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      if (!textInputStartTimeRef.current) textInputStartTimeRef.current = Date.now();
                      const delta = nextVal.length - textInput.length;
                      if (delta > maxBulkDeltaRef.current) {
                        maxBulkDeltaRef.current = delta;
                      }
                      setTextInput(nextVal);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (textInput.trim() && !isProcessingTurn && !isInterviewPaused) {
                          handleCandidateAnswer(textInput);
                        }
                      }
                    }}
                    onPaste={handlePaste}
                    placeholder={
                      isInterviewPaused
                        ? "Interview is paused..."
                        : isProcessingTurn
                        ? "Evaluating your response..."
                        : "Type your answer (Enter to send, Shift+Enter for new line)..."
                    }
                    disabled={isProcessingTurn || isInterviewPaused}
                    className="flex-1 min-w-0 min-h-[44px] sm:min-h-[38px] bg-slate-950 border border-slate-700 rounded-xl px-3 sm:px-4 py-2 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder-slate-500 disabled:opacity-50 resize-none max-h-24"
                  />
                  <button
                    type="submit"
                    disabled={!textInput.trim() || isProcessingTurn || isInterviewPaused}
                    aria-label="Send answer"
                    className="min-h-[44px] sm:min-h-[38px] px-3 sm:px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20 flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {isProcessingTurn ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="hidden sm:inline">Thinking...</span>
                      </>
                    ) : (
                      <>
                        <span className="hidden sm:inline">Send</span>
                        <Send className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnswerMode("voice_first")}
                    className="min-h-[44px] sm:min-h-[38px] px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-[11px] font-semibold shrink-0 cursor-pointer transition-colors"
                    title="Switch to Voice-Only Answering (Draft is preserved)"
                  >
                    Voice Mode
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Row 2 / Left on desktop: Essential Media Device Controls (44px+ Mobile Touch Targets) */}
          <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 sm:order-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsMicActive(!isMicActive)}
              className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2.5 sm:p-2 rounded-xl border transition-colors cursor-pointer ${
                isMicActive ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-rose-950 border-rose-800 text-rose-300"
              }`}
              title={isMicActive ? "Mute Microphone" : "Unmute Microphone"}
              aria-label={isMicActive ? "Mute Microphone" : "Unmute Microphone"}
            >
              {isMicActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={toggleCameraPreview}
              className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2.5 sm:p-2 rounded-xl border transition-colors cursor-pointer ${
                isCameraActive ? "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700" : "bg-rose-950 border-rose-800 text-rose-300"
              }`}
              title={cameraState.error || (isCameraActive ? "Disable Camera Preview" : "Enable Camera Preview")}
              aria-label={isCameraActive ? "Disable Camera Preview" : "Enable Camera Preview"}
            >
              {cameraState.streamState === "initializing" ? (
                <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              ) : isCameraActive ? (
                <Video className="w-4 h-4" />
              ) : (
                <VideoOff className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleScreenShare}
              className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2.5 sm:p-2 rounded-xl border transition-colors cursor-pointer ${
                isScreenSharing ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
              }`}
              title="Share Screen"
              aria-label="Share Screen"
            >
              <Share2 className="w-4 h-4" />
            </button>

            <button
              onClick={() => triggerReplayRef.current?.()}
              type="button"
              className="min-h-[44px] sm:min-h-0 flex items-center gap-1 px-3 sm:px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 transition-colors shadow-sm cursor-pointer shrink-0"
              aria-label="Replay interviewer audio"
              title="Replay the interviewer's voice out loud"
            >
              <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Replay</span>
            </button>

            {/* Mobile Pause Button */}
            <button
              type="button"
              onClick={togglePauseInterview}
              className={`sm:hidden min-h-[44px] min-w-[44px] flex items-center justify-center p-2 rounded-xl border transition-colors cursor-pointer ${
                isInterviewPaused
                  ? "bg-amber-500/20 border-amber-500 text-amber-300"
                  : "bg-slate-800 border-slate-700 text-slate-300"
              }`}
              title={isInterviewPaused ? "Resume Interview" : "Pause Interview"}
              aria-label={isInterviewPaused ? "Resume Interview" : "Pause Interview"}
            >
              {isInterviewPaused ? <Play className="w-4 h-4 fill-current text-amber-400" /> : <Pause className="w-4 h-4" />}
            </button>

            {/* Mobile Secondary End Button */}
            <button
              type="button"
              onClick={() => setShowEndModal(true)}
              className="sm:hidden min-h-[44px] flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-600/20 border border-rose-500/40 text-rose-300 font-bold text-xs cursor-pointer ml-auto"
              title="End Interview"
            >
              <PhoneOff className="w-3.5 h-3.5" />
              <span>End</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Cartesia Realtime Audio & Speech Recognition Engine (Disabled automatically in AI Collaboration / text-first mode) */}
      {hasStartedSession && integrityModeConfig.autoConnectVoice && activeMode !== "ai_collaboration" && (
        <div className="px-3 sm:px-6 py-0.5 bg-slate-950/90 border-t border-slate-800/80 z-20">
          <VoiceController
            minimal={true}
            interviewId={interviewId}
            isAssessmentActive={hasStartedSession && assessmentState === "ACTIVE_INTERVIEW" && !isInterviewPaused}
            onCandidateSpeechStart={() => {
              setConversationState("RECORDING_RESPONSE");
              setPipelineState("CANDIDATE_SPEAKING");
            }}
            onCandidateSpeechEnd={handleCandidateAnswer}
            onCandidateSpeechReset={handleCandidateSpeechReset}
            onFinishAnswerRef={finishAnswerRef}
            onRecordingStateChange={setRecordingState}
            onPartialTranscriptChange={setLivePartialTranscript}
            onAudioEnergyChange={setMicAudioEnergy}
            onInterruptionDetected={() => {
              setPipelineState("INTERRUPTED");
              handleInterruption();
            }}
            isAiSpeaking={isAiSpeaking}
            isWelcomePlaying={isWelcomePlaying}
            isMicActive={isMicActive && !isInterviewPaused}
            onAiSpeechStart={() => {
              setIsAiSpeaking(true);
              setConversationState("SPEAKING_RESPONSE");
              setPipelineState("TTS_PLAYING");
            }}
            onAiSpeechEnd={() => {
              setIsAiSpeaking(false);
              setIsWelcomePlaying(false);
              setSpeechTextToPlay(null);
              setSpeechEvent(null);
              setConversationState("WAITING_FOR_CANDIDATE");
              setPipelineState("WAITING_FOR_CANDIDATE");
              setBehaviorState("LISTENING");
              setEmotion("attentive");
              setGaze("CANDIDATE");
            }}
            onAnalyserReady={setAudioAnalyser}
            speechTextToPlay={speechTextToPlay}
            speechEvent={speechEvent}
            interviewerGender={gender}
            onTriggerReplayRef={triggerReplayRef}
            elapsedSecondsProvider={() =>
              Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000))
            }
            onManagedAgentTranscript={(candidateText) => {
              const sec = Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000));
              setLivePartialTranscript("");
              const cleanCand = (candidateText || "").trim();
              if (!cleanCand) return;
              setTranscript((prev) => {
                const lastCand = [...prev].reverse().find((t) => t.role === "candidate");
                if (lastCand && lastCand.text.trim() === cleanCand) return prev;
                return [
                  ...prev,
                  {
                    id: `ma_cand_${Date.now()}`,
                    role: "candidate",
                    speaker: "Candidate",
                    text: cleanCand,
                    timestampSeconds: sec,
                  },
                ];
              });
              const instantSwitch = detectNaturalLanguageRoundSwitch(
                cleanCand,
                activeModeRef.current,
                roundStateRef.current?.previousRound || null
              );
              if (instantSwitch && instantSwitch.confidence === "HIGH" && instantSwitch.targetRound) {
                void handleRoundTransition(instantSwitch.targetRound, {
                  forceNewProblem: instantSwitch.forceNewProblem,
                  focusArea: instantSwitch.focusArea,
                  difficultyOverride: instantSwitch.difficultyOverride,
                  source: "voice_turn",
                  speakAck: true,
                });
              }
            }}
            onManagedAgentResponse={(interviewerText) => {
              const safeText = sanitizeInterviewerSpokenText(interviewerText);
              if (!safeText.trim()) return;
              const sec = Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000));
              setTranscript((prev) => {
                const lastAi = [...prev].reverse().find((t) => t.role === "interviewer");
                if (lastAi && lastAi.text.trim() === safeText.trim()) return prev;
                return [
                  ...prev,
                  {
                    id: `ma_ai_${Date.now()}`,
                    role: "interviewer",
                    speaker: currentInterviewerName,
                    text: safeText,
                    timestampSeconds: sec,
                  },
                ];
              });
            }}
            onManagedAgentModeSwitch={(mode, payload) => {
              if (payload) {
                applyAuthoritativeRoundPayload(payload);
              } else {
                setActiveMode(mode);
              }
            }}
            onTransportModeChange={setVoiceTransportMode}
            liveContextProvider={() => ({
              activeMode: activeModeRef.current,
              workspaceVersion: workspaceVersionRef.current,
              codeState: latestCodeDraftRef.current
                ? { ...latestCodeDraftRef.current }
                : null,
              whiteboardState: latestWhiteboardRef.current
                ? { ...latestWhiteboardRef.current, updatedAtIso: new Date().toISOString() }
                : null,
            })}
          />
        </div>
      )}

      {/* Session Controls & Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm sm:text-base font-bold text-white">Interview Controls & Configuration</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Section 1: Answer Delivery Mode */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-indigo-400" />
                <span>Response Delivery Mode</span>
              </label>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setAnswerMode("voice_first")}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                    answerMode === "voice_first"
                      ? "bg-emerald-950/40 border-emerald-500/60 text-slate-200"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-300"
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                    answerMode === "voice_first" ? "border-emerald-400 bg-emerald-500/20" : "border-slate-700"
                  }`}>
                    {answerMode === "voice_first" && <div className="w-2 h-2 rounded-full bg-emerald-400" />}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">Voice-First Mode (Recommended)</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      Answers are given verbally through your microphone. Disables chat typing to test genuine conversational clarity.
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setAnswerMode("allow_text")}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                    answerMode === "allow_text"
                      ? "bg-indigo-950/40 border-indigo-500/60 text-slate-200"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-300"
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                    answerMode === "allow_text" ? "border-indigo-400 bg-indigo-500/20" : "border-slate-700"
                  }`}>
                    {answerMode === "allow_text" && <div className="w-2 h-2 rounded-full bg-indigo-400" />}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">Allow Keyboard Typing</span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      Allows typing answers in text box. Note: Clipboard paste events are automatically recorded in your integrity audit.
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Section 2: Telemetry & Pipeline Diagnostics */}
            <div className="pt-2 border-t border-slate-800 space-y-2 text-[11px] text-slate-400">
              <div className="flex justify-between items-center py-1">
                <span>Assigned Interviewer:</span>
                <span className="font-semibold text-slate-200">
                  {currentInterviewerName} ({gender === "male" ? "Male" : "Female"} Voice)
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span>Microphone Status:</span>
                <span className={`font-mono font-semibold ${isMicActive ? "text-emerald-400" : "text-rose-400"}`}>
                  {isMicActive ? "Active" : "Muted"}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span>Camera Status:</span>
                <span className={`font-mono font-semibold ${isCameraActive ? "text-emerald-400" : "text-slate-400"}`}>
                  {isCameraActive ? "Streaming" : "Off"}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span>Voice Pipeline:</span>
                <span className="font-mono text-emerald-400 font-semibold">Sonic-3.6 Ultra-Low Latency</span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsSettingsOpen(false);
                  setShowEndModal(true);
                }}
                className="px-4 py-2.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/80 border border-rose-800/60 text-rose-300 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>End Session</span>
              </button>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Close Settings
              </button>
            </div>
          </div>
        </div>
      )}

      {/* End Interview Confirmation Modal */}
      {showEndModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <PhoneOff className="w-6 h-6" />
            </div>

            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">End Interview Session?</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Ending will conclude your live dialogue and generate your evidence-based technical evaluation report and remediation plan.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowEndModal(false)}
                disabled={isEnding}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Continue Interview
              </button>
              <button
                type="button"
                onClick={handleConfirmEnd}
                disabled={isEnding}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all shadow-lg shadow-rose-600/30 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>{isEnding ? "Concluding..." : "End Call Now"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Developer Diagnostics Drawer */}
      <DeveloperDiagnosticsDrawer
        isOpen={isDiagnosticsOpen}
        onClose={() => setIsDiagnosticsOpen(false)}
        cameraState={cameraState}
        authoritativeState={authoritativeState}
        recordingState={recordingState}
        partialTranscript={livePartialTranscript}
        interviewerGender={gender}
        isAiSpeaking={isAiSpeaking}
        transcripts={transcript}
        activeTurnId={activeTurnIdRef.current}
        elapsedSeconds={Math.max(0, Math.floor((Date.now() - sessionStartTimeRef.current) / 1000))}
        durationMinutes={durationMinutes}
        integrityViolationsCount={integrityViolationsCount}
      />
    </div>
  );
};
