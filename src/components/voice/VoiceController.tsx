"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { AlertCircle, Mic, MicOff, Volume2, Loader2 } from "lucide-react";
import { useCartesiaTTS } from "@/hooks/useCartesiaTTS";
import { useCartesiaSTT } from "@/hooks/useCartesiaSTT";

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
  onInterruptionDetected?: () => void;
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
  onInterruptionDetected,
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
}) => {
  const [micError, setMicError] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [audioLifecycle, setAudioLifecycle] = useState<AudioLifecycleState>("IDLE");
  const lastSpokenTextRef = useRef<string | null>(null);
  const lastPlayedTurnIdRef = useRef<string | null>(null);
  const isAiSpeakingRef = useRef(isAiSpeaking);
  const isWelcomePlayingRef = useRef(isWelcomePlaying);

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

  // Expose TTS stop for cleanup (interview end, interruption)
  // Expose via window so LiveRoom can call it directly on session end
  useEffect(() => {
    (window as unknown as { __veyraStopTTS?: () => void }).__veyraStopTTS = stopTTS;
    return () => {
      delete (window as unknown as { __veyraStopTTS?: () => void }).__veyraStopTTS;
    };
  }, [stopTTS]);

  // Fresh refs for all parent callbacks to prevent stale closures
  const onCandidateSpeechStartRef = useRef(onCandidateSpeechStart);
  const onCandidateSpeechEndRef = useRef(onCandidateSpeechEnd);
  const onInterruptionDetectedRef = useRef(onInterruptionDetected);
  useEffect(() => { onCandidateSpeechStartRef.current = onCandidateSpeechStart; }, [onCandidateSpeechStart]);
  useEffect(() => { onCandidateSpeechEndRef.current = onCandidateSpeechEnd; }, [onCandidateSpeechEnd]);
  useEffect(() => { onInterruptionDetectedRef.current = onInterruptionDetected; }, [onInterruptionDetected]);

  // Keep isMicActive as a ref so callbacks don't go stale
  const isMicActiveRef = useRef(isMicActive);
  useEffect(() => { isMicActiveRef.current = isMicActive; }, [isMicActive]);

  // Helper to detect if transcribed speech is just audio bleed of interviewer's voice
  const isInterviewerAcousticBleed = (candidateText: string): boolean => {
    if (!lastSpokenTextRef.current) return false;
    const spokenClean = lastSpokenTextRef.current.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
    const spokenWords = new Set(spokenClean.split(/\s+/).filter((w) => w.length > 2));
    const candWords = candidateText.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2);
    if (candWords.length === 0) return true;
    let matchCount = 0;
    for (const w of candWords) {
      if (spokenWords.has(w)) matchCount++;
    }
    return matchCount / candWords.length >= 0.35;
  };

  // ── Cartesia STT ──────────────────────────────────────────────────────
  const {
    connect: connectSTT,
    disconnect: disconnectSTT,
    resumeAudio,
    isListening,
    partialTranscript,
    error: sttError,
    status: sttStatus,
  } = useCartesiaSTT({
    isAiSpeaking,
    interviewerSpokenText: speechEvent?.text || speechTextToPlay || lastSpokenTextRef.current,
    onTurnStart: useCallback(() => {
      if (!isMicActiveRef.current) return;
      onCandidateSpeechStartRef.current?.();
    }, []),
    onTranscriptUpdate: useCallback((partial: string) => {
      // Partial updates
    }, []),
    onTurnEnd: useCallback((finalTranscript: string) => {
      if (!isMicActiveRef.current) {
        console.log("[VoiceController] Ignored turn because mic is muted");
        return;
      }
      const trimmed = finalTranscript.trim();
      if (!trimmed) {
        console.log("[VoiceController] Ignored empty final transcript");
        return;
      }

      console.log(`[VoiceController] Candidate turn finalized: "${trimmed}" (isAiSpeaking: ${isAiSpeakingRef.current})`);

      // 1. Check for genuine acoustic echo bleed from laptop speakers
      if (isAiSpeakingRef.current || (Date.now() - lastAiSpeechEndTimeRef.current < 800)) {
        if (isInterviewerAcousticBleed(trimmed)) {
          console.log("[VoiceController] Discarded confirmed speaker audio bleed during/immediately after AI speech:", trimmed);
          return;
        }
      }

      // 2. Candidate spoke while AI was speaking (Barge-in / Interruption)
      if (isAiSpeakingRef.current) {
        console.log("[VoiceController] Candidate barged in during AI speech. Halting TTS.");
        stopTTS();
        isAiSpeakingRef.current = false;
        onInterruptionDetectedRef.current?.();
      }

      // 3. Filter filler words / ambient mutterings so they don't prematurely trigger an AI turn
      const cleanCand = trimmed.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
      const words = cleanCand.split(/\s+/).filter(Boolean);
      const FILLER_PHRASES = new Set([
        "uh", "um", "ah", "okay", "ok", "yeah", "yes", "no", "nope", "yep",
        "can you hear me", "hello", "hi", "testing", "one two three",
      ]);

      if (words.length < 2 || trimmed.length < 6 || FILLER_PHRASES.has(cleanCand)) {
        console.log("[VoiceController] Discarded transient filler utterance:", trimmed);
        return;
      }

      // 4. Process genuine candidate turn
      wasInterruptedRef.current = false;
      onCandidateSpeechEndRef.current?.(trimmed);
    }, [stopTTS]),
    onInterruption: useCallback(() => {
      // Protect the opening welcome greeting from accidental acoustic echo
      if (isWelcomePlayingRef.current) return;
      wasInterruptedRef.current = true;
      stopTTS();
      onInterruptionDetectedRef.current?.();
    }, [stopTTS]),
  });

  // Sync STT errors
  useEffect(() => {
    if (sttError) setMicError(sttError);
    else setMicError(null);
  }, [sttError]);

  // Expose STT disconnect and resumeAudio for cleanup and user gestures
  useEffect(() => {
    const w = window as unknown as {
      __veyraDisconnectSTT?: () => void;
      __veyraResumeAudio?: () => Promise<void>;
    };
    w.__veyraDisconnectSTT = disconnectSTT;
    w.__veyraResumeAudio = resumeAudio;
    return () => {
      delete w.__veyraDisconnectSTT;
      delete w.__veyraResumeAudio;
    };
  }, [disconnectSTT, resumeAudio]);

  // ── Strict STT Connection: Only connect when assessment is ACTIVE ────
  useEffect(() => {
    if (isAssessmentActive) {
      connectSTT();
    } else {
      disconnectSTT();
      stopTTS();
    }
    return () => {
      disconnectSTT();
      stopTTS();
    };
  }, [isAssessmentActive, connectSTT, disconnectSTT, stopTTS]);

  // ── Expose AudioAnalyser for avatar visual waveform ───────────────────
  // (Cartesia plays through AudioContext — we can tap the destination for analysis)
  // For now, analyser is not critical for the photo-based avatar, so we skip it

  // ── Strict Speech Playback: Only when assessment is ACTIVE ───────────
  useEffect(() => {
    if (!isAssessmentActive) {
      stopTTS();
      setAudioLifecycle("IDLE");
      return;
    }

    if (speechEvent && speechEvent.text) {
      if (lastPlayedTurnIdRef.current === speechEvent.turnId) return;
      lastPlayedTurnIdRef.current = speechEvent.turnId;
      lastSpokenTextRef.current = speechEvent.text;
      setAudioLifecycle("AUDIO_GENERATING");
      speak(speechEvent.text, interviewerGender);
    } else if (speechTextToPlay) {
      lastSpokenTextRef.current = speechTextToPlay;
      setAudioLifecycle("AUDIO_GENERATING");
      speak(speechTextToPlay, interviewerGender);
    }
  }, [isAssessmentActive, speechEvent, speechTextToPlay, speak, interviewerGender, stopTTS]);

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

      {/* Partial transcript */}
      {partialTranscript && (
        <div className="p-3 bg-slate-900/90 border border-indigo-500/30 rounded-xl text-xs text-indigo-200">
          <span className="font-semibold text-indigo-400">You: </span>
          &ldquo;{partialTranscript}&rdquo;
        </div>
      )}
    </div>
  );
};
