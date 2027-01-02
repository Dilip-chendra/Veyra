"use client";

import React, { useState, useEffect } from "react";
import { CameraController } from "@/lib/services/cameraController";
import {
  ShieldCheck,
  Maximize2,
  AlertTriangle,
  Eye,
  Camera,
  Copy,
  CheckCircle2,
  ArrowRight,
  Info,
  UserCheck,
  Lock,
  Loader2,
  AlertCircle,
  HelpCircle,
  Mic,
} from "lucide-react";
import type { AssessmentIntegrityMode, AssessmentPolicyTier } from "@/types";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";
import { resolveIntegrityModeConfig } from "@/lib/integrity/assessmentIntegrityModes";

export interface AssessmentConsentState {
  identityCertified: boolean;
  rulesAcknowledged: boolean;
  cameraConsent: boolean;
  accommodationRequested?: boolean;
  micConsent?: boolean;
  cameraDevice?: string;
  micDevice?: string;
}

interface SecureAssessmentModalProps {
  isOpen: boolean;
  onEnterFullscreen: (consents: AssessmentConsentState) => Promise<void> | void;
  onContinueStandard?: () => Promise<void> | void; // Kept as optional for API back-compat, never rendered
  isStarting?: boolean;
  startError?: string | null;
  requireCamera?: boolean;
  candidateName?: string;
  candidateEmail?: string;
  assessmentId?: string;
  targetRole?: string;
  policyTier?: AssessmentPolicyTier;
  integrityMode?: AssessmentIntegrityMode;
}

export const SecureAssessmentModal: React.FC<SecureAssessmentModalProps> = ({
  isOpen,
  onEnterFullscreen,
  isStarting = false,
  startError = null,
  requireCamera = true,
  candidateName,
  candidateEmail,
  assessmentId,
  targetRole,
  policyTier = "PROCTORED",
  integrityMode,
}) => {
  const modeConfig = resolveIntegrityModeConfig({ integrityMode, policyTier });
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);
  const [cameraState, setCameraState] = useState<"PROMPT" | "GRANTED" | "DENIED" | "ACCOMMODATED">("PROMPT");
  const [cameraDeviceLabel, setCameraDeviceLabel] = useState<string>("");
  const [checkingCamera, setCheckingCamera] = useState(false);
  const [micState, setMicState] = useState<"PROMPT" | "GRANTED" | "DENIED">("PROMPT");
  const [micDeviceLabel, setMicDeviceLabel] = useState<string>("");
  const [checkingMic, setCheckingMic] = useState(false);
  const [showAccommodationModal, setShowAccommodationModal] = useState(false);

  // Check camera and microphone permissions and enumerate devices on mount
  useEffect(() => {
    let active = true;

    if (typeof navigator !== "undefined") {
      // 1. Query Camera Permission
      if (navigator.permissions?.query) {
        navigator.permissions
          .query({ name: "camera" as PermissionName })
          .then((status) => {
            if (!active) return;
            if (status.state === "granted") {
              setCameraState("GRANTED");
              CameraController.getInstance().initialize({ enablePreview: true }).catch(() => {});
              navigator.mediaDevices?.enumerateDevices?.().then((devices) => {
                if (!active) return;
                const vid = devices.find((d) => d.kind === "videoinput" && d.label);
                if (vid) setCameraDeviceLabel(vid.label);
              }).catch(() => {});
            } else if (status.state === "denied") {
              setCameraState("DENIED");
            } else {
              setCameraState("PROMPT");
            }

            status.onchange = () => {
              if (!active) return;
              if (status.state === "granted") setCameraState("GRANTED");
              else if (status.state === "denied") setCameraState("DENIED");
            };
          })
          .catch(() => {
            if (active) setCameraState("PROMPT");
          });

        // 2. Query Microphone Permission
        navigator.permissions
          .query({ name: "microphone" as PermissionName })
          .then((status) => {
            if (!active) return;
            if (status.state === "granted") {
              setMicState("GRANTED");
              navigator.mediaDevices?.enumerateDevices?.().then((devices) => {
                if (!active) return;
                const aud = devices.find((d) => d.kind === "audioinput" && d.label);
                if (aud) setMicDeviceLabel(aud.label);
              }).catch(() => {});
            } else if (status.state === "denied") {
              setMicState("DENIED");
            } else {
              setMicState("PROMPT");
            }

            status.onchange = () => {
              if (!active) return;
              if (status.state === "granted") setMicState("GRANTED");
              else if (status.state === "denied") setMicState("DENIED");
            };
          })
          .catch(() => {
            if (active) setMicState("PROMPT");
          });
      }
    }

    return () => {
      active = false;
    };
  }, []);

  const requestCameraAccess = async () => {
    setCheckingCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: "user",
        },
      });
      const track = stream.getVideoTracks()[0];
      const label = track?.label || "Active Camera";
      setCameraDeviceLabel(label);
      setCameraState("GRANTED");

      // Keep acquired live camera stream available for CameraController and LiveRoom
      if (typeof window !== "undefined") {
        (window as unknown as { __veyraLocalCameraStream?: MediaStream }).__veyraLocalCameraStream = stream;
      }
      await CameraController.getInstance().initialize({ stream, enablePreview: true });
    } catch {
      setCameraState("DENIED");
    } finally {
      setCheckingCamera(false);
    }
  };

  const requestMicAccess = async () => {
    setCheckingMic(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const track = stream.getAudioTracks()[0];
      const label = track?.label || "Active Microphone";
      setMicDeviceLabel(label);
      setMicState("GRANTED");

      // Keep acquired live stream globally available so VoiceController never re-prompts after fullscreen entry
      if (typeof window !== "undefined") {
        (window as unknown as { __veyraLocalMicStream?: MediaStream }).__veyraLocalMicStream = stream;
      }
    } catch {
      setMicState("DENIED");
    } finally {
      setCheckingMic(false);
    }
  };

  if (!isOpen) return null;

  const isMicRequired = modeConfig.requireVoice;
  const isCameraRequired = requireCamera && modeConfig.requireCamera;
  const isCameraReady =
    !isCameraRequired || cameraState === "GRANTED" || cameraState === "ACCOMMODATED";
  const isMicReady = !isMicRequired || micState === "GRANTED";
  const canEnterRoom = agreedToPolicy && isCameraReady && isMicReady && !isStarting;

  // Mandatory Security & Device Indicators
  const securityIndicators = [
    {
      id: "ind_1",
      name: "1. Identity Verification",
      status: "VERIFIED" as const,
      statusLabel: "VERIFIED",
      detail: candidateName ? `Certified candidate: ${candidateName}` : "Session bound to registered candidate",
    },
    {
      id: "ind_mic",
      name: "2. Microphone Device Verification",
      status: !isMicRequired
        ? ("VERIFIED" as const)
        : micState === "GRANTED"
          ? ("VERIFIED" as const)
          : micState === "DENIED"
          ? ("FAILED" as const)
          : ("ACTION_REQUIRED" as const),
      statusLabel: !isMicRequired
        ? "NOT REQUIRED"
        : micState === "GRANTED"
          ? "VERIFIED"
          : micState === "DENIED"
          ? "DENIED"
          : "ACTION REQUIRED",
      detail: !isMicRequired
        ? "Text-first Human–AI Collaboration mode — voice microphone disabled"
        : micState === "GRANTED"
          ? (micDeviceLabel ? `Audio device active: ${micDeviceLabel}` : "Microphone input verified")
          : micState === "DENIED"
          ? "Microphone access blocked. Click lock icon in browser address bar to allow."
          : "Microphone permission required for real-time natural dialogue",
    },
    {
      id: "ind_cam",
      name: "3. Camera-Based Presence Monitoring",
      status: !isCameraRequired
        ? ("VERIFIED" as const)
        : cameraState === "GRANTED"
          ? ("VERIFIED" as const)
          : cameraState === "ACCOMMODATED"
          ? ("ACCOMMODATED" as const)
          : cameraState === "DENIED"
          ? ("FAILED" as const)
          : ("ACTION_REQUIRED" as const),
      statusLabel: !isCameraRequired
        ? "NOT REQUIRED"
        : cameraState === "GRANTED"
          ? "VERIFIED"
          : cameraState === "ACCOMMODATED"
          ? "ACCOMMODATED"
          : cameraState === "DENIED"
          ? "FAILED"
          : "ACTION REQUIRED",
      detail: !isCameraRequired
        ? "Camera presence monitoring disabled for this mode"
        : cameraState === "GRANTED"
          ? (cameraDeviceLabel ? `Camera verified: ${cameraDeviceLabel}` : "On-device presence estimation authorized")
          : cameraState === "ACCOMMODATED"
          ? "Approved audio & browser-verified accommodation active"
          : "Explicit permission required for on-device presence supervision",
    },
    {
      id: "ind_fs",
      name: "4. Secure Fullscreen Assessment",
      status: modeConfig.requireFullscreenIfSupported ? ("ACTION_REQUIRED" as const) : ("VERIFIED" as const),
      statusLabel: modeConfig.requireFullscreenIfSupported ? "ACTION REQUIRED" : "OPTIONAL",
      detail: modeConfig.requireFullscreenIfSupported
        ? "Enforced synchronously upon clicking Enter Secure Examination (halts upon exit)"
        : "Standard windowed workspace permitted for collaborative studio workflows",
    },
    {
      id: "ind_vis",
      name: "5. Browser Visibility Monitoring",
      status: "VERIFIED" as const,
      statusLabel: "VERIFIED",
      detail: "Detects tab switching, window blur, and background minimization",
    },
    {
      id: "ind_clip",
      name: "6. Clipboard Integrity Monitoring",
      status: "VERIFIED" as const,
      statusLabel: "VERIFIED",
      detail: "Audits external copy-paste operations and rapid text insertion",
    },
    {
      id: "ind_sess",
      name: "7. Assessment Session Protection",
      status: "VERIFIED" as const,
      statusLabel: "VERIFIED",
      detail: "Cryptographic session token prevents concurrent multi-device access",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                CONTROLLED EXAMINATION ENVIRONMENT
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                Universal Integrity Protocol
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              All Veyrai assessments operate under a standardized examination integrity protocol to ensure fair, reliable and independently verifiable candidate evaluations.
            </p>
          </div>
        </div>

        {/* Preflight State Notice: Dynamically updates once Camera & Microphone permissions are granted */}
        {isMicReady && isCameraReady ? (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[11px] font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>
              {agreedToPolicy ? (
                !isMicRequired && !isCameraRequired ? (
                  <>Text-First Collaboration Ready: <strong>All preflight checks passed — click Enter below to start.</strong></>
                ) : (
                  <>Camera &amp; Microphone Verified: <strong>All preflight checks passed — click Enter Secure Examination below to start.</strong></>
                )
              ) : !isMicRequired && !isCameraRequired ? (
                <>Collaboration Mode Ready: <strong>Accept the integrity agreement below to unlock entry.</strong></>
              ) : (
                <>Camera &amp; Microphone Verified: <strong>Accept the integrity agreement below to unlock Enter Secure Examination.</strong></>
              )}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] font-medium">
            <Info className="w-4 h-4 shrink-0 text-amber-400" />
            <span>Preflight Verification: <strong>Grant camera &amp; microphone access below — the interview, audio, and timer remain paused until you enter.</strong></span>
          </div>
        )}

        {/* Error Display (if start transaction failed) */}
        {startError && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-950/40 border border-rose-800/60 text-xs text-rose-200 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-rose-300">Examination Room Initialization Failed</p>
              <p className="text-[11px] text-rose-200/90 leading-relaxed">{startError}</p>
            </div>
          </div>
        )}

        {/* Candidate Identity Verification Card */}
        <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-xs space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-slate-300 font-semibold">
              <UserCheck className="w-4 h-4 text-emerald-400" />
              <span>Candidate & Session Details</span>
            </div>
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/80 px-2 py-0.5 rounded-md border border-emerald-800/60">
              Session Bound
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1 text-[11px]">
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Candidate</span>
              <span className="text-slate-200 font-medium truncate block">{candidateName || "Authenticated Candidate"}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Target Role</span>
              <span className="text-slate-200 font-medium truncate block">{targetRole || "Software Engineer"}</span>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <span className="text-slate-500 block text-[10px] uppercase">Session Ref</span>
              <span className="text-slate-400 font-mono text-[10px] truncate block">{assessmentId ? assessmentId.slice(0, 16) + "..." : "Active"}</span>
            </div>
          </div>
        </div>

        {/* Mandatory Security Indicators Grid */}
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center justify-between">
            <span>Mandatory Security Indicators</span>
            <span className="text-[10px] text-slate-500 lowercase font-normal">(all required before entry)</span>
          </label>

          <div className="space-y-2">
            {securityIndicators.map((ind) => (
              <div
                key={ind.id}
                className="p-3 rounded-2xl bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="font-semibold text-slate-200 truncate">{ind.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{ind.detail}</div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {ind.id === "ind_mic" && micState !== "GRANTED" && (
                    <button
                      type="button"
                      onClick={requestMicAccess}
                      disabled={checkingMic}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-[10px] font-semibold transition-colors cursor-pointer"
                    >
                      {checkingMic ? "Testing..." : "Verify Mic"}
                    </button>
                  )}

                  {ind.id === "ind_cam" && cameraState === "PROMPT" && (
                    <button
                      type="button"
                      onClick={requestCameraAccess}
                      disabled={checkingCamera}
                      className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-[10px] font-semibold transition-colors cursor-pointer"
                    >
                      {checkingCamera ? "Requesting..." : "Verify Camera"}
                    </button>
                  )}

                  {ind.id === "ind_cam" && cameraState === "DENIED" && (
                    <button
                      type="button"
                      onClick={() => setShowAccommodationModal(true)}
                      className="px-2.5 py-1 bg-amber-600/80 hover:bg-amber-600 text-white rounded-lg text-[10px] font-semibold transition-colors cursor-pointer"
                    >
                      Accommodation
                    </button>
                  )}

                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border shrink-0 ${
                      ind.statusLabel === "VERIFIED"
                        ? "bg-emerald-950 border-emerald-800 text-emerald-400"
                        : ind.statusLabel === "ACCOMMODATED"
                        ? "bg-blue-950 border-blue-800 text-blue-300"
                        : ind.statusLabel === "FAILED" || ind.statusLabel === "DENIED"
                        ? "bg-rose-950 border-rose-800 text-rose-400"
                        : "bg-amber-950 border-amber-800 text-amber-400"
                    }`}
                  >
                    {ind.statusLabel}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Accommodation Modal / Guidance */}
        {showAccommodationModal && (
          <div className="p-4 rounded-2xl bg-blue-950/30 border border-blue-800/60 text-xs space-y-2.5 animate-in fade-in">
            <div className="flex items-center gap-2 text-blue-300 font-semibold">
              <HelpCircle className="w-4 h-4 text-blue-400" />
              <span>Approved Accessibility / Device Accommodation Process</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              If your device does not possess a working camera or if you require an approved accessibility accommodation, you may proceed under the <strong>Approved Audio & Browser-Verified Accommodation</strong>. All other mandatory controls (identity verification, fullscreen lock, visibility tracking, and clipboard audit) remain active.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCameraState("ACCOMMODATED");
                  setShowAccommodationModal(false);
                }}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-[11px] font-semibold transition-colors cursor-pointer"
              >
                Accept Approved Accommodation
              </button>
              <button
                type="button"
                onClick={() => setShowAccommodationModal(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Permitted vs Prohibited Resources */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-900/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-emerald-400 font-semibold text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Permitted During Assessment</span>
            </div>
            <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside">
              {modeConfig.allowExternalAiAssistance ? (
                <>
                  <li>Text-first AI Interaction Lab &amp; Visual Workflow Studio</li>
                  <li>Prompt revisions, BOUNDARY permissions &amp; copy-paste</li>
                  <li>Built-in code sandbox &amp; synthetic workplace tools</li>
                  <li>No forced microphone, camera, or voice auto-connect</li>
                </>
              ) : (
                <>
                  <li>Built-in code editor &amp; terminal</li>
                  <li>Official language documentation</li>
                  <li>Scratchpad / whiteboarding area</li>
                  <li>Natural pauses to think / structure answers</li>
                </>
              )}
            </ul>
          </div>

          <div className="p-3.5 rounded-2xl bg-rose-950/20 border border-rose-900/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-rose-400 font-semibold text-[11px]">
              <Lock className="w-3.5 h-3.5" />
              <span>{modeConfig.allowExternalAiAssistance ? "Boundaries & Fair Attribution" : "Prohibited & Audited"}</span>
            </div>
            <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside">
              {modeConfig.allowExternalAiAssistance ? (
                <>
                  <li>Bypassing server BOUNDARY or platform safety limits</li>
                  <li>Attempting to exfiltrate hidden adversarial test cases</li>
                  <li>Prompt-injection attempts inside synthetic records are tested</li>
                  <li>Real vs simulated AI execution is tracked transparently</li>
                </>
              ) : (
                <>
                  <li>Pasting pre-generated code/solutions</li>
                  <li>Switching tabs or minimizing window</li>
                  <li>Multiple participants in camera view</li>
                  <li>Concurrent sessions on other devices</li>
                </>
              )}
            </ul>
          </div>
        </div>

        {/* Pre-Interview AI Examination Infrastructure Summary (non-distracting) */}
        <AIModelToolbar
          context="pre_interview"
          title="Assessment Voice & Telemetry Architecture"
          interactive={false}
          showCaption={false}
        />

        {/* Privacy & Compliance Notice + Honest Mode Policy Disclosure */}
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-950/50 border border-slate-800/80 text-[11px] text-slate-400">
          <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
          <div className="space-y-1.5 leading-relaxed">
            <p>
              <strong className="text-indigo-300 font-semibold">{modeConfig.label}:</strong>{" "}
              {modeConfig.studentDisclosure.startsWith(`${modeConfig.label}:`)
                ? modeConfig.studentDisclosure.slice(modeConfig.label.length + 1).trimStart()
                : modeConfig.studentDisclosure}
            </p>
            <p>
              <strong className="text-slate-300 font-medium">Privacy, Accessibility & Verification Limits (DPDP Act 2023):</strong> Video and attention estimation are processed locally in temporary memory—zero raw video is uploaded. Authorized accessibility tools (screen readers, assistive dictation, keyboard navigation) are permitted and never classified as cheating. {modeConfig.limitationsDisclosure}
            </p>
          </div>
        </div>

        {/* Mandatory Policy Acknowledgment */}
        <div className="pt-2 border-t border-slate-800">
          <label className="flex items-start gap-3 cursor-pointer p-3 rounded-2xl bg-slate-950/80 border border-slate-800 hover:border-slate-700 transition-colors">
            <input
              type="checkbox"
              checked={agreedToPolicy}
              onChange={(e) => setAgreedToPolicy(e.target.checked)}
              disabled={isStarting}
              className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span className="text-xs text-slate-300 leading-relaxed">
              I certify that I am the individual registered for this assessment. I acknowledge the Universal Examination Security Protocol and consent to mandatory fullscreen enforcement, tab visibility tracking, clipboard integrity auditing, and objective telemetry logging.
            </span>
          </label>
        </div>

        {/* Primary Action Button: Enter Secure Examination (NO Standard Mode button) */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-[11px] text-slate-400">
            {!isMicReady && <span className="text-amber-400 font-medium">Verify microphone access to enable voice evaluation.</span>}
            {isMicReady && !isCameraReady && <span className="text-amber-400 font-medium">Verify camera or request approved accommodation.</span>}
            {isMicReady && isCameraReady && !agreedToPolicy && <span className="text-indigo-400">Certify integrity agreement to unlock examination.</span>}
            {isMicReady && isCameraReady && agreedToPolicy && <span className="text-emerald-400 font-medium">All mandatory preflight checks verified. Ready to enter.</span>}
          </div>

          <button
            type="button"
            disabled={!canEnterRoom}
            onClick={() => {
              if (canEnterRoom) {
                onEnterFullscreen({
                  identityCertified: true,
                  rulesAcknowledged: true,
                  cameraConsent: cameraState === "GRANTED",
                  accommodationRequested: cameraState === "ACCOMMODATED",
                  micConsent: micState === "GRANTED",
                  cameraDevice: cameraDeviceLabel,
                  micDevice: micDeviceLabel,
                });
              }
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
          >
            {isStarting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Entering Examination Room...</span>
              </>
            ) : (
              <>
                <span>ENTER SECURE EXAMINATION</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
