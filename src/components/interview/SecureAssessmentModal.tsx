"use client";

import React, { useState } from "react";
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
  FileText,
  Lock,
  Loader2,
  AlertCircle,
} from "lucide-react";
import type { AssessmentPolicyTier } from "@/types";

export interface AssessmentConsentState {
  identityCertified: boolean;
  rulesAcknowledged: boolean;
  cameraConsent: boolean;
}

interface SecureAssessmentModalProps {
  isOpen: boolean;
  onEnterFullscreen: (consents: AssessmentConsentState) => Promise<void> | void;
  onContinueStandard: () => Promise<void> | void;
  isStarting?: boolean;
  startError?: string | null;
  requireCamera?: boolean;
  candidateName?: string;
  candidateEmail?: string;
  assessmentId?: string;
  targetRole?: string;
  policyTier?: AssessmentPolicyTier;
}

export const SecureAssessmentModal: React.FC<SecureAssessmentModalProps> = ({
  isOpen,
  onEnterFullscreen,
  onContinueStandard,
  isStarting = false,
  startError = null,
  requireCamera = false,
  candidateName,
  candidateEmail,
  assessmentId,
  targetRole,
  policyTier = "PROCTORED",
}) => {
  const [agreedToRules, setAgreedToRules] = useState(false);
  const [agreedToIdentity, setAgreedToIdentity] = useState(false);
  const [cameraConsent, setCameraConsent] = useState(requireCamera);

  if (!isOpen) return null;

  const isHighAssurance = policyTier === "HIGH_ASSURANCE" || policyTier === "PROCTORED";
  const canEnterRoom = agreedToRules && agreedToIdentity && !isStarting;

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
              <h2 className="text-lg sm:text-xl font-bold text-white">
                Controlled Examination Environment
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {policyTier} Tier
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Please verify your identity and review assessment integrity policies before launching your session.
            </p>
          </div>
        </div>

        {/* Preflight State Notice: Interview has NOT started yet */}
        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-[11px] font-medium">
          <Info className="w-4 h-4 shrink-0 text-amber-400" />
          <span>Session Status: <strong>Preflight Setup — The interview and timer have not started.</strong></span>
        </div>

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
          <div className="flex items-center gap-2 text-slate-300 font-semibold">
            <UserCheck className="w-4 h-4 text-emerald-400" />
            <span>Candidate & Session Details</span>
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

        {/* Permitted vs Prohibited Resources */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-emerald-950/20 border border-emerald-900/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-emerald-400 font-semibold text-[11px]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Permitted During Assessment</span>
            </div>
            <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside">
              <li>Built-in code editor & terminal</li>
              <li>Official language documentation</li>
              <li>Scratchpad / whiteboarding area</li>
              <li>Natural pauses to think / structure answers</li>
            </ul>
          </div>

          <div className="p-3.5 rounded-2xl bg-rose-950/20 border border-rose-900/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-rose-400 font-semibold text-[11px]">
              <Lock className="w-3.5 h-3.5" />
              <span>Prohibited & Audited</span>
            </div>
            <ul className="text-[11px] text-slate-300 space-y-1 list-disc list-inside">
              <li>Pasting pre-generated code/solutions</li>
              <li>Switching tabs or minimizing window</li>
              <li>Multiple participants in camera view</li>
              <li>Concurrent sessions on other devices</li>
            </ul>
          </div>
        </div>

        {/* DPDP Act 2023 / Privacy Compliance Notice */}
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-950/50 border border-slate-800/80 text-[11px] text-slate-400">
          <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-slate-300 font-medium">Privacy & Compliance (DPDP Act 2023):</strong> Video and attention estimation is processed 100% on your device in temporary memory. Zero raw video is uploaded or permanently stored. You maintain the right to human adjudication of any flagged anomaly.
          </p>
        </div>

        {/* Consent Checkboxes — ONLY update local state */}
        <div className="space-y-2.5 pt-2 border-t border-slate-800">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={agreedToIdentity}
              onChange={(e) => setAgreedToIdentity(e.target.checked)}
              disabled={isStarting}
              className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span className="text-xs text-slate-300">
              I certify that I am the individual registered for this assessment and will complete it independently without unauthorized assistance.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={agreedToRules}
              onChange={(e) => setAgreedToRules(e.target.checked)}
              disabled={isStarting}
              className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span className="text-xs text-slate-300">
              I acknowledge the fullscreen and tab visibility rules, and consent to objective integrity telemetry logging.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={cameraConsent}
              onChange={(e) => setCameraConsent(e.target.checked)}
              disabled={isStarting}
              className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span className="text-xs text-slate-300">
              Enable on-device attention and presence monitoring for this assessment session.
            </span>
          </label>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={isStarting}
            onClick={onContinueStandard}
            className="w-full sm:w-auto px-4 py-2.5 text-xs font-semibold text-slate-400 hover:text-white disabled:opacity-40 transition-colors cursor-pointer text-center"
          >
            Continue in Standard Mode
          </button>

          <button
            type="button"
            disabled={!canEnterRoom}
            onClick={() => {
              if (canEnterRoom) {
                onEnterFullscreen({
                  identityCertified: agreedToIdentity,
                  rulesAcknowledged: agreedToRules,
                  cameraConsent,
                });
              }
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
          >
            {isStarting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Initializing Examination Room...</span>
              </>
            ) : (
              <>
                <span>Enter Examination Room</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
