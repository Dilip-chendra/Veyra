"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { AudioIsolationService } from "@/lib/services/audioIsolationService";
import { VoiceActivityDetector } from "@/lib/services/voiceActivityDetector";
import { MicrophoneDiagnosticService } from "@/lib/services/microphoneDiagnosticService";
import type { MicrophoneRecordingState } from "@/types";

export interface CartesiaSTTEvent {
  type: "turn.start" | "turn.update" | "turn.eager_end" | "turn.resume" | "turn.end" | "error" | "ready" | "closed" | "connected";
  transcript?: string;
  message?: string;
  turn_id?: string;
  request_id?: string;
}

export interface UseCartesiaSTTOptions {
  onTurnStart?: () => void;
  onTranscriptUpdate?: (partial: string) => void;
  onTurnEnd?: (finalTranscript: string) => void;
  onInterruption?: () => void; // candidate started speaking while AI was speaking
  onRecordingStateChange?: (state: MicrophoneRecordingState) => void;
  onEnergyChange?: (energy: number) => void;
  isAiSpeaking?: boolean; // when true, detect interruptions & suppress capture
  isMicActive?: boolean; // when false, halt microphone PCM transmission immediately
  interviewerSpokenText?: string | null; // used to prevent self-interruption from acoustic speaker bleed
  recentQuestions?: string[];
}

export interface UseCartesiaSTTReturn {
  connect: () => Promise<void>;
  disconnect: () => void;
  resumeAudio: () => Promise<void>;
  finishAnswer: () => void;
  isConnected: boolean;
  isListening: boolean;
  isRecording: boolean;
  partialTranscript: string;
  audioEnergy: number;
  recordingState: MicrophoneRecordingState;
  error: string | null;
  status: "idle" | "connecting" | "ready" | "listening" | "reconnecting" | "error" | "disconnected";
}

/**
 * useCartesiaSTT — Production Client Hook for Cartesia Ink-2 Realtime STT & Reliable VAD.
 *
 * Architecture:
 * 1. Fetches an ephemeral scoped access token from POST /api/cartesia/stt-token.
 * 2. Connects directly to Cartesia Ink-2 Edge WebSocket (wss://api.cartesia.ai/stt/turns/websocket?access_token=...).
 * 3. Streams 16kHz 16-bit mono PCM audio (pcm_s16le) via Web Audio API.
 * 4. Integrates adaptive VoiceActivityDetector for dynamic ambient noise calibration and sustained silence detection.
 * 5. Handles full Cartesia turn lifecycle: turn.start, turn.update, turn.eager_end, turn.resume, turn.end.
 * 6. Guarantees end-of-speech finalization: if server turn.end stalls on ambient noise, client VAD finalizes accumulated transcript.
 * 7. Provides manual finishAnswer() control for immediate user-driven turn finalization.
 * 8. Reconnects with bounded exponential backoff and gracefully falls back to browser Web Speech API.
 */
export function useCartesiaSTT(options: UseCartesiaSTTOptions = {}): UseCartesiaSTTReturn {
  const {
    onTurnStart,
    onTranscriptUpdate,
    onTurnEnd,
    onInterruption,
    onRecordingStateChange,
    onEnergyChange,
    isAiSpeaking,
    isMicActive = true,
    interviewerSpokenText,
  } = options;

  const [status, setStatus] = useState<"idle" | "connecting" | "ready" | "listening" | "reconnecting" | "error" | "disconnected">("idle");
  const [recordingState, setRecordingState] = useState<MicrophoneRecordingState>("IDLE");
  const [partialTranscript, setPartialTranscript] = useState("");
  const [audioEnergy, setAudioEnergy] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const isConnectedRef = useRef(false);
  const isAiSpeakingRef = useRef(isAiSpeaking ?? false);
  const isMicActiveRef = useRef(isMicActive !== false);
  const lastAiSpeechEndTimeRef = useRef<number>(0);
  const interviewerSpokenTextRef = useRef<string | null>(interviewerSpokenText ?? null);
  const recentQuestionsRef = useRef<string[]>(options.recentQuestions || []);
  const isManualDisconnectRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const partialTranscriptRef = useRef("");
  const fallbackRecognitionRef = useRef<any>(null);

  // Client-Side Adaptive VAD Engine
  const vadRef = useRef<VoiceActivityDetector>(new VoiceActivityDetector({
    minSpeechOnsetMs: 250,
    minSilenceDurationMs: 1800,
    eagerEndSilenceMs: 800,
    maxAnswerDurationMs: 180000,
  }));

  const isFinalizingTurnRef = useRef<boolean>(false);
  const recordingStateRef = useRef<MicrophoneRecordingState>("IDLE");
  const wsGenerationRef = useRef<number>(0);

  const updateRecordingState = useCallback((nextState: MicrophoneRecordingState) => {
    if (recordingStateRef.current === nextState) return;
    recordingStateRef.current = nextState;
    setRecordingState(nextState);
    onRecordingStateChange?.(nextState);
  }, [onRecordingStateChange]);

  // Track current AI speaking state and spoken text
  useEffect(() => {
    isMicActiveRef.current = isMicActive !== false;
    if (!isMicActiveRef.current) {
      setAudioEnergy(0);
      onEnergyChange?.(0);
      vadRef.current.reset();
    }
  }, [isMicActive, onEnergyChange]);

  useEffect(() => {
    if (isAiSpeakingRef.current && !isAiSpeaking) {
      lastAiSpeechEndTimeRef.current = Date.now();
    }
    isAiSpeakingRef.current = isAiSpeaking ?? false;
    if (isAiSpeaking) {
      setError(null);
      setPartialTranscript("");
      partialTranscriptRef.current = "";
      vadRef.current.reset();
      updateRecordingState("AI_RESPONDING");
    } else if (recordingStateRef.current === "AI_RESPONDING") {
      updateRecordingState("LISTENING");
    }
  }, [isAiSpeaking, updateRecordingState]);

  useEffect(() => {
    interviewerSpokenTextRef.current = interviewerSpokenText ?? null;
  }, [interviewerSpokenText]);

  useEffect(() => {
    recentQuestionsRef.current = options.recentQuestions || [];
  }, [options.recentQuestions]);

  // Robust check for speaker acoustic feedback into mic
  const isAcousticEchoBleed = (text: string): boolean => {
    const sources = [
      interviewerSpokenTextRef.current,
      ...(recentQuestionsRef.current || []),
    ];
    const inCooldown =
      isAiSpeakingRef.current ||
      Date.now() - lastAiSpeechEndTimeRef.current < 2200;
    return AudioIsolationService.isAcousticEcho(text, sources, {
      isAiSpeakingOrCooldown: inCooldown,
    });
  };

  // Keep callback refs fresh without causing reconnects
  const onTurnStartRef = useRef(onTurnStart);
  const onTranscriptUpdateRef = useRef(onTranscriptUpdate);
  const onTurnEndRef = useRef(onTurnEnd);
  const onInterruptionRef = useRef(onInterruption);
  const onEnergyChangeRef = useRef(onEnergyChange);
  useEffect(() => { onTurnStartRef.current = onTurnStart; }, [onTurnStart]);
  useEffect(() => { onTranscriptUpdateRef.current = onTranscriptUpdate; }, [onTranscriptUpdate]);
  useEffect(() => { onTurnEndRef.current = onTurnEnd; }, [onTurnEnd]);
  useEffect(() => { onInterruptionRef.current = onInterruption; }, [onInterruption]);
  useEffect(() => { onEnergyChangeRef.current = onEnergyChange; }, [onEnergyChange]);

  const resumeAudio = useCallback(async () => {
    if (audioContextRef.current && audioContextRef.current.state === "suspended") {
      try {
        await audioContextRef.current.resume();
        console.log("[CartesiaSTT] AudioContext resumed successfully");
      } catch (err) {
        console.warn("[CartesiaSTT] Failed to resume AudioContext:", err);
      }
    }
  }, []);

  /**
   * Finalizes the current candidate turn.
   * Dispatches the verified transcript to onTurnEnd and resets VAD and transcripts.
   */
  const commitTurnFinalization = useCallback((rawTranscript: string) => {
    if (isFinalizingTurnRef.current) return;
    isFinalizingTurnRef.current = true;

    const clean = rawTranscript?.trim() || "";

    if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
      console.log("[CartesiaSTT] Suppressed turn finalization during active AI speech or cooldown");
      setPartialTranscript("");
      partialTranscriptRef.current = "";
      vadRef.current.reset();
      isFinalizingTurnRef.current = false;
      updateRecordingState("LISTENING");
      return;
    }

    if (!clean) {
      console.log("[CartesiaSTT] Ignored empty turn finalization");
      setPartialTranscript("");
      partialTranscriptRef.current = "";
      vadRef.current.reset();
      isFinalizingTurnRef.current = false;
      updateRecordingState("LISTENING");
      return;
    }

    // Acoustic Echo Check: reject echo bleed ONLY if AI was speaking or within acoustic decay window
    const wasAiSpeakingRecently = isAiSpeakingRef.current || (Date.now() - lastAiSpeechEndTimeRef.current < 2500);
    if (wasAiSpeakingRecently && isAcousticEchoBleed(clean)) {
      console.log("[CartesiaSTT] Discarded acoustic echo bleed of interviewer speech:", clean);
      setPartialTranscript("");
      partialTranscriptRef.current = "";
      vadRef.current.reset();
      isFinalizingTurnRef.current = false;
      updateRecordingState("LISTENING");
      return;
    }

    // Hesitation check: discard standalone "uh", "um"
    if (AudioIsolationService.isIsolatedHesitation(clean)) {
      console.log("[CartesiaSTT] Discarded standalone vocal hesitation:", clean);
      setPartialTranscript("");
      partialTranscriptRef.current = "";
      vadRef.current.reset();
      isFinalizingTurnRef.current = false;
      updateRecordingState("LISTENING");
      return;
    }

    console.log("[CartesiaSTT] Turn committed with verified candidate transcript:", clean);
    updateRecordingState("TRANSCRIPT_READY");
    setPartialTranscript("");
    partialTranscriptRef.current = "";
    vadRef.current.reset();

    try {
      onTurnEndRef.current?.(clean);
    } finally {
      setTimeout(() => {
        isFinalizingTurnRef.current = false;
      }, 500);
    }
  }, [updateRecordingState]);

  /**
   * Manual Finish Answer Control.
   * Immediately flushes remaining audio, commits accumulated transcript, and advances to response evaluation.
   */
  const finishAnswer = useCallback(() => {
    console.log("[CartesiaSTT] Manual finishAnswer triggered by candidate");
    const accumulated = partialTranscriptRef.current?.trim();
    if (!accumulated) {
      console.warn("[CartesiaSTT] finishAnswer called with no captured transcript");
      // If VAD verified candidate speech onset or energy, allow a 400ms grace period for in-flight packets
      if (vadRef.current.hasSpoken()) {
        updateRecordingState("FINALIZING_TRANSCRIPT");
        setTimeout(() => {
          const delayed = partialTranscriptRef.current?.trim();
          if (delayed) {
            commitTurnFinalization(delayed);
          } else {
            setError("We couldn't recognize your response. Please try again.");
            vadRef.current.reset();
            updateRecordingState("LISTENING");
          }
        }, 400);
        return;
      }
      setError("We couldn't recognize your response. Please try again.");
      vadRef.current.reset();
      updateRecordingState("LISTENING");
      return;
    }

    updateRecordingState("FINALIZING_TRANSCRIPT");
    // The automatic turn-detection WebSocket does not accept manual finalize commands.
    commitTurnFinalization(accumulated);
  }, [commitTurnFinalization, updateRecordingState]);

  const disconnect = useCallback(() => {
    isManualDisconnectRef.current = true;
    wsGenerationRef.current++;
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    // Stop fallback speech recognition if running
    if (fallbackRecognitionRef.current) {
      try { fallbackRecognitionRef.current.stop(); } catch {}
      fallbackRecognitionRef.current = null;
    }

    // Stop audio processor
    try { processorRef.current?.disconnect(); } catch {}
    processorRef.current = null;

    // Stop mic tracks
    micStreamRef.current?.getTracks().forEach((t) => {
      try { t.stop(); } catch {}
    });
    micStreamRef.current = null;

    // Close AudioContext
    audioContextRef.current?.close().catch(() => {});
    audioContextRef.current = null;

    // Close WebSocket
    if (wsRef.current && wsRef.current.readyState !== WebSocket.CLOSED) {
      try { wsRef.current.close(); } catch {}
    }
    wsRef.current = null;

    isConnectedRef.current = false;
    setStatus("disconnected");
    updateRecordingState("IDLE");
    setPartialTranscript("");
    partialTranscriptRef.current = "";
    setAudioEnergy(0);
  }, [updateRecordingState]);

  /**
   * Browser Web Speech API fallback in case Cartesia WebSocket is blocked by network firewalls.
   */
  const startWebSpeechFallback = useCallback((stream: MediaStream) => {
    if (typeof window === "undefined") return false;
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      return false;
    }

    try {
      console.log("[CartesiaSTT] Initializing Web Speech API fallback...");
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      let speechSilenceTimer: NodeJS.Timeout | null = null;

      recognition.onstart = () => {
        isConnectedRef.current = true;
        setStatus("ready");
        updateRecordingState("LISTENING");
        setError(null);
        console.log("[CartesiaSTT] Web Speech API fallback active and listening");
      };

      recognition.onresult = (event: any) => {
        // Drop any results if AI is speaking or in acoustic cooldown window
        if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
          return;
        }

        let interim = "";
        let final = "";

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            final += event.results[i][0].transcript;
          } else {
            interim += event.results[i][0].transcript;
          }
        }

        if (interim) {
          if (isAcousticEchoBleed(interim)) {
            return;
          }
          setStatus("listening");
          updateRecordingState("RECORDING");
          setPartialTranscript(interim);
          partialTranscriptRef.current = interim;
          vadRef.current.notifyTranscriptUpdate();
          onTranscriptUpdateRef.current?.(interim);

          // Reset silence timer on interim speech
          if (speechSilenceTimer) clearTimeout(speechSilenceTimer);
          speechSilenceTimer = setTimeout(() => {
            if (partialTranscriptRef.current.trim() && !isFinalizingTurnRef.current) {
              console.log("[CartesiaSTT WebSpeech] Sustained silence detected; committing interim transcript");
              commitTurnFinalization(partialTranscriptRef.current);
            }
          }, 1800);

          const trimmed = interim.trim();
          const words = trimmed.split(/\s+/).filter(Boolean);
          if (isAiSpeakingRef.current && trimmed.length >= 12 && words.length >= 2 && !isAcousticEchoBleed(trimmed)) {
            onInterruptionRef.current?.();
          }
        }

        if (final && final.trim()) {
          if (speechSilenceTimer) clearTimeout(speechSilenceTimer);
          const cleanFinal = final.trim();
          if (isAcousticEchoBleed(cleanFinal) || AudioIsolationService.isIsolatedHesitation(cleanFinal)) {
            console.log("[CartesiaSTT WebSpeech] Discarded echo or hesitation:", cleanFinal);
            return;
          }
          commitTurnFinalization(cleanFinal);
        }
      };

      recognition.onerror = (event: any) => {
        console.warn("[CartesiaSTT] Web Speech fallback error:", event.error);
        if (event.error !== "no-speech") {
          setError(`Speech recognition note: ${event.error}`);
        }
      };

      recognition.onend = () => {
        if (!isManualDisconnectRef.current && fallbackRecognitionRef.current) {
          try { recognition.start(); } catch {}
        }
      };

      recognition.start();
      fallbackRecognitionRef.current = recognition;
      return true;
    } catch (err) {
      console.warn("[CartesiaSTT] Failed to start Web Speech fallback:", err);
      return false;
    }
  }, [commitTurnFinalization, updateRecordingState]);

  /**
   * Capture microphone audio, compute VAD energy, convert to 16kHz PCM, and stream to Cartesia.
   */
  async function startAudioCapture(stream: MediaStream, ws: WebSocket) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: 16000 });
      audioContextRef.current = ctx;

      if (ctx.state === "suspended") {
        await ctx.resume();
        console.log("[CartesiaSTT] AudioContext resumed during startAudioCapture");
      }

      // Inspect MediaStreamTrack state
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        MicrophoneDiagnosticService.getInstance().updateTrack(audioTrack);
        audioTrack.onmute = () => {
          console.warn("[CartesiaSTT] Audio track muted by hardware or system");
          MicrophoneDiagnosticService.getInstance().updateTrack(audioTrack);
        };
        audioTrack.onunmute = () => {
          console.log("[CartesiaSTT] Audio track unmuted");
          MicrophoneDiagnosticService.getInstance().updateTrack(audioTrack);
        };
        audioTrack.onended = () => {
          console.warn("[CartesiaSTT] Audio track ended unexpectedly");
          MicrophoneDiagnosticService.getInstance().updateTrack(audioTrack);
          setError("Microphone disconnected. Please check your mic connection.");
          updateRecordingState("ERROR");
        };
      }
      MicrophoneDiagnosticService.getInstance().updateAudioContextState(ctx.state as any, ctx.sampleRate);

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      let lastVadState: string = "IDLE";
      let vadSilenceTimeout: NodeJS.Timeout | null = null;

      processor.onaudioprocess = (e) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

        // Hard mute isolation: never transmit microphone PCM bytes while muted
        if (!isMicActiveRef.current) {
          setAudioEnergy(0);
          onEnergyChangeRef.current?.(0);
          return;
        }

        // Strict audio isolation: drop capture frames while AI interviewer is speaking or during acoustic decay cooldown (now - lastAiSpeechEndTimeRef.current < 1500)
        if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
          return; // Completely drop microphone frame
        }

        const inputData = e.inputBuffer.getChannelData(0);

        // Run Client VAD on input frame
        const vadResult = vadRef.current.processFrame(inputData, isAiSpeakingRef.current);
        const normalizedEnergy = Math.min(1, vadResult.energy * 10);
        setAudioEnergy(normalizedEnergy);
        onEnergyChangeRef.current?.(normalizedEnergy);
        MicrophoneDiagnosticService.getInstance().recordAudioFrame(
          normalizedEnergy,
          2048 * 2,
          recordingStateRef.current === "RECORDING"
        );

        // State changes from VAD
        if (vadResult.state !== lastVadState) {
          lastVadState = vadResult.state;
          if (vadResult.state === "SPEECH_ONSET" || vadResult.state === "SPEAKING") {
            setError(null);
            if (recordingStateRef.current !== "RECORDING" && recordingStateRef.current !== "SPEECH_DETECTED") {
              updateRecordingState("RECORDING");
              setStatus("listening");
              onTurnStartRef.current?.();
            }
          } else if (vadResult.state === "SPEECH_END_DETECTED" || vadResult.state === "MAX_DURATION_REACHED") {
            // End of speech verified by sustained silence or max duration!
            if (partialTranscriptRef.current.trim() && !isFinalizingTurnRef.current) {
              console.log("[CartesiaSTT] Client VAD verified end-of-speech after sustained silence:", partialTranscriptRef.current);
              updateRecordingState("SPEECH_END_DETECTED");

              // If server turn.end does not arrive within 600ms, finalize client-side
              if (vadSilenceTimeout) clearTimeout(vadSilenceTimeout);
              vadSilenceTimeout = setTimeout(() => {
                if (partialTranscriptRef.current.trim() && !isFinalizingTurnRef.current) {
                  console.log("[CartesiaSTT] Finalizing turn via VAD silence fallback:", partialTranscriptRef.current);
                  updateRecordingState("FINALIZING_TRANSCRIPT");
                  commitTurnFinalization(partialTranscriptRef.current);
                }
              }, 600);
            } else if (!partialTranscriptRef.current.trim()) {
              // False speech trigger with no transcript: return cleanly to LISTENING
              vadRef.current.reset();
              updateRecordingState("LISTENING");
            }
          }
        }

        // Convert Float32 samples to 16-bit PCM little-endian
        const pcm16 = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }

        try {
          wsRef.current.send(pcm16.buffer);
        } catch {}
      };

      const muteNode = ctx.createGain();
      muteNode.gain.setValueAtTime(0, ctx.currentTime);
      source.connect(processor);
      processor.connect(muteNode);
      muteNode.connect(ctx.destination);

      console.log("[CartesiaSTT] Audio capture & adaptive VAD active (16kHz PCM, 2048 buffer)");
    } catch (err) {
      console.error("[CartesiaSTT] Audio capture init error:", err);
      setError("Failed to start audio processing. Please click Retry Mic.");
      setStatus("error");
      updateRecordingState("ERROR");
    }
  }

  const connect = useCallback(async () => {
    isManualDisconnectRef.current = false;

    // Already connected or connecting
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    setStatus(reconnectAttemptsRef.current > 0 ? "reconnecting" : "connecting");
    setError(null);

    // 1. Get microphone access (Reuse pre-verified preflight stream if available to prevent permission popup after fullscreen)
    let stream: MediaStream;
    const globalStream =
      typeof window !== "undefined"
        ? (window as unknown as { __veyraLocalMicStream?: MediaStream }).__veyraLocalMicStream
        : undefined;

    if (micStreamRef.current && micStreamRef.current.active) {
      stream = micStreamRef.current;
    } else if (globalStream && globalStream.active && globalStream.getAudioTracks().some((t) => t.readyState === "live")) {
      stream = globalStream;
      micStreamRef.current = stream;
    } else {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        micStreamRef.current = stream;
        (window as unknown as { __veyraLocalMicStream?: MediaStream }).__veyraLocalMicStream = stream;
      } catch (err) {
        const errName = (err as Error)?.name;
        const msg =
          errName === "NotAllowedError" || errName === "PermissionDeniedError"
            ? "Microphone access denied. Please allow microphone permissions in your browser and click Retry."
            : errName === "NotFoundError" || errName === "DevicesNotFoundError"
            ? "No microphone found. Please connect a microphone and click Retry."
            : errName === "NotReadableError" || errName === "TrackStartError"
            ? "Microphone is in use by another application. Please close other apps and click Retry."
            : `Microphone issue (${errName || "Unknown"}). Please check mic settings and click Retry.`;
        setError(msg);
        setStatus("error");
        updateRecordingState("ERROR");
        return;
      }
    }

    const activeTrack = stream.getAudioTracks()[0];
    if (activeTrack) {
      const s = activeTrack.getSettings?.() || {};
      if (s.echoCancellation === false || s.noiseSuppression === false) {
        await activeTrack
          .applyConstraints({
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          })
          .catch(() => {});
      }
    }

    // 2. Fetch Ephemeral STT Token from Server
    let wsUrl: string | null = null;
    try {
      const tokenRes = await fetch("/api/cartesia/stt-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (tokenRes.ok) {
        const tokenData = await tokenRes.json();
        if (tokenData.wsUrl) {
          wsUrl = tokenData.wsUrl;
        }
      }
    } catch (err) {
      console.warn("[CartesiaSTT] Could not fetch ephemeral STT token from server:", err);
    }

    // 3. Fallback checks
    if (!wsUrl) {
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (isLocalhost) {
        wsUrl = `${protocol}//${window.location.host}/api/cartesia/stt-relay`;
      }
    }

    if (!wsUrl) {
      console.log("[CartesiaSTT] Switching directly to Web Speech fallback");
      const fallbackOk = startWebSpeechFallback(stream);
      if (fallbackOk) return;

      setError("Speech recognition service is connecting. Click Retry Mic if needed.");
      setStatus("error");
      updateRecordingState("ERROR");
      return;
    }

    // 4. Connect to Cartesia WebSocket with session-generation isolation
    const myGen = ++wsGenerationRef.current;
    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;
    } catch (err) {
      console.error("[CartesiaSTT] WebSocket initialization failed:", err);
      const fallbackOk = startWebSpeechFallback(stream);
      if (fallbackOk) return;

      setError("Failed to initialize speech recognition connection.");
      setStatus("error");
      updateRecordingState("ERROR");
      return;
    }

    ws.onopen = () => {
      if (wsGenerationRef.current !== myGen) return;
      console.log("[CartesiaSTT] WebSocket connected. Initializing audio pipeline...");
      isConnectedRef.current = true;
      reconnectAttemptsRef.current = 0;
      setStatus("ready");
      updateRecordingState("LISTENING");
      MicrophoneDiagnosticService.getInstance().updateSTTConnection("ready");
      startAudioCapture(stream, ws);
    };

    ws.onmessage = async (event) => {
      if (wsGenerationRef.current !== myGen) return;
      try {
        const msg = JSON.parse(event.data) as CartesiaSTTEvent;

        switch (msg.type) {
          case "connected":
          case "ready":
            isConnectedRef.current = true;
            reconnectAttemptsRef.current = 0;
            setStatus("ready");
            MicrophoneDiagnosticService.getInstance().updateSTTConnection("ready");
            if (recordingStateRef.current === "IDLE" || recordingStateRef.current === "RECOVERING") {
              updateRecordingState("LISTENING");
            }
            console.log("[CartesiaSTT] Cartesia Ink-2 confirmed ready");
            break;

          case "turn.start":
            if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
              console.log("[CartesiaSTT] Suppressed turn.start during active AI interviewer speech");
              break;
            }
            setError(null);
            setStatus("listening");
            updateRecordingState("RECORDING");
            setPartialTranscript("");
            partialTranscriptRef.current = "";
            vadRef.current.reset();
            onTurnStartRef.current?.();
            break;

          case "turn.update":
            if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
              break;
            }
            if (msg.transcript) {
              if (isAiSpeakingRef.current && isAcousticEchoBleed(msg.transcript)) {
                break;
              }
              partialTranscriptRef.current = msg.transcript;
              setPartialTranscript(msg.transcript);
              updateRecordingState("TRANSCRIBING");
              MicrophoneDiagnosticService.getInstance().updateSTTConnection("listening");
              vadRef.current.notifyTranscriptUpdate();
              onTranscriptUpdateRef.current?.(msg.transcript);

              // Smart Barge-in: only interrupt if candidate speech is NOT acoustic echo bleed
              const trimmed = msg.transcript.trim();
              const words = trimmed.split(/\s+/).filter(Boolean);
              if (
                isAiSpeakingRef.current &&
                trimmed.length >= 12 &&
                words.length >= 2 &&
                !isAcousticEchoBleed(trimmed)
              ) {
                console.log("[CartesiaSTT] Verified candidate barge-in intent (not acoustic bleed)");
                onInterruptionRef.current?.();
              }
            }
            break;

          case "turn.eager_end":
            if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
              break;
            }
            if (msg.transcript) {
              partialTranscriptRef.current = msg.transcript;
              setPartialTranscript(msg.transcript);
            }
            vadRef.current.notifyEagerEnd();
            break;

          case "turn.resume":
            console.log("[CartesiaSTT] Candidate resumed speaking after eager end prediction");
            vadRef.current.notifyResume();
            updateRecordingState("RECORDING");
            break;

          case "turn.end":
            {
              if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
                console.log("[CartesiaSTT] Suppressed turn.end during AI speech or cooldown");
                setPartialTranscript("");
                partialTranscriptRef.current = "";
                break;
              }
              const finalText = msg.transcript ?? partialTranscriptRef.current;
              commitTurnFinalization(finalText);
            }
            break;

          case "error":
            console.error("[CartesiaSTT] Error frame from Cartesia:", msg.message);
            break;

          case "closed":
            isConnectedRef.current = false;
            handleUnexpectedClose();
            break;
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    ws.onerror = (event) => {
      if (wsGenerationRef.current !== myGen) return;
      console.warn("[CartesiaSTT] WebSocket error event encountered");
      isConnectedRef.current = false;
      MicrophoneDiagnosticService.getInstance().updateSTTConnection("error", "Cartesia STT WebSocket error");
    };

    ws.onclose = (event) => {
      if (wsGenerationRef.current !== myGen) return;
      console.log("[CartesiaSTT] WebSocket closed:", event.code, event.reason);
      isConnectedRef.current = false;
      MicrophoneDiagnosticService.getInstance().updateSTTConnection("disconnected", `Code ${event.code}: ${event.reason || "Connection closed"}`);
      handleUnexpectedClose();
    };

    function handleUnexpectedClose() {
      if (isManualDisconnectRef.current) {
        setStatus("disconnected");
        updateRecordingState("IDLE");
        return;
      }

      // Reconnect with bounded exponential backoff up to 5 times
      if (reconnectAttemptsRef.current < 5) {
        const delay = Math.min(1000 * Math.pow(1.5, reconnectAttemptsRef.current), 5000);
        reconnectAttemptsRef.current++;
        console.log(`[CartesiaSTT] Reconnecting in ${delay}ms (attempt ${reconnectAttemptsRef.current}/5)...`);
        setStatus("reconnecting");
        updateRecordingState("RECOVERING");
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, delay);
      } else {
        // Switch to Web Speech API fallback if retries exhausted
        console.log("[CartesiaSTT] Retries exhausted. Activating Web Speech API fallback...");
        const fallbackOk = startWebSpeechFallback(stream);
        if (fallbackOk) return;

        setStatus("disconnected");
        updateRecordingState("ERROR");
        setError("Speech recognition connection lost. Click Retry Mic to reconnect.");
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commitTurnFinalization, startWebSpeechFallback, updateRecordingState]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    connect,
    disconnect,
    resumeAudio,
    finishAnswer,
    isConnected: isConnectedRef.current,
    isListening: status === "listening" || recordingState === "LISTENING",
    isRecording: recordingState === "RECORDING" || recordingState === "TRANSCRIBING",
    partialTranscript,
    audioEnergy,
    recordingState,
    error,
    status,
  };
}
