"use client";

import { useRef, useState, useCallback, useEffect } from "react";

export type CartesiaTTSStatus =
  | "idle"
  | "loading"
  | "playing"
  | "stopped"
  | "error";

export interface UseCartesiaTTSReturn {
  speak: (text: string, gender: "male" | "female") => Promise<void>;
  stop: () => void;
  isPlaying: boolean;
  status: CartesiaTTSStatus;
  error: string | null;
}

/**
 * useCartesiaTTS — Realtime low-latency streaming TTS hook for Cartesia Sonic-3.6.
 *
 * Calls POST /api/cartesia/tts (server proxy).
 * Streams SSE raw PCM chunks directly to Web Audio API AudioBufferSourceNodes,
 * scheduling them seamlessly with nextPlayTime for immediate (~200ms) speech onset.
 *
 * Interruption: stop() immediately halts all scheduled audio buffers and aborts the stream.
 * Zero Robotic Fallback: Never substitutes robotic browser SpeechSynthesis.
 */
export function useCartesiaTTS(
  onSpeechEnd?: () => void,
  onSpeechStart?: () => void
): UseCartesiaTTSReturn {
  const [status, setStatus] = useState<CartesiaTTSStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);
  const completionTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isPlayingRef = useRef(false);
  const activePlaybackTurnIdRef = useRef<number>(0);
  const onSpeechEndRef = useRef(onSpeechEnd);
  onSpeechEndRef.current = onSpeechEnd;
  const onSpeechStartRef = useRef(onSpeechStart);
  onSpeechStartRef.current = onSpeechStart;

  const isPlaying = status === "playing" || status === "loading";

  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current || audioContextRef.current.state === "closed") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioContextRef.current = new AudioCtx({ sampleRate: 44100 });
    }
    if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume().catch(() => {});
    }
    return audioContextRef.current;
  }, []);

  const stop = useCallback(() => {
    // 1. Invalidate active playback turn ID so in-flight chunks are dropped
    activePlaybackTurnIdRef.current++;

    // 2. Clear any pending completion timeout
    if (completionTimeoutRef.current) {
      clearTimeout(completionTimeoutRef.current);
      completionTimeoutRef.current = null;
    }

    // 3. Abort in-flight fetch stream
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;

    // 4. Stop all scheduled audio buffers
    for (const source of activeSourcesRef.current) {
      try {
        source.stop();
        source.disconnect();
      } catch {}
    }
    activeSourcesRef.current = [];

    // 5. Ensure browser SpeechSynthesis is halted if present
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        if (synth.paused) synth.resume();
      } catch {}
    }

    isPlayingRef.current = false;
    setStatus("stopped");
  }, []);

  const speak = useCallback(
    async (text: string, gender: "male" | "female") => {
      if (!text?.trim()) {
        onSpeechEndRef.current?.();
        return;
      }

      // Guard against raw JSON leaking into TTS
      let cleanText = text.trim();
      if (cleanText.startsWith("{") || cleanText.includes('"intent":') || cleanText.includes('"action":')) {
        console.warn("[useCartesiaTTS] Intercepted raw JSON object in TTS input:", cleanText);
        try {
          const parsed = JSON.parse(cleanText);
          cleanText = parsed.spokenResponse || parsed.speech || parsed.question || "";
        } catch {
          cleanText = cleanText.replace(/\{[\s\S]*\}/g, "").replace(/[{}"]/g, "").trim();
        }
        if (!cleanText || cleanText.length < 3) {
          console.error("[useCartesiaTTS] Discarded non-speech JSON payload.");
          onSpeechEndRef.current?.();
          return;
        }
      }

      // Stop any existing speech immediately
      stop();

      const currentPlaybackTurn = ++activePlaybackTurnIdRef.current;
      setStatus("loading");
      setError(null);
      isPlayingRef.current = true;

      const performFetch = async (retry = false): Promise<Response> => {
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const timeoutMs = retry ? 4000 : 5000;
        const timeoutId = setTimeout(() => {
          controller.abort();
        }, timeoutMs);

        try {
          const res = await fetch("/api/cartesia/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: cleanText, gender }),
            signal: controller.signal,
          });
          clearTimeout(timeoutId);
          if (!res.ok) {
            let errorMsg = `Voice synthesis failed (HTTP ${res.status})`;
            try {
              const errorData = await res.json();
              errorMsg = errorData.error ?? errorMsg;
            } catch {}
            throw new Error(errorMsg);
          }
          return res;
        } catch (fetchErr) {
          clearTimeout(timeoutId);
          throw fetchErr;
        }
      };

      try {
        let response: Response;
        try {
          response = await performFetch(false);
        } catch (firstErr) {
          if (currentPlaybackTurn !== activePlaybackTurnIdRef.current || !isPlayingRef.current) {
            return;
          }
          console.warn("[useCartesiaTTS] First synthesis attempt failed, executing fast retry...", firstErr);
          response = await performFetch(true);
        }

        if (currentPlaybackTurn !== activePlaybackTurnIdRef.current || !isPlayingRef.current) {
          return;
        }

        if (!response.body) {
          throw new Error("No audio stream received from voice service.");
        }

        const ctx = getAudioContext();
        if (ctx.state === "suspended") {
          await ctx.resume().catch(() => {});
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        // Track timeline for seamless chunk scheduling
        let nextPlayTime = ctx.currentTime + 0.04;
        let chunksScheduled = 0;
        let lastScheduledSource: AudioBufferSourceNode | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (currentPlaybackTurn !== activePlaybackTurnIdRef.current || !isPlayingRef.current) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr || jsonStr === "[DONE]") continue;

            try {
              const event = JSON.parse(jsonStr) as {
                type: string;
                data?: string;
                done?: boolean;
              };

              if (event.type === "chunk" && event.data) {
                if (currentPlaybackTurn !== activePlaybackTurnIdRef.current || !isPlayingRef.current) break;

                // Decode base64 to PCM bytes
                const binaryStr = atob(event.data);
                const bytes = new Uint8Array(binaryStr.length);
                for (let i = 0; i < binaryStr.length; i++) {
                  bytes[i] = binaryStr.charCodeAt(i);
                }

                const sampleCount = Math.floor(bytes.byteLength / 4);
                if (sampleCount > 0 && isPlayingRef.current && currentPlaybackTurn === activePlaybackTurnIdRef.current) {
                  // Guarantee 4-byte alignment to prevent RangeError across all browsers
                  const pcmBuffer = new ArrayBuffer(sampleCount * 4);
                  new Uint8Array(pcmBuffer).set(bytes.subarray(0, sampleCount * 4));
                  const floatArray = new Float32Array(pcmBuffer);
                  const audioBuffer = ctx.createBuffer(1, floatArray.length, 44100);
                  audioBuffer.getChannelData(0).set(floatArray);

                  const source = ctx.createBufferSource();
                  source.buffer = audioBuffer;
                  source.connect(ctx.destination);

                  // Schedule seamlessly preventing past-time audio glitches
                  const now = ctx.currentTime;
                  if (nextPlayTime < now) {
                    nextPlayTime = now + 0.02;
                  }
                  const startTime = nextPlayTime;
                  source.start(startTime);
                  nextPlayTime = startTime + audioBuffer.duration;

                  activeSourcesRef.current.push(source);
                  lastScheduledSource = source;
                  chunksScheduled++;

                  if (chunksScheduled === 1) {
                    setStatus("playing");
                    onSpeechStartRef.current?.();
                  }

                  // Cleanup completed source nodes
                  source.onended = () => {
                    activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
                  };
                }
              }

              if (event.done === true) break;
            } catch {
              // Ignore malformed SSE lines
            }
          }
        }

        if (currentPlaybackTurn !== activePlaybackTurnIdRef.current || !isPlayingRef.current) {
          setStatus("stopped");
          return;
        }

        if (chunksScheduled === 0) {
          throw new Error("No audio data received from Cartesia voice service.");
        }

        // Safety completion timer based on scheduled audio duration
        const msUntilDone = Math.max(100, Math.ceil((nextPlayTime - ctx.currentTime) * 1000) + 120);
        completionTimeoutRef.current = setTimeout(() => {
          if (isPlayingRef.current && currentPlaybackTurn === activePlaybackTurnIdRef.current) {
            activeSourcesRef.current = [];
            isPlayingRef.current = false;
            setStatus("idle");
            onSpeechEndRef.current?.();
          }
        }, msUntilDone);

        // Attach completion callback to the final scheduled audio chunk
        if (lastScheduledSource) {
          lastScheduledSource.onended = () => {
            if (completionTimeoutRef.current) {
              clearTimeout(completionTimeoutRef.current);
              completionTimeoutRef.current = null;
            }
            if (currentPlaybackTurn === activePlaybackTurnIdRef.current) {
              activeSourcesRef.current = [];
              isPlayingRef.current = false;
              setStatus("idle");
              onSpeechEndRef.current?.();
            }
          };
        }
      } catch (err: unknown) {
        if ((err as Error)?.name === "AbortError" || currentPlaybackTurn !== activePlaybackTurnIdRef.current) {
          setStatus("stopped");
          isPlayingRef.current = false;
          onSpeechEndRef.current?.();
          return;
        }

        const message = err instanceof Error ? err.message : "Voice synthesis temporarily unavailable.";
        console.warn("[useCartesiaTTS] Cartesia voice synthesis unavailable, maintaining visual transcript:", message);

        // Zero robotic fallback: never substitute browser SpeechSynthesis
        setError("Audio playback temporarily unavailable. Spoken transcript displayed above.");
        setStatus("error");
        isPlayingRef.current = false;
        // Proceed with turn completion so interview does not freeze
        onSpeechEndRef.current?.();
      }
    },
    [getAudioContext, stop]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      for (const source of activeSourcesRef.current) {
        try {
          source.stop();
        } catch {}
      }
      activeSourcesRef.current = [];
      audioContextRef.current?.close().catch(() => {});
    };
  }, []);

  return { speak, stop, isPlaying, status, error };
}
