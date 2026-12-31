"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { AlertCircle, Mic, MicOff, Volume2, Loader2 } from "lucide-react";
import { useCartesiaTTS } from "@/hooks/useCartesiaTTS";
import { useCartesiaSTT } from "@/hooks/useCartesiaSTT";
import { useCartesiaManagedAgent } from "@/hooks/useCartesiaManagedAgent";
import { AudioIsolationService } from "@/lib/services/audioIsolationService";
import type { MicrophoneRecordingState } from "@/types";

/**
 * VoiceController — Cartesia-powered voice engine.
 *
 * TTS: Cartesia Sonic-3.6 (via /api/cartesia/tts server proxy)
 * STT: Cartesia Ink-2 (via /api/cartesia/stt-relay WebSocket proxy)
 *
 * NO browser SpeechSynthesis.
 * NO browser SpeechRecognition.
 * NO fallback to fake voice.
 */

export interface SpeechEvent {
  turnId: string;
  text: string;
  timestamp: number;
}

export type AudioLifecycleState =
  | "IDLE"
  | "PREPARING"
  | "READY"
  | "QUESTION_GENERATED"
  | "AUDIO_GENERATING"
  | "AUDIO_PLAYING"
  | "AUDIO_COMPLETED";

interface VoiceControllerProps {
  interviewId?: string;
  isAssessmentActive?: boolean;
  onCandidateSpeechStart?: () => void;
  onCandidateSpeechEnd?: (transcript: string) => void;
  onCandidateSpeechReset?: () => void;
  onInterruptionDetected?: () => void;
  onFinishAnswerRef?: React.MutableRefObject<(() => void) | null>;
  onRecordingStateChange?: (state: MicrophoneRecordingState) => void;
  onPartialTranscriptChange?: (partial: string) => void;
  onAudioEnergyChange?: (energy: number) => void;
  isAiSpeaking?: boolean;
  isWelcomePlaying?: boolean; // protects welcome greeting from acoustic feedback
  isMicActive?: boolean; // when false, suppress STT from processing turns
  onAiSpeechStart?: () => void;
  onAiSpeechEnd?: () => void;
  onAnalyserReady?: (analyser: AnalyserNode) => void;
  speechTextToPlay?: string | null;
  speechEvent?: SpeechEvent | null;
  interviewerPace?: "slow" | "medium" | "fast";
  interviewerGender?: "female" | "male";
  onTriggerReplayRef?: React.MutableRefObject<(() => void) | null>;
  minimal?: boolean;
  onAudioLifecycleChange?: (state: AudioLifecycleState) => void;
  elapsedSecondsProvider?: () => number;
  onManagedAgentTranscript?: (candidateText: string) => void;
  onManagedAgentResponse?: (interviewerText: string) => void;
  onManagedAgentModeSwitch?: (
    mode: "avatar" | "coding" | "whiteboard" | "screen",
    payload?: Record<string, unknown>
  ) => void;
  onTransportModeChange?: (mode: "probing" | "managed_agent" | "standalone") => void;
  liveContextProvider?: () => {
    activeMode?: string;
    workspaceVersion?: number;
    codeState?: Record<string, unknown> | null;
    whiteboardState?: Record<string, unknown> | null;
  } | null;
}

export function playWebAudioChime() {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(523.25, now);
    osc1.frequency.exponentialRampToValueAtTime(659.25, now + 0.15);
    osc2.type = "sine";
    osc2.frequency.setValueAtTime(783.99, now);
    osc2.frequency.exponentialRampToValueAtTime(1046.5, now + 0.15);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.35);
    osc2.stop(now + 0.35);
  } catch {}
}

export const VoiceController: React.FC<VoiceControllerProps> = ({
  interviewId,
  isAssessmentActive = true,
  onCandidateSpeechStart,
  onCandidateSpeechEnd,
  onCandidateSpeechReset,
  onInterruptionDetected,
  onFinishAnswerRef,
  onRecordingStateChange,
  onPartialTranscriptChange,
  onAudioEnergyChange,
  isAiSpeaking = false,
  isWelcomePlaying = false,
  isMicActive = true,
  onAiSpeechStart,
  onAiSpeechEnd,
  onAnalyserReady,
  speechTextToPlay = null,
  speechEvent = null,
  interviewerGender = "female",
  onTriggerReplayRef,
  minimal = false,
  onAudioLifecycleChange,
  elapsedSecondsProvider,
  onManagedAgentTranscript,
  onManagedAgentResponse,
  onManagedAgentModeSwitch,
  onTransportModeChange,
  liveContextProvider,
}) => {
  const [micError, setMicError] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [audioLifecycle, setAudioLifecycle] = useState<AudioLifecycleState>("IDLE");
  const [transportMode, setTransportMode] = useState<"probing" | "managed_agent" | "standalone">(
    interviewId ? "probing" : "standalone"
  );
  const transportModeRef = useRef<"probing" | "managed_agent" | "standalone">(
    interviewId ? "probing" : "standalone"
  );
  const lastSpokenTextRef = useRef<string | null>(null);
  const lastPlayedTurnIdRef = useRef<string | null>(null);
  const isAiSpeakingRef = useRef(isAiSpeaking);
  const isWelcomePlayingRef = useRef(isWelcomePlaying);

  const updateTransportMode = useCallback(
    (next: "probing" | "managed_agent" | "standalone") => {
      transportModeRef.current = next;
      setTransportMode(next);
      onTransportModeChange?.(next);
    },
    [onTransportModeChange]
  );

  useEffect(() => {
    onAudioLifecycleChange?.(audioLifecycle);
  }, [audioLifecycle, onAudioLifecycleChange]);

  useEffect(() => {
    isAiSpeakingRef.current = isAiSpeaking;
  }, [isAiSpeaking]);

  useEffect(() => {
    isWelcomePlayingRef.current = isWelcomePlaying;
  }, [isWelcomePlaying]);

  // ── Cartesia TTS ──────────────────────────────────────────────────────
  const lastAiSpeechEndTimeRef = useRef<number>(0);
  const wasInterruptedRef = useRef<boolean>(false);

  const { speak, stop: stopTTS, isPlaying: isTtsPlaying, status: ttsStatus, error: ttsHookError } = useCartesiaTTS(
    useCallback(() => {
      lastAiSpeechEndTimeRef.current = Date.now();
      setAudioLifecycle("AUDIO_COMPLETED");
      onAiSpeechEnd?.();
    }, [onAiSpeechEnd]),
    useCallback(() => {
      setAudioLifecycle("AUDIO_PLAYING");
      onAiSpeechStart?.();
    }, [onAiSpeechStart])
  );

  // Sync TTS errors to state
  useEffect(() => {
    if (ttsHookError) {
      setTtsError(ttsHookError);
    } else {
      setTtsError(null);
    }
  }, [ttsHookError]);

  // Fresh refs for all parent callbacks to prevent stale closures
  const onCandidateSpeechStartRef = useRef(onCandidateSpeechStart);
  const onCandidateSpeechEndRef = useRef(onCandidateSpeechEnd);
  const onCandidateSpeechResetRef = useRef(onCandidateSpeechReset);
  const onInterruptionDetectedRef = useRef(onInterruptionDetected);
  const onRecordingStateChangeRef = useRef(onRecordingStateChange);
  const onPartialTranscriptChangeRef = useRef(onPartialTranscriptChange);
  const onAudioEnergyChangeRef = useRef(onAudioEnergyChange);

  useEffect(() => { onCandidateSpeechStartRef.current = onCandidateSpeechStart; }, [onCandidateSpeechStart]);
  useEffect(() => { onCandidateSpeechEndRef.current = onCandidateSpeechEnd; }, [onCandidateSpeechEnd]);
  useEffect(() => { onCandidateSpeechResetRef.current = onCandidateSpeechReset; }, [onCandidateSpeechReset]);
  useEffect(() => { onInterruptionDetectedRef.current = onInterruptionDetected; }, [onInterruptionDetected]);
  useEffect(() => { onRecordingStateChangeRef.current = onRecordingStateChange; }, [onRecordingStateChange]);
  useEffect(() => { onPartialTranscriptChangeRef.current = onPartialTranscriptChange; }, [onPartialTranscriptChange]);
  useEffect(() => { onAudioEnergyChangeRef.current = onAudioEnergyChange; }, [onAudioEnergyChange]);

  // Keep isMicActive as a ref so callbacks don't go stale
  const isMicActiveRef = useRef(isMicActive);
  useEffect(() => { isMicActiveRef.current = isMicActive; }, [isMicActive]);

  // Helper to record and deduplicate interviewer utterances for speaker isolation
  const recentInterviewerTextsRef = useRef<string[]>([]);
  const lastCandidateAcceptedRef = useRef<{ norm: string; ts: number } | null>(null);

  const pushInterviewerText = useCallback((txt: string | null | undefined) => {
    const clean = (txt || "").trim();
    if (!clean) return;
    lastSpokenTextRef.current = clean;
    const prev = recentInterviewerTextsRef.current;
    if (prev[prev.length - 1] !== clean) {
      recentInterviewerTextsRef.current = [...prev.slice(-9), clean];
    }
  }, []);

  useEffect(() => {
    if (speechEvent?.text) pushInterviewerText(speechEvent.text);
  }, [speechEvent?.text, pushInterviewerText]);

  useEffect(() => {
    if (speechTextToPlay) pushInterviewerText(speechTextToPlay);
  }, [speechTextToPlay, pushInterviewerText]);

  // Helper to detect if transcribed speech is just audio bleed of interviewer's voice
  const isInterviewerAcousticBleed = (candidateText: string): boolean => {
    const wasAiSpeakingRecently = isAiSpeakingRef.current || (Date.now() - lastAiSpeechEndTimeRef.current < 2200);
    return AudioIsolationService.isAcousticEcho(
      candidateText,
      [
        ...recentInterviewerTextsRef.current,
        lastSpokenTextRef.current,
        speechTextToPlay,
        speechEvent?.text,
      ],
      { isAiSpeakingOrCooldown: wasAiSpeakingRecently }
    );
  };

  // Unified verified-candidate gate shared across Managed Agent & standalone Ink-2 STT
  const acceptCandidateUtterance = useCallback(
    (rawText: string, source: "managed_agent" | "standalone_stt"): string | null => {
      if (!isMicActiveRef.current) {
        console.log(`[VoiceController] Ignored ${source} turn because mic is muted`);
        return null;
      }
      const trimmed = (rawText || "").trim();
      if (!trimmed || AudioIsolationService.isIsolatedHesitation(trimmed)) {
        return null;
      }

      const wasAiSpeakingRecently =
        isAiSpeakingRef.current || Date.now() - lastAiSpeechEndTimeRef.current < 2200;

      if (
        source === "standalone_stt" &&
        wasAiSpeakingRecently &&
        AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)
      ) {
        console.log("[VoiceController] Discarded STT turn during AI speech/cooldown:", trimmed);
        return null;
      }

      if (isInterviewerAcousticBleed(trimmed)) {
        console.log(`[VoiceController] Discarded confirmed interviewer echo (${source}):`, trimmed);
        return null;
      }

      const norm = AudioIsolationService.normalizeUtterance(trimmed);
      const now = Date.now();
      if (
        lastCandidateAcceptedRef.current &&
        lastCandidateAcceptedRef.current.norm === norm &&
        now - lastCandidateAcceptedRef.current.ts < 4000
      ) {
        console.log(`[VoiceController] Deduplicated repeated candidate utterance (${source}):`, trimmed);
        return null;
      }
      lastCandidateAcceptedRef.current = { norm, ts: now };
      return trimmed;
    },
    []
  );

  // ── Cartesia STT ──────────────────────────────────────────────────────
  const {
    connect: connectSTT,
    disconnect: disconnectSTT,
    resumeAudio,
    finishAnswer,
    isListening,
    partialTranscript,
    audioEnergy,
    recordingState,
    error: sttError,
    status: sttStatus,
  } = useCartesiaSTT({
    isAiSpeaking,
    isMicActive,
    interviewerSpokenText: speechEvent?.text || speechTextToPlay || lastSpokenTextRef.current,
    recentQuestions: recentInterviewerTextsRef.current,
    onTurnStart: useCallback(() => {
      if (!isMicActiveRef.current) return;
      onCandidateSpeechStartRef.current?.();
    }, []),
    onTranscriptUpdate: useCallback((partial: string) => {
      onPartialTranscriptChangeRef.current?.(partial);
    }, []),
    onRecordingStateChange: useCallback((state: MicrophoneRecordingState) => {
      onRecordingStateChangeRef.current?.(state);
    }, []),
    onEnergyChange: useCallback((energy: number) => {
      onAudioEnergyChangeRef.current?.(energy);
    }, []),
    onTurnEnd: useCallback((finalTranscript: string) => {
      const verified = acceptCandidateUtterance(finalTranscript, "standalone_stt");
      if (!verified) {
        onCandidateSpeechResetRef.current?.();
        return;
      }

      console.log(`[VoiceController] Candidate turn finalized: "${verified}" (isAiSpeaking: ${isAiSpeakingRef.current})`);

      // 2. Candidate spoke while AI was speaking (Barge-in / Interruption)
      if (isAiSpeakingRef.current) {
        console.log("[VoiceController] Candidate barged in during AI speech. Halting TTS.");
        stopTTS();
        isAiSpeakingRef.current = false;
        onInterruptionDetectedRef.current?.();
      }

      // 4. Process genuine candidate turn
      wasInterruptedRef.current = false;
      onCandidateSpeechEndRef.current?.(verified);
    }, [acceptCandidateUtterance, stopTTS]),
    onInterruption: useCallback(() => {
      // Protect the opening welcome greeting from accidental acoustic echo
      if (isWelcomePlayingRef.current) return;
      wasInterruptedRef.current = true;
      stopTTS();
      onInterruptionDetectedRef.current?.();
    }, [stopTTS]),
  });

  // Expose finishAnswer to parent ref and window for manual turn completion
  useEffect(() => {
    if (onFinishAnswerRef) {
      onFinishAnswerRef.current = finishAnswer;
    }
  }, [onFinishAnswerRef, finishAnswer]);

  useEffect(() => {
    const w = window as any;
    w.__veyraFinishAnswer = finishAnswer;
    return () => {
      delete w.__veyraFinishAnswer;
    };
  }, [finishAnswer]);

  // Sync STT errors
  useEffect(() => {
    if (sttError) setMicError(sttError);
    else setMicError(null);
  }, [sttError]);

  const onManagedAgentTranscriptRef = useRef(onManagedAgentTranscript);
  const onManagedAgentResponseRef = useRef(onManagedAgentResponse);
  const onManagedAgentModeSwitchRef = useRef(onManagedAgentModeSwitch);
  useEffect(() => { onManagedAgentTranscriptRef.current = onManagedAgentTranscript; }, [onManagedAgentTranscript]);
  useEffect(() => { onManagedAgentResponseRef.current = onManagedAgentResponse; }, [onManagedAgentResponse]);
  useEffect(() => { onManagedAgentModeSwitchRef.current = onManagedAgentModeSwitch; }, [onManagedAgentModeSwitch]);

  // ── Cartesia Managed Agent Full-Duplex Client ────────────────────────
  const {
    connect: connectManagedAgent,
    disconnect: disconnectManagedAgent,
    stopPlayback: stopManagedPlayback,
  } = useCartesiaManagedAgent({
    interviewId,
    gender: interviewerGender,
    isMicActive,
    isExternalPlaybackActive: isTtsPlaying,
    isWelcomePlaying,
    interviewerReferenceTexts: recentInterviewerTextsRef.current,
    elapsedSecondsProvider,
    liveContextProvider,
    onCandidateSpeechStart: () => {
      if (!isMicActiveRef.current) return;
      onCandidateSpeechStartRef.current?.();
    },
    onCandidateTranscript: (text) => {
      const verified = acceptCandidateUtterance(text, "managed_agent");
      if (!verified) {
        onCandidateSpeechResetRef.current?.();
        return;
      }
      onManagedAgentTranscriptRef.current?.(verified);
    },
    onBargeInDetected: () => {
      stopTTS();
      isAiSpeakingRef.current = false;
      onInterruptionDetectedRef.current?.();
    },
    onAgentTurnComplete: (spokenText) => {
      pushInterviewerText(spokenText);
      onManagedAgentResponseRef.current?.(spokenText);
    },
    onAgentSpeechStart: () => {
      setAudioLifecycle("AUDIO_PLAYING");
      onAiSpeechStart?.();
    },
    onAgentSpeechEnd: () => {
      lastAiSpeechEndTimeRef.current = Date.now();
      setAudioLifecycle("AUDIO_COMPLETED");
      onAiSpeechEnd?.();
    },
    onModeSwitchRequested: (mode, payload) => {
      onManagedAgentModeSwitchRef.current?.(mode, payload);
    },
    onRecordingStateChange: (state) => {
      onRecordingStateChangeRef.current?.(state);
    },
    onAudioEnergyChange: (energy) => {
      onAudioEnergyChangeRef.current?.(energy);
    },
    onFallbackRequired: () => {
      if (transportModeRef.current !== "standalone") {
        updateTransportMode("standalone");
      }
    },
  });

  // Expose TTS stop for cleanup (interview end, interruption)
  // Expose via window so LiveRoom can call it directly on session end
  useEffect(() => {
    (window as unknown as { __veyraStopTTS?: () => void }).__veyraStopTTS = () => {
      stopTTS();
      stopManagedPlayback();
    };
    return () => {
      delete (window as unknown as { __veyraStopTTS?: () => void }).__veyraStopTTS;
    };
  }, [stopTTS, stopManagedPlayback]);

  // Expose STT disconnect and resumeAudio for cleanup and user gestures
  useEffect(() => {
    const w = window as unknown as {
      __veyraDisconnectSTT?: () => void;
      __veyraResumeAudio?: () => Promise<void>;
    };
    w.__veyraDisconnectSTT = () => {
      disconnectSTT();
      disconnectManagedAgent();
    };
    w.__veyraResumeAudio = resumeAudio;
    return () => {
      delete w.__veyraDisconnectSTT;
      delete w.__veyraResumeAudio;
    };
  }, [disconnectSTT, disconnectManagedAgent, resumeAudio]);

  // ── Mutually-Exclusive Voice Transport Lifecycle ─────────────────────
  // Never runs Managed Agent and standalone Ink+Sonic STT/TTS simultaneously,
  // and NEVER disconnects the Managed Agent when transitioning probing -> managed_agent!
  const probeInFlightRef = useRef<boolean>(false);

  // Full teardown ONLY when assessment becomes inactive or component unmounts
  useEffect(() => {
    if (!isAssessmentActive) {
      probeInFlightRef.current = false;
      disconnectSTT();
      stopTTS();
      disconnectManagedAgent();
    }
  }, [isAssessmentActive, disconnectSTT, stopTTS, disconnectManagedAgent]);

  useEffect(() => {
    return () => {
      disconnectSTT();
      stopTTS();
      disconnectManagedAgent();
    };
  }, [disconnectSTT, stopTTS, disconnectManagedAgent]);

  // Transport activation step (safe across state transitions)
  useEffect(() => {
    let cancelled = false;
    if (!isAssessmentActive) return;

    if (interviewId && transportMode === "probing" && !probeInFlightRef.current) {
      probeInFlightRef.current = true;
      connectManagedAgent().then((connected) => {
        probeInFlightRef.current = false;
        if (cancelled) {
          if (connected) disconnectManagedAgent();
          return;
        }
        if (connected) {
          disconnectSTT();
          stopTTS();
          updateTransportMode("managed_agent");
        } else {
          disconnectManagedAgent();
          updateTransportMode("standalone");
        }
      });
    } else if (transportMode === "managed_agent") {
      // Strict Audio Isolation: keep standalone Ink STT & Sonic TTS inactive
      disconnectSTT();
      stopTTS();
    } else if (transportMode === "standalone") {
      disconnectManagedAgent();
      connectSTT();
    }

    return () => {
      cancelled = true;
    };
  }, [
    isAssessmentActive,
    interviewId,
    transportMode,
    connectManagedAgent,
    disconnectManagedAgent,
    connectSTT,
    disconnectSTT,
    stopTTS,
    updateTransportMode,
  ]);

  // ── Strict Speech Playback (Standalone Sonic Mode Only) ─────────────
  useEffect(() => {
    if (!isAssessmentActive) {
      stopTTS();
      setAudioLifecycle("IDLE");
      return;
    }

    // In managed_agent mode, Cartesia Managed Agent WebSocket directly streams voice
    // and speaks the authoritative InterviewBrain prompt; never double-synthesize via /tts!
    if (transportMode !== "standalone") {
      return;
    }

    if (speechEvent && speechEvent.text) {
      if (lastPlayedTurnIdRef.current === speechEvent.turnId) return;
      setMicError(null);
      setTtsError(null);
      lastPlayedTurnIdRef.current = speechEvent.turnId;
      lastSpokenTextRef.current = speechEvent.text;
      setAudioLifecycle("AUDIO_GENERATING");
      speak(speechEvent.text, interviewerGender);
    } else if (speechTextToPlay) {
      setMicError(null);
      setTtsError(null);
      lastSpokenTextRef.current = speechTextToPlay;
      setAudioLifecycle("AUDIO_GENERATING");
      speak(speechTextToPlay, interviewerGender);
    }
  }, [isAssessmentActive, transportMode, speechEvent, speechTextToPlay, speak, interviewerGender, stopTTS]);

  // ── Expose Replay function ────────────────────────────────────────────
  useEffect(() => {
    if (onTriggerReplayRef) {
      onTriggerReplayRef.current = () => {
        if (lastSpokenTextRef.current) {
          speak(lastSpokenTextRef.current, interviewerGender);
        }
      };
    }
  }, [onTriggerReplayRef, speak, interviewerGender]);

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-2">
      {/* TTS Error — no fallback, show real error */}
      {ttsError && (
        <div className="flex items-center gap-2 p-3 bg-rose-950/70 border border-rose-800 rounded-xl text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>
            <strong>Voice error:</strong> {ttsError}
          </span>
        </div>
      )}

      {/* STT / Mic Error */}
      {micError && (
        <div className="flex items-center gap-2 p-3 bg-rose-950/70 border border-rose-800 rounded-xl text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{micError}</span>
        </div>
      )}

      {/* Status indicators (Hidden in minimal mode to prevent double footer dock) */}
      {!minimal && (
        <div className="flex items-center gap-3 text-xs text-slate-400 px-1">
          {/* STT status */}
          <div className="flex items-center gap-1.5">
            {sttStatus === "connecting" && (
              <>
                <Loader2 className="w-3 h-3 animate-spin text-indigo-400" />
                <span>Connecting mic…</span>
              </>
            )}
            {sttStatus === "reconnecting" && (
              <>
                <Loader2 className="w-3 h-3 animate-spin text-amber-400" />
                <span className="text-amber-300">Reconnecting mic…</span>
              </>
            )}
            {sttStatus === "ready" && !isListening && (
              <>
                <Mic className="w-3 h-3 text-sky-400" />
                <span className="text-sky-300">Mic active</span>
              </>
            )}
            {isListening && (
              <>
                <Mic className="w-3 h-3 text-emerald-400 animate-pulse" />
                <span className="text-emerald-300 font-medium">Listening…</span>
              </>
            )}
            {!isMicActive && (
              <>
                <MicOff className="w-3 h-3 text-amber-400" />
                <span className="text-amber-300">Mic muted</span>
              </>
            )}
            {(sttStatus === "error" || sttStatus === "disconnected") && isMicActive && (
              <div className="flex items-center gap-2">
                <MicOff className="w-3 h-3 text-rose-400" />
                <span className="text-rose-300">Mic offline</span>
                <button
                  type="button"
                  onClick={() => connectSTT()}
                  className="px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-[10px] font-bold text-white transition-colors"
                >
                  Retry Mic
                </button>
              </div>
            )}
          </div>

          {/* TTS status */}
          {isTtsPlaying && (
            <div className="flex items-center gap-1.5">
              <Volume2 className="w-3 h-3 text-emerald-400 animate-pulse" />
              <span className="text-emerald-300">Speaking…</span>
            </div>
          )}
          {ttsStatus === "loading" && (
            <div className="flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 text-indigo-400 animate-spin" />
              <span>Synthesizing voice…</span>
            </div>
          )}
        </div>
      )}

      {/* Partial transcript: ONLY rendered when AI is silent and transcript is not an acoustic echo */}
      {partialTranscript && !isAiSpeaking && !isInterviewerAcousticBleed(partialTranscript) && (
        <div className="p-2.5 sm:p-3 bg-slate-900/90 border border-indigo-500/30 rounded-xl text-xs text-indigo-200 animate-in fade-in">
          <span className="font-semibold text-indigo-400">You: </span>
          &ldquo;{partialTranscript}&rdquo;
        </div>
      )}
    </div>
  );
};
