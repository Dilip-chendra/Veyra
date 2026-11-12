/**
 * MicrophoneDiagnosticService — Realtime diagnostics and telemetry for microphone capture & STT transmission.
 *
 * Tracks:
 * - MICROPHONE_PERMISSION: Current permission state ("prompt" | "granted" | "denied" | "unsupported")
 * - MICROPHONE_DEVICE: Currently selected audio input hardware label & device ID
 * - MICROPHONE_TRACK: Live state of the MediaStreamTrack (active, muted, readyState)
 * - AUDIO_CONTEXT: Web Audio API context state ("running" | "suspended" | "closed")
 * - INPUT_AUDIO_LEVEL: Current normalized RMS energy level (0.0 to 1.0)
 * - AUDIO_CHUNK_TRANSMISSION: Running count of 16kHz PCM chunks transmitted over WebSocket
 * - STT_CONNECTION: Live connection state ("idle" | "connecting" | "ready" | "listening" | "error" | "disconnected")
 */

export interface MicrophoneDiagnostics {
  permission: "prompt" | "granted" | "denied" | "unsupported";
  deviceId: string | null;
  deviceLabel: string;
  trackActive: boolean;
  trackMuted: boolean;
  trackReadyState: string;
  audioContextState: "suspended" | "running" | "closed" | "unsupported";
  sampleRate: number;
  channelCount: number;
  inputAudioLevel: number; // 0.0 to 1.0 (RMS)
  peakAudioLevel: number;
  chunksTransmitted: number;
  bytesTransmitted: number;
  lastAudioProcessTime: number;
  sttConnection: "idle" | "connecting" | "ready" | "listening" | "reconnecting" | "error" | "disconnected";
  hasDetectedSpeechEnergy: boolean;
  warning: string | null;
}

export type MicrophoneDiagnosticsListener = (diagnostics: MicrophoneDiagnostics) => void;

export class MicrophoneDiagnosticService {
  private static instance: MicrophoneDiagnosticService | null = null;

  private diagnostics: MicrophoneDiagnostics = {
    permission: "prompt",
    deviceId: null,
    deviceLabel: "",
    trackActive: false,
    trackMuted: false,
    trackReadyState: "none",
    audioContextState: "unsupported",
    sampleRate: 16000,
    channelCount: 1,
    inputAudioLevel: 0,
    peakAudioLevel: 0,
    chunksTransmitted: 0,
    bytesTransmitted: 0,
    lastAudioProcessTime: 0,
    sttConnection: "idle",
    hasDetectedSpeechEnergy: false,
    warning: null,
  };

  private listeners: Set<MicrophoneDiagnosticsListener> = new Set();
  private silenceCheckTimer: NodeJS.Timeout | null = null;
  private recordingStartTime: number = 0;

  private constructor() {
    this.inspectInitialPermission();
  }

  public static getInstance(): MicrophoneDiagnosticService {
    if (!MicrophoneDiagnosticService.instance) {
      if (typeof window !== "undefined") {
        const w = window as unknown as { __veyraMicDiagnosticService?: MicrophoneDiagnosticService };
        if (!w.__veyraMicDiagnosticService) {
          w.__veyraMicDiagnosticService = new MicrophoneDiagnosticService();
        }
        MicrophoneDiagnosticService.instance = w.__veyraMicDiagnosticService;
      } else {
        MicrophoneDiagnosticService.instance = new MicrophoneDiagnosticService();
      }
    }
    return MicrophoneDiagnosticService.instance;
  }

  public getDiagnostics(): MicrophoneDiagnostics {
    return { ...this.diagnostics };
  }

  public subscribe(listener: MicrophoneDiagnosticsListener): () => void {
    this.listeners.add(listener);
    listener(this.getDiagnostics());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    const d = this.getDiagnostics();
    for (const listener of this.listeners) {
      try {
        listener(d);
      } catch (err) {
        console.warn("[MicrophoneDiagnosticService] Listener error:", err);
      }
    }
  }

  private inspectInitialPermission() {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;

    try {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          this.diagnostics.permission = status.state as "prompt" | "granted" | "denied";
          this.notify();

          status.onchange = () => {
            this.diagnostics.permission = status.state as "prompt" | "granted" | "denied";
            if (status.state === "denied") {
              this.diagnostics.warning = "Microphone access was denied. Please allow microphone permissions in your browser.";
            } else if (status.state === "granted") {
              this.diagnostics.warning = null;
            }
            this.notify();
          };
        })
        .catch(() => {
          this.diagnostics.permission = "unsupported";
        });
    } catch {}
  }

  public updateTrack(track: MediaStreamTrack | null, deviceLabel?: string) {
    if (!track) {
      this.diagnostics.trackActive = false;
      this.diagnostics.trackMuted = false;
      this.diagnostics.trackReadyState = "none";
      this.notify();
      return;
    }

    this.diagnostics.trackActive = track.readyState === "live" && track.enabled;
    this.diagnostics.trackMuted = track.muted;
    this.diagnostics.trackReadyState = track.readyState;
    this.diagnostics.deviceLabel = deviceLabel || track.label || "Connected Microphone";
    this.diagnostics.deviceId = (typeof track.getSettings === "function" ? track.getSettings().deviceId : null) || null;
    this.diagnostics.permission = "granted";

    if (track.muted) {
      this.diagnostics.warning = "Microphone track is muted by your system or hardware switch.";
    } else {
      this.diagnostics.warning = null;
    }

    this.notify();
  }

  public updateAudioContextState(state: "suspended" | "running" | "closed", sampleRate = 16000) {
    this.diagnostics.audioContextState = state;
    this.diagnostics.sampleRate = sampleRate;
    this.notify();
  }

  public updateSTTConnection(
    status: "idle" | "connecting" | "ready" | "listening" | "reconnecting" | "error" | "disconnected",
    errorMsg?: string | null
  ) {
    this.diagnostics.sttConnection = status;
    if (errorMsg) {
      this.diagnostics.warning = errorMsg;
    } else if (status === "listening" || status === "ready") {
      if (this.diagnostics.warning?.includes("Speech recognition")) {
        this.diagnostics.warning = null;
      }
    }
    this.notify();
  }

  public recordAudioFrame(energy: number, byteLength: number, isRecording: boolean) {
    this.diagnostics.inputAudioLevel = energy;
    if (energy > this.diagnostics.peakAudioLevel) {
      this.diagnostics.peakAudioLevel = energy;
    }
    if (energy >= 0.015) {
      this.diagnostics.hasDetectedSpeechEnergy = true;
    }
    this.diagnostics.chunksTransmitted++;
    this.diagnostics.bytesTransmitted += byteLength;
    this.diagnostics.lastAudioProcessTime = Date.now();

    // Check for sustained silence during candidate recording
    if (isRecording) {
      if (!this.recordingStartTime) {
        this.recordingStartTime = Date.now();
      } else if (Date.now() - this.recordingStartTime > 4000 && !this.diagnostics.hasDetectedSpeechEnergy) {
        this.diagnostics.warning = "No audio energy detected from microphone. Please check your mic connection or input volume.";
      }
    } else {
      this.recordingStartTime = 0;
    }

    this.notify();
  }

  public resetTurn() {
    this.diagnostics.hasDetectedSpeechEnergy = false;
    this.recordingStartTime = 0;
    if (this.diagnostics.warning?.includes("No audio energy detected")) {
      this.diagnostics.warning = null;
    }
    this.notify();
  }
}
