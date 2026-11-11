"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { AudioIsolationService } from "@/lib/services/audioIsolationService";

export interface CartesiaSTTEvent {
  type: "turn.start" | "turn.update" | "turn.eager_end" | "turn.end" | "error" | "ready" | "closed" | "connected";
  transcript?: string;
  message?: string;
}

export interface UseCartesiaSTTOptions {
  onTurnStart?: () => void;
  onTranscriptUpdate?: (partial: string) => void;
  onTurnEnd?: (finalTranscript: string) => void;
  onInterruption?: () => void; // candidate started speaking while AI was speaking
  isAiSpeaking?: boolean; // when true, detect interruptions
  interviewerSpokenText?: string | null; // used to prevent self-interruption from acoustic speaker bleed
  recentQuestions?: string[];
}

export interface UseCartesiaSTTReturn {
  connect: () => Promise<void>;
  disconnect: () => void;
  resumeAudio: () => Promise<void>;
  isConnected: boolean;
  isListening: boolean;
  partialTranscript: string;
  error: string | null;
  status: "idle" | "connecting" | "ready" | "listening" | "reconnecting" | "error" | "disconnected";
}

/**
 * useCartesiaSTT — Production Client Hook for Cartesia Ink-2 Realtime STT.
 *
 * Architecture:
 * 1. Fetches an ephemeral scoped access token from POST /api/cartesia/stt-token.
 * 2. Connects directly to Cartesia Ink-2 Edge WebSocket (wss://api.cartesia.ai/stt/turns/websocket?access_token=...).
 * 3. Streams 16kHz 16-bit mono PCM audio (pcm_s16le) via Web Audio API.
 * 4. Listens for turn-based VAD events: turn.start, turn.update, turn.eager_end, turn.end.
 * 5. Supports intelligent barge-in interruption detection.
 * 6. Includes bounded exponential backoff auto-reconnect with token refresh.
 * 7. Gracefully falls back to browser Web Speech API if WebSocket is blocked by network proxies.
 */
export function useCartesiaSTT(options: UseCartesiaSTTOptions = {}): UseCartesiaSTTReturn {
  const { onTurnStart, onTranscriptUpdate, onTurnEnd, onInterruption, isAiSpeaking, interviewerSpokenText } = options;

  const [status, setStatus] = useState<"idle" | "connecting" | "ready" | "listening" | "reconnecting" | "error" | "disconnected">("idle");
  const [partialTranscript, setPartialTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const isConnectedRef = useRef(false);
  const isAiSpeakingRef = useRef(isAiSpeaking ?? false);
  const lastAiSpeechEndTimeRef = useRef<number>(0);
  const interviewerSpokenTextRef = useRef<string | null>(interviewerSpokenText ?? null);
  const recentQuestionsRef = useRef<string[]>(options.recentQuestions || []);
  const isManualDisconnectRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const partialTranscriptRef = useRef("");
  const fallbackRecognitionRef = useRef<any>(null);

  // Track current AI speaking state and spoken text
  useEffect(() => {
    if (isAiSpeakingRef.current && !isAiSpeaking) {
      lastAiSpeechEndTimeRef.current = Date.now();
    }
    isAiSpeakingRef.current = isAiSpeaking ?? false;
    if (isAiSpeaking) {
      setPartialTranscript("");
      partialTranscriptRef.current = "";
    }
  }, [isAiSpeaking]);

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
    return AudioIsolationService.isAcousticEcho(text, sources);
  };

  // Keep callback refs fresh without causing reconnects
  const onTurnStartRef = useRef(onTurnStart);
  const onTranscriptUpdateRef = useRef(onTranscriptUpdate);
  const onTurnEndRef = useRef(onTurnEnd);
  const onInterruptionRef = useRef(onInterruption);
  useEffect(() => { onTurnStartRef.current = onTurnStart; }, [onTurnStart]);
  useEffect(() => { onTranscriptUpdateRef.current = onTranscriptUpdate; }, [onTranscriptUpdate]);
  useEffect(() => { onTurnEndRef.current = onTurnEnd; }, [onTurnEnd]);
  useEffect(() => { onInterruptionRef.current = onInterruption; }, [onInterruption]);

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

  const disconnect = useCallback(() => {
    isManualDisconnectRef.current = true;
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
    setPartialTranscript("");
    partialTranscriptRef.current = "";
  }, []);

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

      recognition.onstart = () => {
        isConnectedRef.current = true;
        setStatus("ready");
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
          setPartialTranscript(interim);
          partialTranscriptRef.current = interim;
          onTranscriptUpdateRef.current?.(interim);
          const trimmed = interim.trim();
          const words = trimmed.split(/\s+/).filter(Boolean);
          if (isAiSpeakingRef.current && trimmed.length >= 12 && words.length >= 2 && !isAcousticEchoBleed(trimmed)) {
            onInterruptionRef.current?.();
          }
        }

        if (final && final.trim()) {
          const cleanFinal = final.trim();
          setPartialTranscript("");
          partialTranscriptRef.current = "";
          setStatus("ready");
          if (isAcousticEchoBleed(cleanFinal) || AudioIsolationService.isIsolatedHesitation(cleanFinal)) {
            console.log("[CartesiaSTT WebSpeech] Discarded echo or hesitation:", cleanFinal);
            return;
          }
          onTurnEndRef.current?.(cleanFinal);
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
  }, []);

  /**
   * Capture microphone audio, resample to 16kHz PCM, and stream to Cartesia.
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

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

        // Strict audio isolation: drop capture frames while AI interviewer is speaking or during acoustic decay cooldown (now - lastAiSpeechEndTimeRef.current < 1500)
        if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
          return; // Completely drop microphone frame
        }

        const inputData = e.inputBuffer.getChannelData(0);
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

      console.log("[CartesiaSTT] Audio capture active (16kHz PCM, 2048 buffer)");
    } catch (err) {
      console.error("[CartesiaSTT] Audio capture init error:", err);
      setError("Failed to start audio processing. Please click Retry Mic.");
      setStatus("error");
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
        return;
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

    // 3. If no direct Cartesia token obtained, check for local relay or Web Speech fallback
    if (!wsUrl) {
      // Try local relay fallback (useful for dev with server.mjs)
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
      return;
    }

    // 4. Connect to Cartesia WebSocket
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
      return;
    }

    ws.onopen = () => {
      console.log("[CartesiaSTT] WebSocket connected. Initializing audio pipeline...");
      // In direct Cartesia connection, immediately mark ready and start audio capture
      isConnectedRef.current = true;
      reconnectAttemptsRef.current = 0;
      setStatus("ready");
      startAudioCapture(stream, ws);
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data) as CartesiaSTTEvent;

        switch (msg.type) {
          case "connected":
          case "ready":
            isConnectedRef.current = true;
            reconnectAttemptsRef.current = 0;
            setStatus("ready");
            console.log("[CartesiaSTT] Cartesia Ink-2 confirmed ready");
            break;

          case "turn.start":
            if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
              console.log("[CartesiaSTT] Suppressed turn.start during active AI interviewer speech");
              break;
            }
            setStatus("listening");
            setPartialTranscript("");
            partialTranscriptRef.current = "";
            onTurnStartRef.current?.();
            break;

          case "turn.update":
            if (AudioIsolationService.shouldSuppressCapture(isAiSpeakingRef.current, lastAiSpeechEndTimeRef.current, 1500)) {
              break;
            }
            if (msg.transcript) {
              if (isAcousticEchoBleed(msg.transcript)) {
                break;
              }
              partialTranscriptRef.current = msg.transcript;
              setPartialTranscript(msg.transcript);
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
              setPartialTranscript("");
              partialTranscriptRef.current = "";
              setStatus("ready");
              const cleanFinal = (finalText ?? "").trim();
              if (cleanFinal) {
                // If AI is speaking or recently finished, reject any acoustic bleed of question
                if (isAcousticEchoBleed(cleanFinal)) {
                  console.log("[CartesiaSTT] Discarded acoustic echo bleed of interviewer speech:", cleanFinal);
                  break;
                }
                if (AudioIsolationService.isIsolatedHesitation(cleanFinal)) {
                  console.log("[CartesiaSTT] Discarded standalone vocal hesitation:", cleanFinal);
                  break;
                }
                console.log("[CartesiaSTT] Turn ended with verified candidate transcript:", cleanFinal);
                onTurnEndRef.current?.(cleanFinal);
              }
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
      console.warn("[CartesiaSTT] WebSocket error event encountered");
      isConnectedRef.current = false;
    };

    ws.onclose = (event) => {
      console.log("[CartesiaSTT] WebSocket closed:", event.code, event.reason);
      isConnectedRef.current = false;
      handleUnexpectedClose();
    };

    function handleUnexpectedClose() {
      if (isManualDisconnectRef.current) {
        setStatus("disconnected");
        return;
      }

      // Reconnect with bounded exponential backoff up to 5 times
      if (reconnectAttemptsRef.current < 5) {
        const delay = Math.min(1000 * Math.pow(1.5, reconnectAttemptsRef.current), 5000);
        reconnectAttemptsRef.current++;
        console.log(`[CartesiaSTT] Reconnecting in ${delay}ms (attempt ${reconnectAttemptsRef.current}/5)...`);
        setStatus("reconnecting");
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, delay);
      } else {
        // Switch to Web Speech API fallback if retries exhausted
        console.log("[CartesiaSTT] Retries exhausted. Activating Web Speech API fallback...");
        const fallbackOk = startWebSpeechFallback(stream);
        if (fallbackOk) return;

        setStatus("disconnected");
        setError("Speech recognition connection lost. Click Retry Mic to reconnect.");
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startWebSpeechFallback]);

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
    isConnected: isConnectedRef.current,
    isListening: status === "listening",
    partialTranscript,
    error,
    status,
  };
}
