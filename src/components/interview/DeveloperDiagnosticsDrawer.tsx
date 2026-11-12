"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Camera,
  Mic,
  Activity,
  Cpu,
  Volume2,
  MessageSquare,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
} from "lucide-react";
import { MicrophoneDiagnosticService, MicrophoneDiagnostics } from "@/lib/services/microphoneDiagnosticService";
import type { TranscriptItem } from "./LiveTranscript";
import type { AuthoritativeInterviewState, MicrophoneRecordingState } from "@/types";

interface DeveloperDiagnosticsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cameraState: {
    permissionGranted: boolean;
    streamAvailable: boolean;
    videoTrackLive: boolean;
    previewConnected: boolean;
    previewPlaying: boolean;
    candidateCameraEnabled: boolean;
    proctoringCaptureActive: boolean;
    deviceLabel?: string;
    activeTrackId?: string | null;
    broadcastState?: string;
  };
  authoritativeState: AuthoritativeInterviewState;
  recordingState: MicrophoneRecordingState;
  partialTranscript: string;
  interviewerGender?: "female" | "male";
  isAiSpeaking: boolean;
  transcripts: TranscriptItem[];
  activeTurnId: string | null;
  elapsedSeconds: number;
  durationMinutes: number;
  integrityViolationsCount: number;
}

export const DeveloperDiagnosticsDrawer: React.FC<DeveloperDiagnosticsDrawerProps> = ({
  isOpen,
  onClose,
  cameraState,
  authoritativeState,
  recordingState,
  partialTranscript,
  interviewerGender = "female",
  isAiSpeaking,
  transcripts,
  activeTurnId,
  elapsedSeconds,
  durationMinutes,
  integrityViolationsCount,
}) => {
  const [diagnostics, setDiagnostics] = useState<MicrophoneDiagnostics>(
    MicrophoneDiagnosticService.getInstance().getDiagnostics()
  );

  // Subscribe to real-time microphone diagnostic updates
  useEffect(() => {
    if (!isOpen) return;

    const unsubscribe = MicrophoneDiagnosticService.getInstance().subscribe((d) => {
      setDiagnostics(d);
    });

    return unsubscribe;
  }, [isOpen]);

  if (!isOpen) return null;

  // Compute conversation metrics
  const candidateWords = transcripts
    .filter((t) => t.role === "candidate")
    .reduce((acc, t) => acc + (t.text ? t.text.split(/\s+/).filter(Boolean).length : 0), 0);

  const interviewerWords = transcripts
    .filter((t) => t.role === "interviewer")
    .reduce((acc, t) => acc + (t.text ? t.text.split(/\s+/).filter(Boolean).length : 0), 0);

  const voiceId =
    interviewerGender === "male"
      ? "Marcus Vance (04313f83-e1db-4966-b333-8ec2e99dcf5f)"
      : "Elena Rostova (248be419-c632-4f23-adf1-5324ed7dbf10)";

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-950/70 backdrop-blur-sm flex justify-end">
      <div
        className="w-full max-w-lg bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl animate-in slide-in-from-right duration-200"
        role="dialog"
        aria-label="Developer Diagnostics"
      >
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-indigo-400" />
            <div>
              <h2 className="text-sm font-bold text-white tracking-wide">Developer Diagnostics</h2>
              <p className="text-[11px] text-slate-400">Real-time hardware, media streams & pipeline telemetry</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Close Diagnostics"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content sections */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs font-mono">
          {/* 1. CAMERA */}
          <section className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-200 font-bold border-b border-slate-800/80 pb-1.5">
              <span className="flex items-center gap-1.5 text-indigo-300">
                <Camera className="w-4 h-4" /> 1. CAMERA SUBSYSTEM
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  cameraState.previewConnected && cameraState.videoTrackLive
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                }`}
              >
                {cameraState.previewConnected && cameraState.videoTrackLive ? "ACTIVE" : "INACTIVE"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-400 pt-1">
              <div>
                <span className="text-slate-500">Permission: </span>
                <span className={cameraState.permissionGranted ? "text-emerald-400" : "text-amber-400"}>
                  {cameraState.permissionGranted ? "GRANTED" : "NOT_GRANTED"}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Stream Ready: </span>
                <span className={cameraState.streamAvailable ? "text-emerald-400" : "text-rose-400"}>
                  {String(cameraState.streamAvailable)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Track Live: </span>
                <span className={cameraState.videoTrackLive ? "text-emerald-400" : "text-rose-400"}>
                  {String(cameraState.videoTrackLive)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Preview Attached: </span>
                <span className={cameraState.previewConnected ? "text-emerald-400" : "text-slate-400"}>
                  {String(cameraState.previewConnected)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Preview Playing: </span>
                <span className={cameraState.previewPlaying ? "text-emerald-400" : "text-slate-400"}>
                  {String(cameraState.previewPlaying)}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Candidate Enabled: </span>
                <span className={cameraState.candidateCameraEnabled ? "text-emerald-400" : "text-slate-400"}>
                  {String(cameraState.candidateCameraEnabled)}
                </span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">Proctoring Capture: </span>
                <span className={cameraState.proctoringCaptureActive ? "text-emerald-400" : "text-slate-400"}>
                  {cameraState.proctoringCaptureActive ? "ACTIVE (Frame Analysis Running)" : "DISABLED"}
                </span>
              </div>
              <div className="col-span-2 truncate">
                <span className="text-slate-500">Device: </span>
                <span className="text-slate-300">{cameraState.deviceLabel || "Default Camera"}</span>
              </div>
              {cameraState.activeTrackId && (
                <div className="col-span-2 truncate">
                  <span className="text-slate-500">Track ID: </span>
                  <span className="text-slate-400">{cameraState.activeTrackId}</span>
                </div>
              )}
            </div>
          </section>

          {/* 2. MICROPHONE */}
          <section className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-200 font-bold border-b border-slate-800/80 pb-1.5">
              <span className="flex items-center gap-1.5 text-indigo-300">
                <Mic className="w-4 h-4" /> 2. MICROPHONE SUBSYSTEM
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  diagnostics.trackActive && !diagnostics.trackMuted
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                }`}
              >
                {diagnostics.trackActive && !diagnostics.trackMuted ? "CAPTURING" : "OFFLINE"}
              </span>
            </div>
            <div className="space-y-1.5 pt-1 text-slate-400">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-slate-500">Permission: </span>
                  <span className={diagnostics.permission === "granted" ? "text-emerald-400" : "text-amber-400"}>
                    {diagnostics.permission.toUpperCase()}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Track Muted: </span>
                  <span className={diagnostics.trackMuted ? "text-rose-400" : "text-emerald-400"}>
                    {String(diagnostics.trackMuted)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">AudioContext: </span>
                  <span className={diagnostics.audioContextState === "running" ? "text-emerald-400" : "text-amber-400"}>
                    {diagnostics.audioContextState}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Sample Rate: </span>
                  <span className="text-slate-300">{diagnostics.sampleRate} Hz</span>
                </div>
                <div>
                  <span className="text-slate-500">Chunks Sent: </span>
                  <span className="text-slate-300">{diagnostics.chunksTransmitted.toLocaleString()}</span>
                </div>
                <div>
                  <span className="text-slate-500">Bytes Sent: </span>
                  <span className="text-slate-300">
                    {(diagnostics.bytesTransmitted / 1024).toFixed(1)} KB
                  </span>
                </div>
              </div>

              {/* RMS Audio Meter */}
              <div className="pt-1">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-500">Input Energy (RMS):</span>
                  <span className="text-slate-300">{(diagnostics.inputAudioLevel * 100).toFixed(1)}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 transition-all duration-75"
                    style={{ width: `${Math.min(100, diagnostics.inputAudioLevel * 100)}%` }}
                  />
                </div>
              </div>

              {diagnostics.warning && (
                <div className="flex items-center gap-1.5 p-2 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{diagnostics.warning}</span>
                </div>
              )}
            </div>
          </section>

          {/* 3. SPEECH RECOGNITION (STT) */}
          <section className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-200 font-bold border-b border-slate-800/80 pb-1.5">
              <span className="flex items-center gap-1.5 text-indigo-300">
                <RefreshCw className="w-4 h-4" /> 3. SPEECH RECOGNITION (STT)
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Cartesia Ink-2
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-400 pt-1">
              <div>
                <span className="text-slate-500">Connection: </span>
                <span className={diagnostics.sttConnection === "ready" || diagnostics.sttConnection === "listening" ? "text-emerald-400" : "text-amber-400"}>
                  {diagnostics.sttConnection.toUpperCase()}
                </span>
              </div>
              <div>
                <span className="text-slate-500">VAD / Recording: </span>
                <span className="text-slate-300 font-semibold">{recordingState}</span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">Protocol: </span>
                <span className="text-slate-400">WebSocket 16kHz PCM Little-Endian Relay</span>
              </div>
              <div className="col-span-2">
                <span className="text-slate-500">Partial Transcript: </span>
                <span className="text-indigo-300 italic">
                  {partialTranscript ? `"${partialTranscript}"` : "—"}
                </span>
              </div>
            </div>
          </section>

          {/* 4. AI & INTERVIEW BRAIN */}
          <section className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-200 font-bold border-b border-slate-800/80 pb-1.5">
              <span className="flex items-center gap-1.5 text-indigo-300">
                <Cpu className="w-4 h-4" /> 4. AI INTERVIEW BRAIN
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                Adaptive Brain
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-400 pt-1">
              <div className="col-span-2">
                <span className="text-slate-500">Authoritative State: </span>
                <span className="text-purple-300 font-bold">{authoritativeState}</span>
              </div>
              <div className="col-span-2 truncate">
                <span className="text-slate-500">Active Turn: </span>
                <span className="text-slate-300">{activeTurnId || "None"}</span>
              </div>
              <div>
                <span className="text-slate-500">Total Turns: </span>
                <span className="text-slate-300">{transcripts.length}</span>
              </div>
              <div>
                <span className="text-slate-500">Evaluation: </span>
                <span className="text-emerald-400">Live Rubric Active</span>
              </div>
            </div>
          </section>

          {/* 5. TEXT-TO-SPEECH (TTS) */}
          <section className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-200 font-bold border-b border-slate-800/80 pb-1.5">
              <span className="flex items-center gap-1.5 text-indigo-300">
                <Volume2 className="w-4 h-4" /> 5. TEXT-TO-SPEECH (TTS)
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  isAiSpeaking
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-slate-700/30 text-slate-400 border border-slate-700/50"
                }`}
              >
                {isAiSpeaking ? "PLAYING" : "IDLE"}
              </span>
            </div>
            <div className="space-y-1.5 text-slate-400 pt-1">
              <div>
                <span className="text-slate-500">Provider: </span>
                <span className="text-slate-300">Cartesia Sonic-3.6 (Low-Latency Neural)</span>
              </div>
              <div>
                <span className="text-slate-500">Voice Persona: </span>
                <span className="text-indigo-300">{voiceId}</span>
              </div>
              <div>
                <span className="text-slate-500">Audio Pipeline: </span>
                <span className="text-slate-400">PCM 44.1kHz WebAudio AudioBufferSource</span>
              </div>
            </div>
          </section>

          {/* 6. CONVERSATION & INTEGRITY */}
          <section className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-slate-200 font-bold border-b border-slate-800/80 pb-1.5">
              <span className="flex items-center gap-1.5 text-indigo-300">
                <MessageSquare className="w-4 h-4" /> 6. CONVERSATION & INTEGRITY
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                  integrityViolationsCount === 0
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                }`}
              >
                {integrityViolationsCount === 0 ? "SECURE" : `${integrityViolationsCount} VIOLATIONS`}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-slate-400 pt-1">
              <div>
                <span className="text-slate-500">Candidate Words: </span>
                <span className="text-slate-200 font-semibold">{candidateWords.toLocaleString()}</span>
              </div>
              <div>
                <span className="text-slate-500">Interviewer Words: </span>
                <span className="text-slate-200 font-semibold">{interviewerWords.toLocaleString()}</span>
              </div>
              <div>
                <span className="text-slate-500">Elapsed Time: </span>
                <span className="text-slate-300">
                  {Math.floor(elapsedSeconds / 60)}m {elapsedSeconds % 60}s
                </span>
              </div>
              <div>
                <span className="text-slate-500">Target Duration: </span>
                <span className="text-slate-300">{durationMinutes}m</span>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
            <span>Diagnostics Telemetry Connected</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
