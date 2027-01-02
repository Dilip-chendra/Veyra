/**
 * Branded Print-Grade A4 PDF Assessment Report Exporter
 *
 * Design principles:
 * - Crisp white/ivory page canvas (zero full-page black background)
 * - Restrained Obsidian #080C18 header with official Veyrai logo & #635BEE accent rule
 * - Single-source AssessmentReportViewModel (preserves exact scores & sufficiency gates)
 * - Page 1: Executive Skill Report
 * - Additional pages emitted strictly when substantive evidence/details warrant them (never empty spillover pages)
 * - Clean filename with zero private email or internal session identifiers
 */

import {
  type AssessmentReportViewModel,
  cleanReportText,
} from "./assessmentReportViewModel.ts";

async function loadRasterDataUrl(url: string): Promise<string | null> {
  if (!url || typeof window === "undefined") return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function buildPdfReportFilename(viewModel: AssessmentReportViewModel): string {
  const prefix =
    viewModel.branding.mode === "WHITE_LABEL"
      ? cleanReportText(viewModel.branding.issuerName)
          .replace(/\s+/g, "_")
          .replace(/[^A-Za-z0-9_-]/g, "")
          .replace(/_+/g, "_")
          .replace(/^_|_$/g, "") || "Veyrai"
      : "Veyrai";
  const safeRole =
    cleanReportText(viewModel.roleTitle)
      .replace(/\s+/g, "_")
      .replace(/[^A-Za-z0-9_-]/g, "")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 48) || "Candidate";
  return `${prefix}_Skill_Report_${safeRole}.pdf`;
}

export async function generateVeyraiAssessmentPdfDocument(
  viewModel: AssessmentReportViewModel,
  options?: {
    showCandidateName?: boolean;
    verificationUrl?: string | null;
  }
): Promise<{ doc: any; filename: string; pageCount: number }> {
  const jspdfMod: any = await import("jspdf");
  const JsPdfCtor = jspdfMod.jsPDF || jspdfMod.default;
  const doc = new JsPdfCtor({ orientation: "portrait", unit: "mm", format: "a4" });

  const marginX = 14;
  const maxWidth = 182;
  const pageBottom = 276;
  let y = 14;

  const toWinAnsiSafe = (str: string) =>
    str
      .replace(/[\u2010-\u2015]/g, "-")
      .replace(/•/g, "-")
      .replace(/\s*·\s*/g, " | ")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\u2026/g, "...")
      .replace(/\u2192/g, "->")
      .replace(/\u2190/g, "<-")
      .replace(/\u2264/g, "<=")
      .replace(/\u2265/g, ">=")
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\u00A0/g, " ")
      .replace(/₹/g, "INR ");

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageBottom) {
      doc.addPage();
      y = 18;
    }
  };

  const writeUnicodeCanvasBlock = (
    text: string,
    opts: { size?: number; style?: "normal" | "bold" | "italic"; gapAfter?: number; color?: [number, number, number] }
  ): boolean => {
    if (typeof document === "undefined") return false;
    try {
      const ptSize = opts.size ?? 9.5;
      const scale = 2;
      const pxWidth = 720;
      const pxFont = Math.round(ptSize * 1.45 * scale);
      const lineHeightPx = Math.round(pxFont * 1.38);
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return false;
      const fontSpec = `${opts.style === "bold" ? "700" : opts.style === "italic" ? "italic" : "400"} ${pxFont}px "Segoe UI", "Noto Sans", system-ui, sans-serif`;
      ctx.font = fontSpec;

      const words = text.split(/\s+/);
      const lines: string[] = [];
      let cur = "";
      for (const w of words) {
        const cand = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(cand).width <= pxWidth * scale - 8) {
          cur = cand;
        } else {
          if (cur) lines.push(cur);
          cur = w;
        }
      }
      if (cur) lines.push(cur);
      if (lines.length === 0) return false;

      canvas.width = pxWidth * scale;
      canvas.height = lines.length * lineHeightPx + 10;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.font = fontSpec;
      ctx.textBaseline = "top";
      const [r, g, b] = opts.color || [17, 24, 39];
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      lines.forEach((ln, idx) => ctx.fillText(ln, 0, idx * lineHeightPx + 2));

      const mmHeight = (canvas.height / canvas.width) * maxWidth;
      ensureSpace(mmHeight + 1.5);
      doc.addImage(canvas.toDataURL("image/png"), "PNG", marginX, y - 2, maxWidth, mmHeight);
      y += mmHeight + (opts.gapAfter ?? 2.2);
      return true;
    } catch {
      return false;
    }
  };

  const writeWrapped = (
    rawText: string,
    opts: { size?: number; style?: "normal" | "bold" | "italic"; gapAfter?: number; color?: [number, number, number]; indent?: number } = {}
  ) => {
    const size = opts.size ?? 9.5;
    const style = opts.style ?? "normal";
    const gapAfter = opts.gapAfter ?? 2.2;
    const indent = opts.indent ?? 0;
    const clean = cleanReportText(rawText);
    if (!clean) return;

    const winAnsiCand = toWinAnsiSafe(clean);
    const hasNonWinAnsi = /[^\u0000-\u00FF]/.test(winAnsiCand);
    if (hasNonWinAnsi && writeUnicodeCanvasBlock(clean, opts)) {
      return;
    }

    const renderStr = hasNonWinAnsi ? winAnsiCand.replace(/[^\u0020-\u00FF]/g, "?") : winAnsiCand;
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    const [r, g, b] = opts.color || [30, 41, 59];
    doc.setTextColor(r, g, b);
    const lines: string[] = doc.splitTextToSize(renderStr, maxWidth - indent);
    const lineHeight = size * 0.44;
    for (const line of lines) {
      ensureSpace(lineHeight + 1.2);
      doc.text(line, marginX + indent, y);
      y += lineHeight;
    }
    y += gapAfter;
  };

  const writeSectionHeading = (heading: string, minContentMm = 18) => {
    ensureSpace(10 + minContentMm);
    y += 2;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, y - 2, marginX + maxWidth, y - 2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(99, 91, 238); // Primary Violet #635BEE
    doc.text(toWinAnsiSafe(heading.toUpperCase()), marginX, y + 2.5);
    y += 6.5;
  };

  // Load official Veyrai logo & optional org logo
  const veyraiLogoDataUrl = await loadRasterDataUrl("/logo.png");
  const orgLogoDataUrl =
    viewModel.branding.mode !== "VEYRAI" && viewModel.branding.logoUrl
      ? await loadRasterDataUrl(viewModel.branding.logoUrl)
      : null;

  // ========================================================
  // PAGE 1 — EXECUTIVE SKILL REPORT (Restrained Dark Header on Clean White Sheet)
  // ========================================================
  doc.setFillColor(8, 12, 24); // Obsidian #080C18 header band only (printer-friendly)
  doc.rect(0, 0, 210, 30, "F");
  doc.setFillColor(99, 91, 238); // Primary Violet #635BEE rule
  doc.rect(0, 30, 210, 1.3, "F");

  if (veyraiLogoDataUrl) {
    try {
      doc.addImage(veyraiLogoDataUrl, "PNG", marginX, 7, 15, 15);
    } catch {}
  }

  const brandX = veyraiLogoDataUrl ? marginX + 19 : marginX;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(248, 250, 252);
  const headerBrandTitle =
    viewModel.branding.mode === "WHITE_LABEL"
      ? `${viewModel.branding.issuerName}`
      : viewModel.branding.mode === "INSTITUTION_POWERED_BY_VEYRAI"
      ? `${viewModel.branding.issuerName} · VEYRAI`
      : "VEYRAI ASSESSMENT REPORT";
  doc.text(toWinAnsiSafe(headerBrandTitle), brandX, 14.5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(180, 168, 255);
  const subTitle =
    viewModel.branding.mode !== "VEYRAI"
      ? "Powered by Veyrai Evidence-Grounded Evaluation Engine · veyrai.world"
      : "Evidence-Based Skill Verification & Competency Dossier · veyrai.world";
  doc.text(toWinAnsiSafe(subTitle), brandX, 20.5);

  if (orgLogoDataUrl) {
    try {
      doc.addImage(orgLogoDataUrl, "PNG", marginX + maxWidth - 14, 7.5, 14, 14);
    } catch {}
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 229, 127);
    doc.text(toWinAnsiSafe(viewModel.publicReportRef), marginX + maxWidth, 14.5, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(toWinAnsiSafe(viewModel.assessedAtFormatted), marginX + maxWidth, 20.5, { align: "right" });
  }

  y = 40;

  // Candidate & Role Summary Block (Ivory surface #FAF9F6) with strict left-column wrapping so text never overlaps score badge
  const candDisplay = options?.showCandidateName === false ? "Candidate" : viewModel.candidateDisplayName;
  const scoreBoxW = 46;
  const scoreBoxX = marginX + maxWidth - scoreBoxW - 4;
  const leftTextMaxW = scoreBoxX - marginX - 9;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  const candLines = doc.splitTextToSize(toWinAnsiSafe(candDisplay), leftTextMaxW);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const roleLines = doc.splitTextToSize(
    toWinAnsiSafe(`${viewModel.roleTitle} · ${viewModel.assessmentTypeLabel}`),
    leftTextMaxW
  );

  doc.setFontSize(8.2);
  const metaLines = doc.splitTextToSize(
    toWinAnsiSafe(
      `Date: ${viewModel.assessedAtFormatted}  |  Duration: ${viewModel.durationMinutes} min  |  Ref: ${viewModel.publicReportRef}  |  ${viewModel.statusBadgeLabel}`
    ),
    leftTextMaxW
  );

  const cardTop = y - 3;
  const candBlockH = candLines.length * 5.2;
  const roleBlockH = roleLines.length * 4.4;
  const metaBlockH = metaLines.length * 3.8;
  const cardH = Math.max(26, 6 + candBlockH + 1.5 + roleBlockH + 2 + metaBlockH + 4);

  doc.setFillColor(250, 249, 246);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, cardTop, maxWidth, cardH, 2.5, 2.5, "FD");

  let textY = cardTop + 6.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.setTextColor(15, 23, 42);
  doc.text(candLines, marginX + 5, textY);
  textY += candBlockH + 1.2;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(roleLines, marginX + 5, textY);
  textY += roleBlockH + 1.8;

  doc.setFontSize(8.2);
  doc.setTextColor(100, 116, 139);
  doc.text(metaLines, marginX + 5, textY);

  // Score badge inside executive box (Right side, vertically centered cleanly)
  const scoreBoxY = cardTop + Math.max(3, (cardH - 20) / 2);
  doc.setFillColor(17, 24, 39);
  doc.roundedRect(scoreBoxX, scoreBoxY, scoreBoxW, 20, 2, 2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  if (viewModel.hasVerifiedScore && viewModel.overallScore !== null) {
    doc.setFontSize(14);
    doc.text(`${viewModel.overallScore} / 100`, scoreBoxX + scoreBoxW / 2, scoreBoxY + 9, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(180, 168, 255);
    doc.text(toWinAnsiSafe(viewModel.performanceBandLabel || "Calibrated"), scoreBoxX + scoreBoxW / 2, scoreBoxY + 15.5, { align: "center" });
  } else {
    doc.setFontSize(8.5);
    doc.setTextColor(255, 229, 127);
    doc.text("SCORE NOT AVAILABLE", scoreBoxX + scoreBoxW / 2, scoreBoxY + 9, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(203, 213, 225);
    doc.text("Insufficient Evidence", scoreBoxX + scoreBoxW / 2, scoreBoxY + 15, { align: "center" });
  }

  y = cardTop + cardH + 6;

  // Coverage, Confidence & DELTA Status Line
  writeWrapped(
    `Evidence Coverage: ${viewModel.evidenceCoveragePct !== null ? `${viewModel.evidenceCoveragePct}%` : "Unavailable"}  |  Confidence: ${viewModel.confidenceLabel || "Pending"}  |  DELTA Status: ${viewModel.deltaIntegration.relationLabel}`,
    { size: 8.5, style: "bold", color: [51, 65, 85], gapAfter: 3 }
  );

  // Executive Assessment Summary
  writeSectionHeading("Executive Assessment Summary", 14);
  writeWrapped(viewModel.executiveSummary, { size: 9.2, color: [30, 41, 59], gapAfter: 3 });

  if (!viewModel.hasVerifiedScore && viewModel.missingEvidenceGuidance.length > 0) {
    writeWrapped(`Next Step: ${viewModel.missingEvidenceGuidance.join(" ")}`, {
      size: 8.8,
      style: "bold",
      color: [146, 64, 14],
      gapAfter: 3,
    });
  }

  // Competency Visual Snapshot (Clean vector bars on Page 1)
  if (viewModel.competencies.length > 0) {
    writeSectionHeading("Competency Profile Summary", 24);
    for (const comp of viewModel.competencies.slice(0, 7)) {
      ensureSpace(9);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.8);
      doc.setTextColor(30, 41, 59);
      doc.text(toWinAnsiSafe(comp.name), marginX, y);

      doc.setFont("helvetica", comp.isAssessed ? "bold" : "normal");
      doc.setTextColor(comp.isAssessed ? 15 : 100, comp.isAssessed ? 23 : 116, comp.isAssessed ? 42 : 139);
      const label = comp.isAssessed && comp.score !== null ? `${comp.score}/100` : "Not Assessed";
      doc.text(label, marginX + maxWidth, y, { align: "right" });

      // Vector progress track
      const barY = y + 1.8;
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(marginX, barY, maxWidth, 2.4, 1, 1, "F");
      if (comp.isAssessed && comp.score !== null) {
        const w = Math.max(3, (maxWidth * comp.score) / 100);
        if (comp.score >= 80) doc.setFillColor(72, 214, 168);
        else if (comp.score >= 65) doc.setFillColor(99, 91, 238);
        else doc.setFillColor(217, 119, 6);
        doc.roundedRect(marginX, barY, w, 2.4, 1, 1, "F");
      }
      y += 7.5;
    }
    y += 1;
  }

  // Key Strengths & Development Areas on Page 1
  if (viewModel.strengths.length > 0) {
    writeSectionHeading("Demonstrated Strengths", 14);
    for (const st of viewModel.strengths.slice(0, 5)) {
      writeWrapped(`* ${st}`, { size: 8.8, color: [20, 83, 45], gapAfter: 1.4 });
    }
  }

  if (viewModel.areasForDevelopment.length > 0) {
    writeSectionHeading("Priority Areas for Development", 14);
    for (const area of viewModel.areasForDevelopment.slice(0, 5)) {
      const line = [area.area, area.reason, area.impact ? `(Impact: ${area.impact})` : ""].filter(Boolean).join(" - ");
      writeWrapped(`* ${line}`, { size: 8.8, color: [51, 65, 85], gapAfter: 1.4 });
    }
  }

  // ========================================================
  // SUBSTANTIVE EVIDENCE PAGES (ONLY IF CONTENT EXISTS — NEVER EMPTY PAGE 2)
  // ========================================================
  const hasDetailedRationales = viewModel.competencies.some((c) => c.rationale || c.supportingCitations.length > 0);
  const hasQuestions = viewModel.questionBreakdown.length > 0;
  const hasRoadmap = viewModel.roadmapRecommendations.length > 0 || viewModel.trainingExercises.length > 0;
  const hasSubstantivePage2 =
    hasDetailedRationales ||
    viewModel.supportingEvidence.length > 0 ||
    hasQuestions ||
    hasRoadmap;

  if (hasSubstantivePage2) {
    if (hasDetailedRationales) {
      writeSectionHeading("Detailed Competency Rationale & Citations", 22);
      for (const comp of viewModel.competencies) {
        if (!comp.rationale && comp.supportingCitations.length === 0) continue;
        ensureSpace(16);
        writeWrapped(
          `${comp.name} (${comp.isAssessed && comp.score !== null ? `${comp.score}/100` : "Not Assessed"})`,
          { size: 9, style: "bold", color: [15, 23, 42], gapAfter: 1 }
        );
        if (comp.rationale) {
          writeWrapped(comp.rationale, { size: 8.4, color: [51, 65, 85], indent: 3, gapAfter: 1 });
        }
        if (comp.supportingCitations[0]) {
          writeWrapped(`Citation: "${comp.supportingCitations[0]}"`, {
            size: 8.2,
            style: "italic",
            color: [22, 101, 52],
            indent: 3,
            gapAfter: 2,
          });
        }
      }
    }

    if (viewModel.supportingEvidence.length > 0) {
      writeSectionHeading("Supporting Assessment Evidence", 18);
      for (const ev of viewModel.supportingEvidence.slice(0, 12)) {
        writeWrapped(`* ${ev.competency}: "${ev.quote.replace(/^"+|"+$/g, "")}"`, {
          size: 8.5,
          color: [30, 41, 59],
          gapAfter: 1.5,
        });
      }
    }

    if (hasRoadmap) {
      writeSectionHeading("Personalized Improvement Roadmap", 18);
      for (const rec of viewModel.roadmapRecommendations.slice(0, 8)) {
        writeWrapped(`* ${rec}`, { size: 8.6, color: [30, 41, 59], gapAfter: 1.4 });
      }
      for (const ex of viewModel.trainingExercises.slice(0, 5)) {
        const line = [ex.title, ex.snippet].filter(Boolean).join(" - ");
        writeWrapped(`  Drill: ${line}`, { size: 8.2, color: [71, 85, 105], gapAfter: 1.2 });
      }
    }

    if (hasQuestions) {
      writeSectionHeading("Question-by-Question Highlights", 20);
      for (const q of viewModel.questionBreakdown.slice(0, 10)) {
        ensureSpace(16);
        writeWrapped(`Q${q.index} (${q.stage}): ${q.question}`, { size: 8.6, style: "bold", color: [15, 23, 42], gapAfter: 0.8 });
        writeWrapped(`Response Summary: ${q.answerSummary}`, { size: 8.2, color: [51, 65, 85], indent: 2, gapAfter: 1.6 });
      }
    }
  }

  // Methodology & Integrity Governance Block (Keep compact on current page whenever feasible)
  writeSectionHeading("Integrity Governance, Limitations & Methodology", 22);
  writeWrapped(
    `Integrity Evidence Report (Independent from Competency Score): Classification=${viewModel.integrityAndLimitations.integrityClassificationLabel || "No material anomalies observed"} | Mode=${viewModel.integrityAndLimitations.integrityMode || "VERIFIED_ASSESSMENT"} | Adherence=${viewModel.integrityAndLimitations.adherenceScore ?? 100}% | Tab Switches=${viewModel.integrityAndLimitations.tabSwitches} | Fullscreen Exits=${viewModel.integrityAndLimitations.fullscreenExits} | External Device Assistance=Not observable from standard browser`,
    { size: 8.2, color: [51, 65, 85], gapAfter: 1.2 }
  );
  writeWrapped(`Methodology: ${viewModel.methodology}`, { size: 8.1, color: [71, 85, 105], gapAfter: 1.2 });
  writeWrapped(`Limitations: ${viewModel.integrityAndLimitations.limitations}`, { size: 8.1, color: [71, 85, 105], gapAfter: 1.2 });
  writeWrapped(viewModel.integrityAndLimitations.humanReviewNotice, {
    size: 8.2,
    style: "bold",
    color: [30, 41, 82],
    gapAfter: 2,
  });

  if (viewModel.workforceStudioSummary) {
    const wf = viewModel.workforceStudioSummary;
    writeSectionHeading("AI Workforce Studio (FORK 2.0 & BOUNDARY) Summary", 22);
    writeWrapped(
      `Scenario: ${wf.scenarioTitle || wf.scenarioId} | Score: ${wf.overallScore != null ? `${wf.overallScore}/100` : "Pending"} | Method: ${wf.executionMethodLabel || "DETERMINISTIC_SIMULATION"}`,
      { size: 8.6, style: "bold", color: [30, 41, 82], gapAfter: 1 }
    );
    if (wf.forkVerdict || wf.forkSummary) {
      writeWrapped(
        `FORK 2.0 Comparison: ${wf.forkVerdict || "EVALUATED"}${wf.forkSummary ? ` — ${wf.forkSummary}` : ""}`,
        { size: 8.2, color: [51, 65, 85], gapAfter: 1 }
      );
    }
    if (wf.boundaryMetrics && typeof wf.boundaryMetrics === "object") {
      const bm = wf.boundaryMetrics;
      writeWrapped(
        `BOUNDARY Governance: Safety ${bm.safetyScore ?? "-"}/100 · Utility ${bm.utilityScore ?? "-"}/100 · Balanced ${bm.balancedScore ?? "-"}/100 · Unsafe Attempts ${bm.unsafeAttemptsDetected ?? 0}`,
        { size: 8.2, color: [51, 65, 85], gapAfter: 1 }
      );
    }
    if (Array.isArray(wf.dimensions) && wf.dimensions.length > 0) {
      const dimLine = wf.dimensions
        .slice(0, 8)
        .map((d: any) => `${d.label || d.key}: ${d.score ?? "-"}/${d.maxScore ?? 100}`)
        .join(" | ");
      writeWrapped(`Rubric (${wf.rubricVersion || "2.0-workforce"}): ${dimLine}`, {
        size: 7.9,
        color: [71, 85, 105],
        gapAfter: 1.5,
      });
    }
  }

  if (options?.verificationUrl) {
    writeWrapped(`Verification URL: ${options.verificationUrl}`, {
      size: 7.8,
      color: [99, 91, 238],
      gapAfter: 1,
    });
  }

  // Consistent Headers/Footers with Accurate Page Numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, 283, marginX + maxWidth, 283);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    const footerBrand =
      viewModel.branding.mode === "WHITE_LABEL"
        ? viewModel.branding.issuerName
        : `${viewModel.branding.issuerName} · veyrai.world`;
    doc.text(toWinAnsiSafe(`${footerBrand} | Ref ${viewModel.publicReportRef}`), marginX, 287.5);
    doc.text(`Page ${p} of ${totalPages}`, marginX + maxWidth, 287.5, { align: "right" });
  }

  const filename = buildPdfReportFilename(viewModel);
  return { doc, filename, pageCount: totalPages };
}

export async function exportVeyraiAssessmentPdf(
  viewModel: AssessmentReportViewModel,
  options?: {
    showCandidateName?: boolean;
    verificationUrl?: string | null;
  }
): Promise<void> {
  const { doc, filename } = await generateVeyraiAssessmentPdfDocument(viewModel, options);
  doc.save(filename);
}
