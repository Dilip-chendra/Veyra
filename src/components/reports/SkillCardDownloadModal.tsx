"use client";

import React, { useEffect, useState } from "react";
import { Download, Image as ImageIcon, Loader2, Shield, Trash2, Upload, X } from "lucide-react";
import type { AssessmentReportViewModel } from "@/lib/reports/assessmentReportViewModel";
import {
  exportVeyraiSkillCardPng,
  renderVeyraiSkillCardCanvas,
  type SkillCardExportConfig,
  type SkillCardLayoutFormat,
} from "@/lib/reports/skillCardPngExporter";

interface Props {
  open: boolean;
  onClose: () => void;
  viewModel: AssessmentReportViewModel;
  activeVerificationUrl?: string | null;
}

export function SkillCardDownloadModal({ open, onClose, viewModel, activeVerificationUrl }: Props) {
  const [format, setFormat] = useState<SkillCardLayoutFormat>("PORTRAIT_1080x1350");
  const [showCandidateName, setShowCandidateName] = useState(true);
  const [showScore, setShowScore] = useState(true);
  const [showCompetencies, setShowCompetencies] = useState(true);
  const [includeQr, setIncludeQr] = useState(Boolean(activeVerificationUrl));
  const [candidatePhotoDataUrl, setCandidatePhotoDataUrl] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (activeVerificationUrl) setIncludeQr(true);
  }, [activeVerificationUrl]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRendering(true);

    const cfg: SkillCardExportConfig = {
      format,
      showCandidateName,
      candidatePhotoDataUrl,
      showScore,
      showCompetencies,
      verificationUrl: includeQr && activeVerificationUrl ? activeVerificationUrl : null,
    };

    renderVeyraiSkillCardCanvas(viewModel, cfg)
      .then((canvas) => {
        if (!cancelled) {
          setPreviewDataUrl(canvas.toDataURL("image/png"));
        }
      })
      .catch(() => {
        if (!cancelled) setPreviewDataUrl(null);
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, format, showCandidateName, candidatePhotoDataUrl, showScore, showCompetencies, includeQr, activeVerificationUrl, viewModel]);

  if (!open) return null;

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 4 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setCandidatePhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await exportVeyraiSkillCardPng(viewModel, {
        format,
        showCandidateName,
        candidatePhotoDataUrl,
        showScore,
        showCompetencies,
        verificationUrl: includeQr && activeVerificationUrl ? activeVerificationUrl : null,
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-card-download-title"
    >
      <div className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#0B1020] text-[#F8FAFC] shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-white/10 bg-[#080C18]">
          <div className="min-w-0">
            <h2 id="skill-card-download-title" className="text-base sm:text-lg font-bold tracking-tight">
              Download Social Veyrai Skill Card
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              Zero emails, transcripts, or internal IDs are included in exported PNG cards.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close skill card export modal"
            className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5">
          {/* Controls */}
          <div className="lg:col-span-5 space-y-5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mb-2">
                Layout Format
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat("PORTRAIT_1080x1350")}
                  className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                    format === "PORTRAIT_1080x1350"
                      ? "border-[#635BEE] bg-[#635BEE]/15 text-white"
                      : "border-white/10 bg-[#111827] text-[#94A3B8] hover:text-white"
                  }`}
                >
                  <div className="text-xs font-semibold">Portrait</div>
                  <div className="text-[11px] opacity-75">1080 × 1350 px</div>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat("LANDSCAPE_1200x627")}
                  className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                    format === "LANDSCAPE_1200x627"
                      ? "border-[#635BEE] bg-[#635BEE]/15 text-white"
                      : "border-white/10 bg-[#111827] text-[#94A3B8] hover:text-white"
                  }`}
                >
                  <div className="text-xs font-semibold">Landscape</div>
                  <div className="text-[11px] opacity-75">1200 × 627 px</div>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                Candidate Disclosure Controls
              </span>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111827] px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-[#F8FAFC]">Show Candidate Name</span>
                <input
                  type="checkbox"
                  checked={showCandidateName}
                  onChange={(e) => setShowCandidateName(e.target.checked)}
                  className="accent-[#635BEE] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111827] px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-[#F8FAFC]">Show Score & Coverage</span>
                <input
                  type="checkbox"
                  checked={showScore}
                  onChange={(e) => setShowScore(e.target.checked)}
                  className="accent-[#635BEE] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111827] px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-medium text-[#F8FAFC]">Show Key Competencies</span>
                <input
                  type="checkbox"
                  checked={showCompetencies}
                  onChange={(e) => setShowCompetencies(e.target.checked)}
                  className="accent-[#635BEE] w-4 h-4"
                />
              </label>

              {activeVerificationUrl ? (
                <label className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111827] px-3.5 py-2.5 cursor-pointer">
                  <span className="text-xs font-medium text-[#F8FAFC]">Include Verification QR</span>
                  <input
                    type="checkbox"
                    checked={includeQr}
                    onChange={(e) => setIncludeQr(e.target.checked)}
                    className="accent-[#635BEE] w-4 h-4"
                  />
                </label>
              ) : (
                <div className="rounded-xl border border-white/10 bg-[#111827]/60 px-3.5 py-2.5 text-[11px] text-[#94A3B8] flex items-start gap-2">
                  <Shield className="w-3.5 h-3.5 text-[#B4A8FF] shrink-0 mt-0.5" />
                  <span>Create a Share Assessment link first if you want a scannable verification QR embedded in your PNG card.</span>
                </div>
              )}
            </div>

            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] mb-2">
                Optional Local Profile Photo
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-white/15 bg-[#111827] hover:bg-white/10 text-xs font-semibold cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5 text-[#B4A8FF]" />
                  <span>{candidatePhotoDataUrl ? "Replace Photo" : "Add Photo"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
                {candidatePhotoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCandidatePhotoDataUrl(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-200 text-xs font-semibold hover:bg-rose-500/20 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1.5">
                Processed only inside your browser; never uploaded or stored automatically.
              </p>
            </div>

            <button
              type="button"
              disabled={downloading || rendering}
              onClick={handleDownload}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#635BEE] hover:bg-[#534BE0] text-white text-sm font-bold shadow-lg shadow-[#635BEE]/25 transition-colors disabled:opacity-60"
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{downloading ? "Rendering PNG..." : "Download PNG Skill Card"}</span>
            </button>
          </div>

          {/* Live Preview */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center rounded-xl border border-white/10 bg-[#080C18] p-4 min-h-[280px]">
            {rendering ? (
              <div className="flex flex-col items-center gap-2 text-xs text-[#94A3B8]">
                <Loader2 className="w-6 h-6 animate-spin text-[#B4A8FF]" />
                <span>Generating high-resolution Skill Card preview...</span>
              </div>
            ) : previewDataUrl ? (
              <img
                src={previewDataUrl}
                alt={`Preview of ${viewModel.roleTitle} Veyrai Skill Card`}
                className="max-h-[460px] w-auto rounded-xl border border-white/10 object-contain shadow-2xl"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-xs text-[#94A3B8]">
                <ImageIcon className="w-6 h-6" />
                <span>Preview unavailable</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
