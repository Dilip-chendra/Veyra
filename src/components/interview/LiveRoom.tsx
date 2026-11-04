"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { PhotorealisticAvatar } from "@/components/avatar/PhotorealisticAvatar";
import { CodeEditorPane } from "@/components/coding/CodeEditorPane";
import { SystemDesignCanvas } from "@/components/whiteboard/SystemDesignCanvas";
import { VoiceController, playWebAudioChime, SpeechEvent } from "@/components/voice/VoiceController";
import { TimerDisplay } from "./TimerDisplay";
import { LiveTranscript, TranscriptItem } from "./LiveTranscript";
import { HumanTakeoverBar } from "./HumanTakeoverBar";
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
  Volume2,
  AlertTriangle,
  CheckCircle,
} from "lucide-react";
import { BehaviorState, Emotion, GazeTarget, GestureType, InterviewTurnResponse, CodeRunResult, WhiteboardGraph } from "@/types";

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
}

export const LiveRoom: React.FC<LiveRoomProps> = ({
  interviewId,
  roleTitle,
  durationMinutes,
  initialQuestion = "Welcome. I've reviewed your background for this role. To kick off our session, walk me through the most technically challenging project you've led recently and what specific trade-offs you made.",
  interviewerGender,
  interviewerName,
  interviewerTitle,
  isEmployerReview = false,
  initialTranscript,
}) => {
  const router = useRouter();

  // Mode: "avatar" | "coding" | "whiteboard" | "screen"
  const [activeMode, setActiveMode] = useState<"avatar" | "coding" | "whiteboard" | "screen">("avatar");

  // Interviewer Persona selection (strictly honor interviewerGender if provided)
  const [gender, setGender] = useState<"female" | "male">(
    interviewerGender || (interviewerName?.toLowerCase().includes("marcus") ? "male" : "female")
  );
  const [personaNotice, setPersonaNotice] = useState<string | null>(null);
  const currentInterviewerName = gender === "male" ? "Marcus Vance" : "Elena Rostova";
  const currentInterviewerTitle = gender === "male" ? "Senior Engineering Director" : "VP of Engineering & Principal Technical Architect";

  const handlePersonaToggle = async () => {
    const nextGender = gender === "female" ? "male" : "female";
    setGender(nextGender);
    const nextName = nextGender === "male" ? "Marcus Vance" : "Elena Rostova";
    setPersonaNotice(`Switched interviewer to ${nextName}`);
    setTimeout(() => setPersonaNotice(null), 3500);

    try {
      await fetch(`/api/interviews/${interviewId}/switch-interviewer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gender: nextGender,
          targetPersona: nextGender === "male" ? "marcus" : "elena",
        }),
      });
    } catch (e) {
      console.warn("[LiveRoom] Persona switch persistence warning:", e);
    }
  };

  // Session Connection & Audio Unlocking
  const [hasStartedSession, setHasStartedSession] = useState<boolean>(false);
  const [isSessionTerminated, setIsSessionTerminated] = useState<boolean>(false);
  const sessionStartTimeRef = useRef<number>(Date.now());

  // Media states
  const [isMicActive, setIsMicActive] = useState<boolean>(true);
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [isScreenSharing, setIsScreenSharing] = useState<boolean>(false);
  const [mobileWorkspaceTab, setMobileWorkspaceTab] = useState<"workspace" | "avatar">("workspace");
  const candidateVideoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);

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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
    if (!isCameraActive) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (candidateVideoRef.current) {
          candidateVideoRef.current.srcObject = stream;
        }
        setIsCameraActive(true);
      } catch {
        setIsCameraActive(false);
      }
    } else {
      if (candidateVideoRef.current && candidateVideoRef.current.srcObject) {
        const s = candidateVideoRef.current.srcObject as MediaStream;
        s.getTracks().forEach((t) => t.stop());
        candidateVideoRef.current.srcObject = null;
      }
      setIsCameraActive(false);
    }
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

  // Transcript state
  const isResumedSession = Boolean(initialTranscript && initialTranscript.length > 1);
  const [isTranscriptOpen, setIsTranscriptOpen] = useState<boolean>(false);
  const [transcript, setTranscript] = useState<TranscriptItem[]>(
    initialTranscript && initialTranscript.length > 0
      ? initialTranscript
      : [
          {
            id: "init",
            role: "interviewer",
            speaker: currentInterviewerName,
            text: initialQuestion,
            timestampSeconds: 0,
          },
        ]
  );

  // Human Takeover state
  const [isHumanInControl, setIsHumanInControl] = useState<boolean>(false);

  // Audio Replay Ref
  const triggerReplayRef = useRef<(() => void) | null>(null);

  // 1. Candidate Camera Stream
  useEffect(() => {
    let videoStream: MediaStream | null = null;
    const startCamera = async () => {
      if (isCameraActive) {
        try {
          videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
          if (candidateVideoRef.current) {
            candidateVideoRef.current.srcObject = videoStream;
          }
        } catch {
          setIsCameraActive(false);
        }
      } else {
        if (candidateVideoRef.current && candidateVideoRef.current.srcObject) {
          const s = candidateVideoRef.current.srcObject as MediaStream;
          s.getTracks().forEach(t => t.stop());
          candidateVideoRef.current.srcObject = null;
        }
      }
    };
    startCamera();
    return () => {
      if (videoStream) videoStream.getTracks().forEach((t) => t.stop());
      if (candidateVideoRef.current && candidateVideoRef.current.srcObject) {
        const s = candidateVideoRef.current.srcObject as MediaStream;
        s.getTracks().forEach((t) => t.stop());
        candidateVideoRef.current.srcObject = null;
      }
    };
  }, [isCameraActive]);

  // Overall component unmount cleanup: stop all camera and screen tracks immediately
  useEffect(() => {
    return () => {
      if (candidateVideoRef.current && candidateVideoRef.current.srcObject) {
        const s = candidateVideoRef.current.srcObject as MediaStream;
        s.getTracks().forEach((t) => t.stop());
        candidateVideoRef.current.srcObject = null;
      }
      if (screenVideoRef.current && screenVideoRef.current.srcObject) {
        const s = screenVideoRef.current.srcObject as MediaStream;
        s.getTracks().forEach((t) => t.stop());
        screenVideoRef.current.srcObject = null;
      }
    };
  }, []);

  // 2. Screen Sharing
  const toggleScreenShare = async () => {
    if (!isScreenSharing) {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        if (screenVideoRef.current) {
          screenVideoRef.current.srcObject = stream;
        }
        setIsScreenSharing(true);
        setActiveMode("screen");
        stream.getVideoTracks()[0].onended = () => {
          setIsScreenSharing(false);
          setActiveMode("avatar");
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

  // 3. User Starts / Connects Session (Unlocks browser audio policy)
  const handleStartSession = () => {
    if (hasStartedSession) return;
    // Unfreeze audio engine and play chime
    playWebAudioChime();
    try {
      (window as unknown as { __veyraResumeAudio?: () => Promise<void> }).__veyraResumeAudio?.();
    } catch {}

    const initTurnId = `init_${Date.now()}`;
    activeTurnIdRef.current = initTurnId;
    setHasStartedSession(true);
    setIsWelcomePlaying(true);
    sessionStartTimeRef.current = Date.now();
    setBehaviorState("INTRODUCING");
    setEmotion("warm");
    setGaze("CANDIDATE");
    const activePromptToSpeak =
      transcript.length > 0 && transcript[transcript.length - 1].role === "interviewer"
        ? transcript[transcript.length - 1].text
        : initialQuestion;

    setSpeechEvent({
      turnId: initTurnId,
      text: activePromptToSpeak,
      timestamp: Date.now(),
    });
    setSpeechTextToPlay(activePromptToSpeak);
  };

  // Realtime Conversation Pipeline State
  const [pipelineState, setPipelineState] = useState<
    "WAITING_FOR_CANDIDATE" | "CANDIDATE_SPEAKING" | "UNDERSTANDING" | "RESPONDING" | "TTS_PLAYING" | "INTERRUPTED"
  >("WAITING_FOR_CANDIDATE");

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
    setBehaviorState("QUESTIONING");
  }, [currentInterviewerName]);

  // 4. Process Candidate Answer & Invoke Turn API
  const handleCandidateAnswer = useCallback(
    async (
      answerText: string,
      extraContext?: {
        codeState?: { code?: string; testResults?: string; language?: string; hasErrors?: boolean };
        whiteboardState?: { nodes?: any[]; edges?: any[] };
      }
    ) => {
      const trimmed = answerText.trim();
      if (!trimmed || isProcessingTurn) return;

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
      setPipelineState("UNDERSTANDING");
      setBehaviorState("THINKING");
      setEmotion("thoughtful");
      setGaze("UP_THINKING");

      // Auto-recovery timeout in case network stalls (15s)
      turnRecoveryTimerRef.current = setTimeout(() => {
        if (activeTurnIdRef.current === turnId) {
          setIsProcessingTurn(false);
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
            codeState: extraContext?.codeState,
            whiteboardState: extraContext?.whiteboardState,
            interviewerGender: gender,
            interviewerName: currentInterviewerName,
          }),
        });

        // If turn was superseded while fetch was in flight, discard response
        if (activeTurnIdRef.current !== turnId) {
          console.log("[LiveRoom] Dropping response for superseded turn:", turnId);
          return;
        }

        if (!res.ok) {
          throw new Error("Failed to evaluate turn");
        }

        const data: InterviewTurnResponse = await res.json();

        // Check again after JSON parsing
        if (activeTurnIdRef.current !== turnId) return;

        // Anti-JSON Guard for Spoken Question: Guarantee clean natural speech
        let cleanSpokenText = data.question;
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
        setPipelineState("RESPONDING");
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
    [interviewId, isProcessingTurn, currentInterviewerName]
  );

  // Stop all local media tracks (camera, screen, mic, Cartesia TTS/STT)
  const stopAllMediaTracks = () => {
    try {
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
    setIsEnding(true);
    setIsSessionTerminated(true);
    stopAllMediaTracks();
    try {
      await fetch(`/api/interviews/${interviewId}/complete`, { method: "POST" });
    } catch (e) {
      console.error("Failed to complete interview:", e);
    }
    // Hard navigate to ensure browser cleanly tears down any remaining media device locks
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
    <div className="flex flex-col h-screen bg-slate-950 text-slate-100 overflow-hidden select-none">
      {/* Human Recruiter Takeover Bar if authorized */}
      {isEmployerReview && (
        <HumanTakeoverBar
          interviewId={interviewId}
          isHumanControl={isHumanInControl}
          onTakeoverToggled={setIsHumanInControl}
        />
      )}

      {/* Top Header Bar */}
      <header className="flex items-center justify-between px-3 sm:px-6 py-2 sm:py-3 bg-slate-900 border-b border-slate-800 z-20 flex-wrap gap-2">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-100 tracking-tight">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
            <span className="hidden sm:inline">Veyrai Live</span>
            <span className="sm:hidden">Live</span>
          </div>
          <span className="text-slate-700 hidden sm:inline">|</span>
          <span className="text-xs text-slate-300 font-medium truncate max-w-[120px] sm:max-w-[280px]">{roleTitle}</span>
        </div>

        {/* Center Workspace Mode Switcher */}
        <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 order-3 sm:order-2 w-full sm:w-auto">
          {[
            { id: "avatar", label: "Face-to-Face", shortLabel: "Face", icon: User },
            { id: "coding", label: "Live Coding", shortLabel: "Code", icon: Code },
            { id: "whiteboard", label: "System Design", shortLabel: "Design", icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveMode(tab.id as any)}
                className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex-1 sm:flex-initial justify-center ${
                  activeMode === tab.id
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Right Tools: Timer & End Session */}
        <div className="flex items-center gap-2 sm:gap-4 order-2 sm:order-3">
          <TimerDisplay
            initialMinutes={durationMinutes}
            isActive={hasStartedSession}
            startedAt={sessionStartTimeRef.current}
            onTimeExpired={handleTimeExpired}
          />

          <button
            onClick={() => setIsTranscriptOpen(!isTranscriptOpen)}
            className={`p-2 rounded-xl border transition-colors ${
              isTranscriptOpen ? "bg-indigo-950 border-indigo-600 text-indigo-300" : "bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200"
            }`}
            title="Toggle Live Transcript Drawer"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowEndModal(true)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 text-rose-300 hover:text-white rounded-xl text-xs font-bold transition-all"
          >
            <PhoneOff className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">End Interview</span>
          </button>
        </div>
      </header>

      {/* Dedicated Non-Overlapping Interview Status & Audio Telemetry Bar */}
      <div className="px-3 sm:px-6 py-2 bg-slate-950/95 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5 z-10 shrink-0">
        {/* Left: Active Interviewer Persona Badge & Quick Switch */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span className="font-semibold text-slate-200">{currentInterviewerName}</span>
            <span className="text-slate-500 hidden md:inline">• {currentInterviewerTitle}</span>
          </div>

          <button
            type="button"
            onClick={handlePersonaToggle}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-950/40 hover:bg-indigo-900/50 border border-indigo-800/50 text-[11px] font-medium text-indigo-300 transition-colors cursor-pointer"
            title="Switch interviewer persona"
          >
            <Users className="w-3 h-3" />
            <span>Switch Persona</span>
          </button>
        </div>

        {/* Center: Dedicated Microphone & Conversational State Indicator (Never hovers over tools or code) */}
        <div className="flex items-center">
          {!hasStartedSession ? (
            <div className="px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-400 text-xs font-semibold flex items-center gap-2 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-slate-500" />
              <span className="font-mono text-[11px] tracking-wide uppercase">Studio Initializing • Click Start When Ready</span>
            </div>
          ) : !isMicActive ? (
            <div className="px-3.5 py-1 rounded-full bg-rose-950/80 border border-rose-800/70 text-rose-300 text-xs font-semibold flex items-center gap-2 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              <span className="font-mono text-[11px] tracking-wide uppercase">Microphone Muted</span>
            </div>
          ) : micPermissionState === "DENIED" ? (
            <div className="px-3.5 py-1 rounded-full bg-amber-950/80 border border-amber-800/70 text-amber-300 text-xs font-semibold flex items-center gap-2 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
              <span className="font-mono text-[11px] tracking-wide uppercase">Microphone Blocked By Browser</span>
            </div>
          ) : (
            <div
              className={`px-3.5 py-1 rounded-full border shadow-sm flex items-center gap-2 text-xs font-semibold transition-all duration-300 ${
                pipelineState === "CANDIDATE_SPEAKING"
                  ? "bg-sky-950/80 border-sky-500/60 text-sky-200 shadow-sky-500/20"
                  : pipelineState === "UNDERSTANDING" || pipelineState === "RESPONDING"
                  ? "bg-amber-950/80 border-amber-500/60 text-amber-200 shadow-amber-500/20"
                  : pipelineState === "TTS_PLAYING"
                  ? "bg-emerald-950/80 border-emerald-500/60 text-emerald-200 shadow-emerald-500/20"
                  : pipelineState === "INTERRUPTED"
                  ? "bg-rose-950/80 border-rose-500/60 text-rose-200 shadow-rose-500/20"
                  : "bg-slate-900/90 border-slate-700/70 text-slate-300"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  pipelineState === "CANDIDATE_SPEAKING"
                    ? "bg-sky-400 animate-ping"
                    : pipelineState === "UNDERSTANDING" || pipelineState === "RESPONDING"
                    ? "bg-amber-400 animate-pulse"
                    : pipelineState === "TTS_PLAYING"
                    ? "bg-emerald-400 animate-pulse"
                    : pipelineState === "INTERRUPTED"
                    ? "bg-rose-400"
                    : "bg-emerald-500"
                }`}
              />
              <span className="font-mono text-[11px] uppercase tracking-wider">
                {pipelineState === "CANDIDATE_SPEAKING"
                  ? "Listening to You • Speak Freely"
                  : pipelineState === "UNDERSTANDING"
                  ? "Analyzing Your Response..."
                  : pipelineState === "RESPONDING"
                  ? "Formulating Next Probe..."
                  : pipelineState === "TTS_PLAYING"
                  ? `${currentInterviewerName} Speaking`
                  : pipelineState === "INTERRUPTED"
                  ? "Interruption Detected"
                  : "Microphone Active • Ready"}
              </span>
            </div>
          )}
        </div>

        {/* Right: Environment & Audio Pipeline Health */}
        <div className="hidden md:flex items-center gap-2 text-[11px] text-slate-400">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900/80 border border-slate-800 font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            <span>Voice & Audio Synced</span>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-900/80 border border-slate-800 font-mono">
            <span className="text-slate-500">Mode:</span>
            <span className="text-slate-300 uppercase font-semibold">
              {activeMode === "avatar" ? "Face-to-Face" : activeMode === "coding" ? "Live Coding" : "System Design"}
            </span>
          </div>
        </div>
      </div>

      {/* Main Studio Viewport */}
      <main className="flex-1 relative flex overflow-hidden min-h-0">
        {/* Workspace Canvas (Full width or split) */}
        <div className="flex-1 relative bg-slate-950 flex min-h-0 overflow-hidden">
          {/* Mode 1: Face-to-Face Photorealistic Human Interviewer */}
          {activeMode === "avatar" && (
            <div className="flex-1 min-h-0 relative w-full h-full p-2 sm:p-4 flex flex-col justify-center items-center overflow-hidden">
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
                currentQuestionText={speechTextToPlay || transcript[transcript.length - 1]?.text}
                onPersonaToggle={handlePersonaToggle}
                onReplayAudio={() => triggerReplayRef.current?.()}
                className="w-full h-full max-w-5xl"
              />
            </div>
          )}

          {/* Mode 2: Live Coding Split-Screen */}
          {activeMode === "coding" && (
            <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 h-full min-h-0 overflow-hidden p-2 sm:p-3 gap-2 sm:gap-3">
              {/* Responsive Sub-Toggle on mobile/tablet screens (< lg) */}
              <div className="lg:hidden flex items-center justify-center p-1 bg-slate-900 rounded-xl border border-slate-800 shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => setMobileWorkspaceTab("workspace")}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    mobileWorkspaceTab === "workspace"
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Code className="w-3.5 h-3.5" />
                  <span>Code Editor</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileWorkspaceTab("avatar")}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    mobileWorkspaceTab === "avatar"
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Interviewer Video</span>
                </button>
              </div>

              {/* Left 4 Cols on lg+: Avatar Preview for Continuous Eye Contact */}
              <div className={`lg:col-span-4 h-full min-h-0 flex-col gap-3 ${mobileWorkspaceTab === "avatar" ? "flex" : "hidden lg:flex"}`}>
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
                    onReplayAudio={() => triggerReplayRef.current?.()}
                    className="w-full h-full"
                  />
                </div>
              </div>

              {/* Right 8 Cols on lg+: Monaco Code Editor */}
              <div className={`lg:col-span-8 h-full min-h-0 rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl flex-col ${mobileWorkspaceTab === "workspace" ? "flex" : "hidden lg:flex"}`}>
                <CodeEditorPane
                  onCodeExecuted={(_code: string, _lang: string, res: CodeRunResult) => {
                    handleCandidateAnswer(`I executed my code. Output: ${res.stdout || res.stderr}`, {
                      codeState: {
                        code: _code,
                        language: _lang,
                        testResults: res.stdout || res.stderr,
                        hasErrors: res.exitCode !== 0,
                      },
                    });
                  }}
                />
              </div>
            </div>
          )}

          {/* Mode 3: System Design Whiteboard */}
          {activeMode === "whiteboard" && (
            <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 h-full min-h-0 overflow-hidden p-2 sm:p-3 gap-2 sm:gap-3">
              {/* Responsive Sub-Toggle on mobile/tablet screens (< lg) */}
              <div className="lg:hidden flex items-center justify-center p-1 bg-slate-900 rounded-xl border border-slate-800 shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => setMobileWorkspaceTab("workspace")}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    mobileWorkspaceTab === "workspace"
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Whiteboard Canvas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileWorkspaceTab("avatar")}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 ${
                    mobileWorkspaceTab === "avatar"
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Interviewer Video</span>
                </button>
              </div>

              {/* Left 4 Cols on lg+: Avatar Preview */}
              <div className={`lg:col-span-4 h-full min-h-0 flex-col gap-3 ${mobileWorkspaceTab === "avatar" ? "flex" : "hidden lg:flex"}`}>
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
                    onReplayAudio={() => triggerReplayRef.current?.()}
                    className="w-full h-full"
                  />
                </div>
              </div>

              {/* Right 8 Cols on lg+: Whiteboard Canvas */}
              <div className={`lg:col-span-8 h-full min-h-0 rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl flex-col ${mobileWorkspaceTab === "workspace" ? "flex" : "hidden lg:flex"}`}>
                <SystemDesignCanvas
                  onArchitectureSubmitted={(_graph: WhiteboardGraph) => {
                    handleCandidateAnswer("I have updated and submitted my system architecture diagram.", {
                      whiteboardState: _graph,
                    });
                  }}
                />
              </div>
            </div>
          )}

          {/* Mode 4: Screen Share Viewport */}
          {activeMode === "screen" && (
            <div className="flex-1 relative flex items-center justify-center p-4">
              <video
                ref={screenVideoRef}
                autoPlay
                playsInline
                className="max-h-full max-w-full rounded-2xl border border-indigo-500/50 shadow-2xl"
              />
            </div>
          )}

          {/* Candidate PIP Video (Bottom Left) */}
          <div className="absolute bottom-3 left-3 sm:bottom-6 sm:left-6 z-20 w-32 sm:w-44 aspect-video bg-slate-900/90 backdrop-blur-md rounded-xl sm:rounded-2xl border border-slate-800 overflow-hidden shadow-2xl group transition-all hover:scale-105 pointer-events-auto">
            <video
              ref={candidateVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${!isCameraActive ? "hidden" : ""}`}
            />
            {!isCameraActive && (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 gap-1">
                <VideoOff className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="text-[9px] sm:text-[10px]">Camera Disabled</span>
              </div>
            )}
            <div className="absolute bottom-1.5 left-1.5 sm:bottom-2 sm:left-2 px-1.5 sm:px-2 py-0.5 rounded-md bg-slate-950/80 text-[9px] sm:text-[10px] text-slate-300 font-medium">
              You
            </div>
          </div>
        </div>

        {/* Live Transcript Drawer */}
        <LiveTranscript
          isOpen={isTranscriptOpen}
          onClose={() => setIsTranscriptOpen(false)}
          transcript={transcript}
        />
      </main>

      {/* Bottom Communication & Media Control Bar */}
      <footer className="px-3 sm:px-6 py-2.5 sm:py-3.5 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 sm:gap-4 z-20 shrink-0">
        {/* Left: AV Device Toggles */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsMicActive(!isMicActive)}
            className={`p-2.5 rounded-xl border transition-colors ${
              isMicActive ? "bg-slate-800 border-slate-700 text-slate-200" : "bg-rose-950 border-rose-800 text-rose-300"
            }`}
            title={isMicActive ? "Mute Microphone" : "Unmute Microphone"}
          >
            {isMicActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setIsCameraActive(!isCameraActive)}
            className={`p-2.5 rounded-xl border transition-colors ${
              isCameraActive ? "bg-slate-800 border-slate-700 text-slate-200" : "bg-rose-950 border-rose-800 text-rose-300"
            }`}
            title={isCameraActive ? "Disable Camera" : "Enable Camera"}
          >
            {isCameraActive ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
          </button>

          <button
            onClick={toggleScreenShare}
            className={`p-2.5 rounded-xl border transition-colors ${
              isScreenSharing ? "bg-indigo-600 border-indigo-500 text-white" : "bg-slate-800 border-slate-700 text-slate-300"
            }`}
            title="Share Screen"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Live Text / Speech Input */}
        <div className="flex-1 max-w-2xl">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCandidateAnswer(textInput);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Speak naturally via microphone, or type your response here..."
              disabled={isProcessingTurn}
              className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder-slate-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || isProcessingTurn}
              className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-indigo-600/20 flex items-center gap-1.5"
            >
              <span>Send</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>

        {/* Right: Speaking Status Indicator & Quick Replay */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => triggerReplayRef.current?.()}
            type="button"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors shadow-sm"
            title="Replay or test the interviewer's voice out loud"
          >
            <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>Replay Voice</span>
          </button>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-300">
            <span
              className={`w-2 h-2 rounded-full ${
                pipelineState === "TTS_PLAYING"
                  ? "bg-emerald-400 animate-ping"
                  : pipelineState === "UNDERSTANDING" || pipelineState === "RESPONDING"
                  ? "bg-amber-400 animate-pulse"
                  : pipelineState === "CANDIDATE_SPEAKING"
                  ? "bg-sky-400 animate-ping"
                  : "bg-slate-600"
              }`}
            />
            <span>
              {pipelineState === "TTS_PLAYING"
                ? "Interviewer Speaking"
                : pipelineState === "UNDERSTANDING"
                ? "Understanding Response..."
                : pipelineState === "RESPONDING"
                ? "Formulating Next Probe..."
                : pipelineState === "CANDIDATE_SPEAKING"
                ? "Listening to You..."
                : pipelineState === "INTERRUPTED"
                ? "Interrupted"
                : "Waiting for Candidate"}
            </span>
          </div>
        </div>
      </footer>

      {/* Cartesia Realtime Audio & Speech Recognition HUD */}
      {hasStartedSession && (
        <div className="px-6 py-2 bg-slate-950/90 border-t border-slate-800/80 z-20">
          <VoiceController
            onCandidateSpeechStart={() => setPipelineState("CANDIDATE_SPEAKING")}
            onCandidateSpeechEnd={handleCandidateAnswer}
            onInterruptionDetected={() => {
              setPipelineState("INTERRUPTED");
              handleInterruption();
            }}
            isAiSpeaking={isAiSpeaking}
            isWelcomePlaying={isWelcomePlaying}
            isMicActive={isMicActive}
            onAiSpeechStart={() => {
              setIsAiSpeaking(true);
              setPipelineState("TTS_PLAYING");
            }}
            onAiSpeechEnd={() => {
              setIsAiSpeaking(false);
              setIsWelcomePlaying(false);
              setSpeechTextToPlay(null);
              setSpeechEvent(null);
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
          />
        </div>
      )}

      {/* Persona Switch Live Notification */}
      {personaNotice && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-indigo-950/90 border border-indigo-500/80 rounded-full shadow-2xl text-xs font-semibold text-indigo-200 backdrop-blur-md animate-in fade-in slide-in-from-top-2 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
          <span>{personaNotice}</span>
        </div>
      )}

      {/* Initial Autoplay Unlock Overlay (If session not started) */}
      {!hasStartedSession && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl text-center space-y-6 animate-in fade-in zoom-in-95">
            <div className="w-16 h-16 mx-auto rounded-full bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shadow-xl">
              <Sparkles className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-bold text-white">
                {isResumedSession ? "Resume Your Interview Session" : "Your Interview Room is Ready"}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {isResumedSession
                  ? `Reconnecting with ${currentInterviewerName} (${currentInterviewerTitle}). Your previous turns and context have been preserved.`
                  : `Meet ${currentInterviewerName} (${currentInterviewerTitle}). Your microphone and optional camera will be connected for real-time natural dialogue.`}
              </p>
            </div>

            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 text-left space-y-3 text-xs text-slate-300">
              <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                <CheckCircle className="w-4 h-4 shrink-0" />
                <span>HD Photorealistic Human Rig Active</span>
              </div>

              {/* Dynamic Real Microphone Status */}
              {micPermissionState === "GRANTED" ? (
                <div className="flex items-center gap-2 text-emerald-400 font-semibold">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>Microphone Access Granted (VAD connects on start)</span>
                </div>
              ) : micPermissionState === "DENIED" ? (
                <div className="space-y-1.5 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300">
                  <div className="flex items-center gap-2 font-bold text-rose-400">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Microphone Permission Denied</span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-normal">
                    Your browser has blocked microphone access. Click the site settings/lock icon in your URL bar to allow microphone access, then click &ldquo;Retry Permission&rdquo;. You can also practice using the live code editor and interactive text chat.
                  </p>
                  <button
                    type="button"
                    onClick={requestMicPermission}
                    disabled={micChecking}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-[10px] font-semibold transition-colors"
                  >
                    {micChecking ? "Checking..." : "Retry Permission"}
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <div className="flex items-center gap-2 text-indigo-300 font-medium">
                    <Mic className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>Microphone will connect upon starting</span>
                  </div>
                  <button
                    type="button"
                    onClick={requestMicPermission}
                    disabled={micChecking}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold transition-colors"
                  >
                    {micChecking ? "Testing..." : "Test Mic"}
                  </button>
                </div>
              )}

              {/* Optional Camera Consent & Preview */}
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center gap-2 text-slate-300">
                  <Video className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Camera: <strong className={isCameraActive ? "text-emerald-400" : "text-slate-400"}>{isCameraActive ? "Preview Active" : "Off (Optional)"}</strong></span>
                </div>
                <button
                  type="button"
                  onClick={toggleCameraPreview}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
                    isCameraActive
                      ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {isCameraActive ? "Turn Off Camera" : "Enable Camera Preview"}
                </button>
              </div>

              <div className="flex items-center gap-2 text-slate-400 pt-1">
                <span>• Role: <strong className="text-slate-200">{roleTitle}</strong></span>
              </div>
              <div className="flex items-center gap-2 text-slate-400">
                <span>• Duration: <strong className="text-slate-200">{durationMinutes} Minutes (Countdown begins on start)</strong></span>
              </div>
            </div>

            <button
              onClick={handleStartSession}
              className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold transition-all shadow-xl shadow-indigo-600/30 flex items-center justify-center gap-2 group"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>{isResumedSession ? "Resume Live Interview" : "Begin Live Interview"}</span>
            </button>
          </div>
        </div>
      )}

      {/* End Interview Confirmation Modal */}
      {showEndModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-bold text-white">End this interview session?</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Ending will conclude the live dialogue and generate your comprehensive evidence-based scorecard and personalized remediation curriculum.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowEndModal(false)}
                disabled={isEnding}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Continue Interview
              </button>
              <button
                onClick={handleConfirmEnd}
                disabled={isEnding}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-all shadow-lg shadow-rose-600/20"
              >
                {isEnding ? "Generating Report..." : "End Interview"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
