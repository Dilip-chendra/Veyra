"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { AudioIsolationService } from "@/lib/services/audioIsolationService";
import type { MicrophoneRecordingState } from "@/types";

export interface ManagedAgentSessionInfo {
  managedAgentAvailable: boolean;
  agentId?: string;
  wsUrl?: string;
  accessToken?: string;
  voiceId?: string;
  voiceName?: string;
  modelId?: string;
  modelDisplayName?: string;
  interviewerName?: string;
  interviewerGender?: "female" | "male";
  recordingDisclosure?: string;
  sessionCreatePayload?: Record<string, unknown>;
  fallbackMode?: "standalone_voice";
  reason?: string;
}

export interface UseCartesiaManagedAgentOptions {
  interviewId?: string;
  gender?: "female" | "male";
  isMicActive?: boolean;
  isExternalPlaybackActive?: boolean;
  isWelcomePlaying?: boolean;
  interviewerReferenceTexts?: string[];
  elapsedSecondsProvider?: () => number;
  liveContextProvider?: () => {
    activeMode?: string;
    codeState?: Record<string, unknown> | null;
    whiteboardState?: Record<string, unknown> | null;
  } | null;
  onSessionReady?: (meta: { callId: string; modelId?: string; voiceId?: string }) => void;
  onCandidateSpeechStart?: () => void;
  onCandidateTranscript?: (text: string, isFinal: boolean) => void;
  onBargeInDetected?: () => void;
  onAgentTextDelta?: (delta: string) => void;
  onAgentTurnComplete?: (spokenText: string, toolOutcome?: Record<string, unknown>) => void;
  onAgentSpeechStart?: () => void;
  onAgentSpeechEnd?: () => void;
  onModeSwitchRequested?: (
    mode: "avatar" | "coding" | "whiteboard" | "screen",
    payload?: Record<string, unknown>
  ) => void;
  onRecordingStateChange?: (state: MicrophoneRecordingState) => void;
  onAudioEnergyChange?: (energy: number) => void;
  onFallbackRequired?: (reason: string) => void;
}

export interface UseCartesiaManagedAgentReturn {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  stopPlayback: () => void;
  status: "idle" | "connecting" | "ready" | "error" | "disconnected" | "fallback";
  callId: string | null;
  activeModelId: string | null;
  error: string | null;
}

function base64ToInt16Array(b64: string): Int16Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * useCartesiaManagedAgent — Full-Duplex Browser Client for Cartesia Managed Agents WebSocket API.
 *
 * Implements the documented Cartesia Managed Agents protocol:
 * 1. Requests scoped, short-lived WebSocket credentials from POST /api/cartesia/agent-session.
 *    (Falls back cleanly when feature flag is off or quota unavailable.)
 * 2. Connects to wss://api.cartesia.ai/v1/agents/websocket/{agent_id}?access_token=...&cartesia_version=2026-08-14.
 * 3. Sends `session_create` and waits for `session_ready` before transmitting `audio_input` PCM frames.
 * 4. Dispatches `client_tool_call` invocations to /api/interviews/[id]/agent-tool so Veyrai InterviewBrain
 *    remains authoritative for turns, questions, and scoring, returning `client_tool_result`.
 * 5. Handles `audio_output`, instant `audio_output_clear` barge-in, `turn_started`, `turn_output_text_delta`,
 *    `turn_ended`.
 */
export function useCartesiaManagedAgent(
  options: UseCartesiaManagedAgentOptions
): UseCartesiaManagedAgentReturn {
  const [status, setStatus] = useState<
    "idle" | "connecting" | "ready" | "error" | "disconnected" | "fallback"
  >("idle");
  const [callId, setCallId] = useState<string | null>(null);
  const [activeModelId, setActiveModelId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const recentToolCallsRef = useRef<Map<string, number>>(new Map());
  const processedToolCallIdsRef = useRef<Set<string>>(new Set());
  const sessionReadyRef = useRef<boolean>(false);
  const callIdRef = useRef<string | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackContextRef = useRef<AudioContext | null>(null);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const nextPlayTimeRef = useRef<number>(0);
  const agentTurnBufferRef = useRef<string>("");
  const lastToolOutcomeRef = useRef<Record<string, unknown> | undefined>(undefined);
  const isManualDisconnectRef = useRef<boolean>(false);
  const wsGenerationRef = useRef<number>(0);
  const isMicActiveRef = useRef<boolean>(options.isMicActive ?? true);
  const externalPlaybackRef = useRef<boolean>(Boolean(options.isExternalPlaybackActive));
  const isWelcomePlayingRef = useRef<boolean>(Boolean(options.isWelcomePlaying));
  const isAgentAudioPlayingRef = useRef<boolean>(false);
  const isAgentTurnActiveRef = useRef<boolean>(false);
  const lastAgentAudioEndMsRef = useRef<number>(0);
  const playbackHoldTimerRef = useRef<NodeJS.Timeout | null>(null);
  const hasHardwareAecRef = useRef<boolean>(true);
  const noiseFloorRef = useRef<number>(0.005);
  const consecutiveNearEndMsRef = useRef<number>(0);
  const lastFrameTimeMsRef = useRef<number>(0);
  const recentInterviewerTextsRef = useRef<string[]>([]);

  const recordInterviewerUtterance = useCallback((txt: string | null | undefined) => {
    const clean = (txt || "").trim();
    if (!clean) return;
    const prev = recentInterviewerTextsRef.current;
    if (prev[prev.length - 1] !== clean) {
      recentInterviewerTextsRef.current = [...prev.slice(-11), clean];
    }
  }, []);

  useEffect(() => {
    isMicActiveRef.current = options.isMicActive ?? true;
  }, [options.isMicActive]);

  useEffect(() => {
    const active = Boolean(options.isExternalPlaybackActive);
    if (externalPlaybackRef.current && !active) {
      lastAgentAudioEndMsRef.current = Date.now();
    }
    externalPlaybackRef.current = active;
  }, [options.isExternalPlaybackActive]);

  useEffect(() => {
    isWelcomePlayingRef.current = Boolean(options.isWelcomePlaying);
  }, [options.isWelcomePlaying]);

  const optionsRef = useRef(options);
  optionsRef.current = options;

  const stopPlayback = useCallback(() => {
    if (playbackHoldTimerRef.current) {
      clearTimeout(playbackHoldTimerRef.current);
      playbackHoldTimerRef.current = null;
    }
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {}
    }
    activeSourcesRef.current = [];
    if (playbackContextRef.current) {
      nextPlayTimeRef.current = playbackContextRef.current.currentTime;
    }
    if (isAgentAudioPlayingRef.current || isAgentTurnActiveRef.current) {
      lastAgentAudioEndMsRef.current = Date.now();
    }
    isAgentAudioPlayingRef.current = false;
    isAgentTurnActiveRef.current = false;
    optionsRef.current.onAgentSpeechEnd?.();
  }, []);

  const schedulePcmAudio = useCallback((base64Audio: string, sampleRate = 16000) => {
    try {
      if (!playbackContextRef.current || playbackContextRef.current.state === "closed") {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        playbackContextRef.current = new AudioCtx({ sampleRate });
        nextPlayTimeRef.current = playbackContextRef.current.currentTime;
      }
      const ctx = playbackContextRef.current;
      if (ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }

      const pcm16 = base64ToInt16Array(base64Audio);
      if (pcm16.length === 0) return;

      const float32 = new Float32Array(pcm16.length);
      for (let i = 0; i < pcm16.length; i++) {
        float32[i] = pcm16[i] / 32768;
      }

      const audioBuffer = ctx.createBuffer(1, float32.length, sampleRate);
      audioBuffer.copyToChannel(float32, 0);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      if (playbackHoldTimerRef.current) {
        clearTimeout(playbackHoldTimerRef.current);
        playbackHoldTimerRef.current = null;
      }

      const now = ctx.currentTime;
      const startAt = Math.max(now, nextPlayTimeRef.current);
      if (!isAgentAudioPlayingRef.current) {
        isAgentAudioPlayingRef.current = true;
        optionsRef.current.onAgentSpeechStart?.();
      }

      source.onended = () => {
        activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
        if (activeSourcesRef.current.length === 0) {
          // Debounce tail completion so brief inter-chunk gaps do not drop acoustic echo gating
          const holdMs = isAgentTurnActiveRef.current ? 320 : 160;
          if (playbackHoldTimerRef.current) clearTimeout(playbackHoldTimerRef.current);
          playbackHoldTimerRef.current = setTimeout(() => {
            if (activeSourcesRef.current.length === 0) {
              isAgentAudioPlayingRef.current = false;
              lastAgentAudioEndMsRef.current = Date.now();
              optionsRef.current.onAgentSpeechEnd?.();
            }
          }, holdMs);
        }
      };

      source.start(startAt);
      nextPlayTimeRef.current = startAt + audioBuffer.duration;
      activeSourcesRef.current.push(source);
    } catch (err) {
      console.warn("[useCartesiaManagedAgent] Audio playback decode warning:", err);
    }
  }, []);

  const disconnect = useCallback(() => {
    isManualDisconnectRef.current = true;
    wsGenerationRef.current++;
    sessionReadyRef.current = false;


    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current = null;
    }

    if (micContextRef.current && micContextRef.current.state !== "closed") {
      micContextRef.current.close().catch(() => {});
      micContextRef.current = null;
    }

    // Do not kill preflight global stream prematurely if owned by modal, only detach local ref
    micStreamRef.current = null;
    stopPlayback();

    if (playbackContextRef.current && playbackContextRef.current.state !== "closed") {
      playbackContextRef.current.close().catch(() => {});
      playbackContextRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close(1000, "Session ended");
      } catch {}
      wsRef.current = null;
    }

    setStatus("disconnected");
  }, [stopPlayback]);

  const startMicCapture = useCallback(async () => {
    try {
      const globalStream = (window as unknown as { __veyraLocalMicStream?: MediaStream })
        .__veyraLocalMicStream;

      const stream =
        globalStream && globalStream.active && globalStream.getAudioTracks().some((t) => t.readyState === "live")
          ? globalStream
          : await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                channelCount: 1,
                sampleRate: 16000,
              },
            });

      micStreamRef.current = stream;

      // Verify and enforce browser acoustic echo cancellation & noise suppression on active track
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        try {
          const settings = audioTrack.getSettings?.() || {};
          if (settings.echoCancellation === false || settings.noiseSuppression === false) {
            await audioTrack.applyConstraints({
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }).catch(() => {});
          }
          const updated = audioTrack.getSettings?.() || {};
          hasHardwareAecRef.current = updated.echoCancellation !== false;
        } catch {
          hasHardwareAecRef.current = true;
        }
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx({ sampleRate: 16000 });
      micContextRef.current = ctx;
      if (ctx.state === "suspended") {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(1024, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (event) => {
        if (!sessionReadyRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          return;
        }
        if (!isMicActiveRef.current) {
          consecutiveNearEndMsRef.current = 0;
          optionsRef.current.onAudioEnergyChange?.(0);
          return;
        }

        const input = event.inputBuffer.getChannelData(0);
        let sumSq = 0;
        const pcm16 = new Int16Array(input.length);
        for (let i = 0; i < input.length; i++) {
          const s = Math.max(-1, Math.min(1, input[i]));
          sumSq += s * s;
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        const rms = Math.sqrt(sumSq / input.length);
        const nowMs = Date.now();
        const frameDeltaMs = lastFrameTimeMsRef.current > 0
          ? Math.min(120, Math.max(16, nowMs - lastFrameTimeMsRef.current))
          : 64;
        lastFrameTimeMsRef.current = nowMs;

        const isPlaybackActive =
          isAgentAudioPlayingRef.current ||
          isAgentTurnActiveRef.current ||
          externalPlaybackRef.current;

        // Track near-end sustained energy vs ambient floor
        const candidateFloorGate = Math.max(0.04, noiseFloorRef.current * 3.8);
        if (!isPlaybackActive && rms < candidateFloorGate) {
          noiseFloorRef.current = noiseFloorRef.current * 0.94 + rms * 0.06;
        }

        if (isPlaybackActive && rms >= candidateFloorGate) {
          consecutiveNearEndMsRef.current += frameDeltaMs;
        } else if (isPlaybackActive) {
          consecutiveNearEndMsRef.current = Math.max(0, consecutiveNearEndMsRef.current - frameDeltaMs);
        } else {
          consecutiveNearEndMsRef.current = 0;
        }

        const gate = AudioIsolationService.shouldSuppressPlaybackBleed({
          frameRms: rms,
          noiseFloor: noiseFloorRef.current,
          isAiSpeaking: isPlaybackActive,
          lastAiSpeechEndMs: lastAgentAudioEndMsRef.current,
          nowMs,
          cooldownMs: hasHardwareAecRef.current ? 450 : 1100,
          hasHardwareEchoCancellation: hasHardwareAecRef.current,
          isWelcomePlaying: isWelcomePlayingRef.current,
          consecutiveNearEndMs: consecutiveNearEndMsRef.current,
        });

        if (gate.triggerBargeIn) {
          consecutiveNearEndMsRef.current = 0;
          stopPlayback();
          try {
            wsRef.current.send(JSON.stringify({ type: "audio_output_clear" }));
          } catch {}
          optionsRef.current.onBargeInDetected?.();
        }

        if (gate.suppress) {
          // Strict audio isolation: do NOT forward speaker/playback bleed into Cartesia audio_input
          optionsRef.current.onAudioEnergyChange?.(0);
          return;
        }

        optionsRef.current.onAudioEnergyChange?.(Math.min(1, rms * 6));

        wsRef.current.send(
          JSON.stringify({
            type: "audio_input",
            audio: arrayBufferToBase64(pcm16.buffer),
          })
        );
      };

      // CRITICAL AUDIO ISOLATION FIX: Never route mic source directly to audible ctx.destination
      // (zero-gain sink keeps ScriptProcessor alive without creating speaker sidetone/loopback!)
      const muteNode = ctx.createGain();
      muteNode.gain.setValueAtTime(0, ctx.currentTime);
      source.connect(processor);
      processor.connect(muteNode);
      muteNode.connect(ctx.destination);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(`Microphone access error: ${msg}`);
      optionsRef.current.onFallbackRequired?.(`Mic capture failed: ${msg}`);
    }
  }, []);

  const handleClientToolCall = useCallback(
    async (msg: {
      tool_call_id?: string;
      tool_name?: string;
      parameters?: Record<string, unknown>;
      expects_response?: boolean;
      name?: string;
      arguments?: Record<string, unknown>;
    }) => {
      const pathInterviewId =
        typeof window !== "undefined"
          ? window.location.pathname.match(/^\/interviews\/([^/]+)\/live/)?.[1] || ""
          : "";
      const interviewId = optionsRef.current.interviewId || pathInterviewId;
      const rawToolName = msg.tool_name || msg.name || (msg as any)?.function?.name || (msg as any)?.tool?.name || "";
      const toolName = String(rawToolName).trim();
      const toolCallId = msg.tool_call_id;
      const dedupKey = `${toolName}:${JSON.stringify(msg.arguments || {})}`;
      const nowMs = Date.now();
      const recentCalls = recentToolCallsRef.current;
      if (toolCallId && processedToolCallIdsRef.current.has(toolCallId)) {
        return;
      }
      if (toolCallId) {
        processedToolCallIdsRef.current.add(toolCallId);
      }
      const isRoundTool =
        toolName === "switch_interview_round" ||
        toolName === "request_coding_task" ||
        toolName === "request_system_design_task" ||
        toolName === "request_mode_change";
      if (isRoundTool) {
        const lastSame = recentCalls.get(dedupKey);
        if (lastSame && nowMs - lastSame < 5000) {
          // Return cached confirmation silently without re-firing round generation or duplicate speech
          const ws = wsRef.current;
          if (ws && ws.readyState === WebSocket.OPEN && toolCallId) {
            ws.send(
              JSON.stringify({
                type: "client_tool_result",
                tool_call_id: toolCallId,
                result: JSON.stringify({
                  ok: true,
                  deduplicated: true,
                  message: "Round transition already in progress or completed. Do not repeat the switch announcement.",
                }),
                is_error: false,
              })
            );
          }
          return;
        }
        recentCalls.set(dedupKey, nowMs);
      }

      let resultPayload: Record<string, unknown> = {
        ok: false,
        error: "Unable to dispatch workspace action right now. Please try clicking the round button or asking again.",
      };

      if (interviewId && toolName) {
        const elapsedSeconds = optionsRef.current.elapsedSecondsProvider
          ? optionsRef.current.elapsedSecondsProvider()
          : 0;
        const rawArgs = (msg.parameters || msg.arguments || {}) as Record<string, unknown>;
        // Security: never forward an external interview_id supplied by conversation/tool params
        const sanitizedArgs: Record<string, unknown> = { ...rawArgs };
        delete sanitizedArgs.interview_id;
        delete sanitizedArgs.interviewId;

        const liveContext = optionsRef.current.liveContextProvider
          ? optionsRef.current.liveContextProvider()
          : undefined;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await fetch(`/api/interviews/${encodeURIComponent(interviewId)}/agent-tool`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                toolName,
                args: sanitizedArgs,
                elapsedSeconds,
                callId: callIdRef.current,
                liveContext,
                attempt,
              }),
            });
            const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
            if (res.status >= 500 && attempt === 0) {
              continue;
            }
            resultPayload =
              json && typeof json === "object"
                ? { ok: Boolean(json.ok), ...json }
                : { ok: false, error: "Temporary communication issue with the interview workspace." };
            lastToolOutcomeRef.current = resultPayload;

            if (resultPayload.ok && resultPayload.shouldSwitchMode && typeof resultPayload.shouldSwitchMode === "string") {
              optionsRef.current.onModeSwitchRequested?.(
                resultPayload.shouldSwitchMode as "avatar" | "coding" | "whiteboard" | "screen",
                resultPayload
              );
            }
            break;
          } catch (err: unknown) {
            if (attempt === 0) continue;
            resultPayload = {
              ok: false,
              error: err instanceof Error ? err.message : "Tool execution request failed",
            };
          }
        }
      } else if (!toolName) {
        resultPayload = { ok: false, error: "Unsupported tool request." };
      }

      if (toolCallId && msg.expects_response !== false && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: "client_tool_result",
            tool_call_id: toolCallId,
            result: JSON.stringify(resultPayload),
            is_error: resultPayload.ok !== true,
          })
        );
      }
    },
    []
  );

  const connect = useCallback(async (): Promise<boolean> => {
    const interviewId = optionsRef.current.interviewId;
    if (!interviewId) {
      setStatus("fallback");
      return false;
    }

    isManualDisconnectRef.current = false;
    sessionReadyRef.current = false;
    setStatus("connecting");
    setError(null);

    try {
      const res = await fetch("/api/cartesia/agent-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewId,
          gender: optionsRef.current.gender || "female",
        }),
      });

      const sessionData = (await res.json()) as ManagedAgentSessionInfo;
      if (!res.ok || !sessionData.managedAgentAvailable || !sessionData.wsUrl) {
        setStatus("fallback");
        optionsRef.current.onFallbackRequired?.(
          sessionData.reason || "Managed Agent disabled or quota unavailable."
        );
        return false;
      }

      setActiveModelId(sessionData.modelId || null);

      return await new Promise<boolean>((resolve) => {
        const myGen = ++wsGenerationRef.current;
        const ws = new WebSocket(sessionData.wsUrl!);
        wsRef.current = ws;
        let resolved = false;

        const timeout = setTimeout(() => {
          if (wsGenerationRef.current !== myGen) return;
          if (!resolved) {
            resolved = true;
            setStatus("fallback");
            optionsRef.current.onFallbackRequired?.("Managed Agent WebSocket connection timed out.");
            resolve(false);
          }
        }, 8000);

        ws.onopen = () => {
          if (wsGenerationRef.current !== myGen) {
            try { ws.close(); } catch {}
            return;
          }
          ws.send(
            JSON.stringify(
              sessionData.sessionCreatePayload || {
                type: "session_create",
                audio: {
                  input_format: "pcm_16000",
                  output_delivery: "speaking_pace",
                },
              }
            )
          );
        };

        ws.onmessage = async (evt) => {
          if (wsGenerationRef.current !== myGen) return;
          try {
            const msg = JSON.parse(String(evt.data));

            switch (msg.type) {
              case "session_ready": {
                clearTimeout(timeout);
                sessionReadyRef.current = true;
                callIdRef.current = msg.call_id || null;
                setCallId(msg.call_id || null);
                setStatus("ready");
                optionsRef.current.onRecordingStateChange?.("LISTENING");
                optionsRef.current.onSessionReady?.({
                  callId: msg.call_id || "",
                  modelId: sessionData.modelId,
                  voiceId: sessionData.voiceId,
                });
                await startMicCapture();
                if (!resolved) {
                  resolved = true;
                  resolve(true);
                }
                break;
              }

              case "audio_output": {
                if (typeof msg.audio === "string") {
                  schedulePcmAudio(msg.audio, 16000);
                }
                break;
              }

              case "audio_output_clear": {
                stopPlayback();
                break;
              }

              case "turn_started": {
                if (msg.role === "user") {
                  if (
                    !isMicActiveRef.current ||
                    isWelcomePlayingRef.current ||
                    externalPlaybackRef.current
                  ) {
                    break;
                  }
                  optionsRef.current.onRecordingStateChange?.("RECORDING");
                  optionsRef.current.onCandidateSpeechStart?.();
                } else {
                  isAgentTurnActiveRef.current = true;
                  agentTurnBufferRef.current = "";
                  optionsRef.current.onRecordingStateChange?.("AI_RESPONDING");
                }
                break;
              }

              case "turn_output_text_delta": {
                const delta = String(msg.delta || msg.text || "");
                agentTurnBufferRef.current += delta;
                optionsRef.current.onAgentTextDelta?.(delta);
                break;
              }

              case "turn_ended": {
                if (msg.role === "user") {
                  const candidateText = String(msg.text || "").trim();
                  if (!candidateText || !isMicActiveRef.current) {
                    optionsRef.current.onRecordingStateChange?.("LISTENING");
                    break;
                  }
                  if (AudioIsolationService.isIsolatedHesitation(candidateText)) {
                    optionsRef.current.onRecordingStateChange?.("LISTENING");
                    break;
                  }
                  const inCooldown =
                    isAgentAudioPlayingRef.current ||
                    isAgentTurnActiveRef.current ||
                    externalPlaybackRef.current ||
                    Date.now() - lastAgentAudioEndMsRef.current < 2200;
                  const refSources = [
                    agentTurnBufferRef.current,
                    ...recentInterviewerTextsRef.current,
                    ...(optionsRef.current.interviewerReferenceTexts || []),
                  ];
                  if (
                    AudioIsolationService.isAcousticEcho(candidateText, refSources, {
                      isAiSpeakingOrCooldown: inCooldown,
                    })
                  ) {
                    console.log("[ManagedAgent] Suppressed echoed interviewer speech:", candidateText);
                    optionsRef.current.onRecordingStateChange?.("LISTENING");
                    break;
                  }
                  optionsRef.current.onCandidateTranscript?.(candidateText, true);
                  optionsRef.current.onRecordingStateChange?.("PROCESSING_RESPONSE");
                } else {
                  isAgentTurnActiveRef.current = false;
                  const fullAgentText = String(msg.text || agentTurnBufferRef.current || "").trim();
                  if (fullAgentText) {
                    recordInterviewerUtterance(fullAgentText);
                    optionsRef.current.onAgentTurnComplete?.(
                      fullAgentText,
                      lastToolOutcomeRef.current
                    );
                  }
                  lastToolOutcomeRef.current = undefined;
                  agentTurnBufferRef.current = "";
                  optionsRef.current.onRecordingStateChange?.("LISTENING");
                }
                break;
              }

              case "client_tool_call": {
                await handleClientToolCall(msg);
                break;
              }

              case "error": {
                const errMsg = String(msg.message || "Cartesia Managed Agent runtime error");
                setError(errMsg);
                if (!sessionReadyRef.current && !resolved) {
                  clearTimeout(timeout);
                  resolved = true;
                  setStatus("fallback");
                  optionsRef.current.onFallbackRequired?.(errMsg);
                  resolve(false);
                }
                break;
              }
            }
          } catch {}
        };

        ws.onerror = () => {
          clearTimeout(timeout);
          if (!resolved) {
            resolved = true;
            setStatus("fallback");
            optionsRef.current.onFallbackRequired?.("Managed Agent WebSocket transport error.");
            resolve(false);
          }
        };

        ws.onclose = () => {
          clearTimeout(timeout);
          sessionReadyRef.current = false;
          if (!isManualDisconnectRef.current && !resolved) {
            resolved = true;
            setStatus("fallback");
            optionsRef.current.onFallbackRequired?.("Managed Agent WebSocket closed unexpectedly.");
            resolve(false);
          } else if (!isManualDisconnectRef.current) {
            setStatus("disconnected");
          }
        };
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus("fallback");
      optionsRef.current.onFallbackRequired?.(msg);
      return false;
    }
  }, [handleClientToolCall, schedulePcmAudio, startMicCapture, stopPlayback]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    connect,
    disconnect,
    stopPlayback,
    status,
    callId,
    activeModelId,
    error,
  };
}
