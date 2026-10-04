"use client";

import { useRef, useState, useCallback, useEffect } from "react";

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
 * useCartesiaSTT — Client-side hook for Cartesia Ink-2 STT via server relay.
 *
 * Connects to /api/cartesia/stt-relay (WebSocket) which relays to Cartesia Ink-2.
 * Captures mic audio, resamples via AudioContext to 16kHz PCM, streams to Cartesia.
 * Receives real-time turn detection events (turn.start, turn.update, turn.end) from Ink-2.
 */
export function useCartesiaSTT(options: UseCartesiaSTTOptions = {}): UseCartesiaSTTReturn {
  const { onTurnStart, onTranscriptUpdate, onTurnEnd, onInterruption, isAiSpeaking } = options;

  const [status, setStatus] = useState<"idle" | "connecting" | "ready" | "listening" | "reconnecting" | "error" | "disconnected">("idle");
  const [partialTranscript, setPartialTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const isConnectedRef = useRef(false);
  const isAiSpeakingRef = useRef(isAiSpeaking ?? false);
  const isManualDisconnectRef = useRef(false);
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Use ref for partialTranscript to avoid stale closures
  const partialTranscriptRef = useRef("");

  // Track current AI speaking state
  useEffect(() => {
    isAiSpeakingRef.current = isAiSpeaking ?? false;
  }, [isAiSpeaking]);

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
        console.log("[CartesiaSTT] AudioContext successfully resumed");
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

    // Stop audio processing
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

  const connect = useCallback(async () => {
    isManualDisconnectRef.current = false;

    // Already connected or connecting
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    setStatus(reconnectAttemptsRef.current > 0 ? "reconnecting" : "connecting");
    setError(null);

    // 1. Get microphone access with robust compatibility constraints
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      micStreamRef.current = stream;
      // Expose for cleanup on interview end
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

    // 2. Connect to our server relay
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/api/cartesia/stt-relay`;

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;
    } catch (err) {
      setError("Failed to initialize speech recognition connection.");
      setStatus("error");
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    ws.onopen = () => {
      console.log("[CartesiaSTT] Local relay WebSocket connected. Waiting for Cartesia ready...");
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(event.data) as CartesiaSTTEvent;

        switch (msg.type) {
          case "ready":
            isConnectedRef.current = true;
            reconnectAttemptsRef.current = 0;
            setStatus("ready");
            console.log("[CartesiaSTT] Cartesia Ink-2 relay ready. Starting audio capture...");
            await startAudioCapture(stream, ws);
            break;

          case "turn.start":
            setStatus("listening");
            setPartialTranscript("");
            partialTranscriptRef.current = "";
            onTurnStartRef.current?.();
            break;

          case "turn.update":
            if (msg.transcript) {
              partialTranscriptRef.current = msg.transcript;
              setPartialTranscript(msg.transcript);
              onTranscriptUpdateRef.current?.(msg.transcript);
              // Smart Barge-in: Only interrupt AI if candidate spoke actual words (>= 3 chars)
              if (isAiSpeakingRef.current && msg.transcript.trim().length >= 3) {
                onInterruptionRef.current?.();
              }
            }
            break;

          case "turn.eager_end":
            if (msg.transcript) {
              partialTranscriptRef.current = msg.transcript;
              setPartialTranscript(msg.transcript);
            }
            break;

          case "turn.end":
            {
              const finalText = msg.transcript ?? partialTranscriptRef.current;
              setPartialTranscript("");
              partialTranscriptRef.current = "";
              setStatus("ready");
              if (finalText.trim()) {
                console.log("[CartesiaSTT] Turn ended with transcript:", finalText.trim());
                onTurnEndRef.current?.(finalText.trim());
              }
            }
            break;

          case "error":
            console.error("[CartesiaSTT] Error from relay:", msg.message);
            setError(msg.message ?? "Speech recognition error.");
            setStatus("error");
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
      console.warn("[CartesiaSTT] WebSocket error event");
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

      // Reconnect with backoff up to 5 times
      if (reconnectAttemptsRef.current < 5) {
        const delay = Math.min(1000 * Math.pow(1.5, reconnectAttemptsRef.current), 5000);
        reconnectAttemptsRef.current++;
        console.log(`[CartesiaSTT] Reconnecting in ${delay}ms (attempt ${reconnectAttemptsRef.current}/5)...`);
        setStatus("reconnecting");
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, delay);
      } else {
        setStatus("disconnected");
        setError("Speech recognition connection lost. Click Retry Mic to reconnect.");
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Capture microphone audio, resample to 16kHz PCM, and stream to Cartesia.
   * Cartesia Ink-2 expects: 16kHz, 16-bit PCM, mono, little-endian.
   */
  async function startAudioCapture(stream: MediaStream, ws: WebSocket) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: 16000 });
      audioContextRef.current = ctx;

      // Ensure AudioContext is running (crucial for Chrome autoplay policy!)
      if (ctx.state === "suspended") {
        await ctx.resume();
        console.log("[CartesiaSTT] AudioContext resumed during startAudioCapture");
      }

      const source = ctx.createMediaStreamSource(stream);

      // Use buffer size 2048 (~128ms at 16kHz) for low-latency streaming to Ink-2
      const processor = ctx.createScriptProcessor(2048, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

        const inputData = e.inputBuffer.getChannelData(0);

        // Convert float32 to int16 PCM
        const pcm16 = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          const s = Math.max(-1, Math.min(1, inputData[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }

        // Send raw PCM bytes to relay → Cartesia
        try {
          wsRef.current.send(pcm16.buffer);
        } catch {}
      };

      // Mute gain node to prevent mic loopback to user's speakers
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
