/**
 * Browser Canvas Renderer for Downloadable Social Veyrai Skill Cards
 * - Portrait: 1080 x 1350 (LinkedIn Document/Mobile Post, Instagram/Portfolio)
 * - Landscape: 1200 x 627 (LinkedIn/X/WhatsApp Link Preview)
 *
 * Consumes AssessmentReportViewModel strictly; never reveals emails, internal IDs,
 * transcripts, or raw proctoring signals.
 */

import type { AssessmentReportViewModel } from "./assessmentReportViewModel.ts";
import { generateQrMatrix } from "./qrMatrix.ts";

export type SkillCardLayoutFormat = "PORTRAIT_1080x1350" | "LANDSCAPE_1200x627";

export interface SkillCardExportConfig {
  format: SkillCardLayoutFormat;
  showCandidateName: boolean;
  candidatePhotoDataUrl: string | null;
  showScore: boolean;
  showCompetencies: boolean;
  verificationUrl: string | null;
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  if (!src || typeof Image === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(cand).width <= maxW) {
      cur = cand;
    } else {
      if (cur) lines.push(cur);
      if (lines.length >= maxLines) {
        cur = "";
        break;
      }
      cur = w;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function drawQrOnCanvas(ctx: CanvasRenderingContext2D, url: string, x: number, y: number, size: number) {
  const matrix = generateQrMatrix(url);
  const n = matrix.length;
  const pad = 2;
  const cell = size / (n + pad * 2);

  drawRoundedRect(ctx, x - 6, y - 6, size + 12, size + 12, 12);
  ctx.fillStyle = "#FFFFFF";
  ctx.fill();

  ctx.fillStyle = "#080C18";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        ctx.fillRect(
          Math.floor(x + (c + pad) * cell),
          Math.floor(y + (r + pad) * cell),
          Math.ceil(cell),
          Math.ceil(cell)
        );
      }
    }
  }
}

export async function renderVeyraiSkillCardCanvas(
  viewModel: AssessmentReportViewModel,
  config: SkillCardExportConfig
): Promise<HTMLCanvasElement> {
  const isPortrait = config.format === "PORTRAIT_1080x1350";
  const W = isPortrait ? 1080 : 1200;
  const H = isPortrait ? 1350 : 627;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  const [veyraiLogo, candidatePhoto] = await Promise.all([
    loadImageSafe("/logo.png"),
    config.candidatePhotoDataUrl ? loadImageSafe(config.candidatePhotoDataUrl) : Promise.resolve(null),
  ]);

  // Obsidian canvas background (#080C18)
  ctx.fillStyle = "#080C18";
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural framing border
  const pad = isPortrait ? 52 : 36;
  drawRoundedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 28);
  ctx.fillStyle = "#0B1120";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.stroke();

  // Top Primary Violet Rule
  ctx.save();
  drawRoundedRect(ctx, pad, pad, W - pad * 2, H - pad * 2, 28);
  ctx.clip();
  ctx.fillStyle = "#635BEE";
  ctx.fillRect(pad, pad, W - pad * 2, 8);
  ctx.restore();

  const innerX = pad + (isPortrait ? 56 : 48);
  const innerRight = W - pad - (isPortrait ? 56 : 48);
  const innerW = innerRight - innerX;

  // Header Brand Bar
  const headerY = pad + (isPortrait ? 44 : 32);
  if (veyraiLogo) {
    ctx.drawImage(veyraiLogo, innerX, headerY, 44, 44);
  }
  ctx.font = '700 24px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = "#F8FAFC";
  ctx.textBaseline = "middle";
  ctx.fillText("VEYRAI", innerX + (veyraiLogo ? 58 : 0), headerY + 14);

  ctx.font = '500 15px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = "#94A3B8";
  const subBrand =
    viewModel.branding.mode !== "VEYRAI"
      ? `${viewModel.branding.issuerName} · Powered by Veyrai`
      : "Skill Verification Record";
  ctx.fillText(subBrand, innerX + (veyraiLogo ? 58 : 0), headerY + 38);

  // Right status pill
  const statusTxt = viewModel.hasVerifiedScore
    ? "Evidence Verified"
    : viewModel.qualityState === "EVALUATION_UNAVAILABLE"
    ? "Pending Review"
    : "Assessment Incomplete";
  ctx.font = '600 16px "Inter", "Segoe UI", system-ui, sans-serif';
  const pillW = ctx.measureText(statusTxt).width + 36;
  const pillX = innerRight - pillW;
  drawRoundedRect(ctx, pillX, headerY + 4, pillW, 36, 18);
  ctx.fillStyle = viewModel.hasVerifiedScore ? "rgba(72,214,168,0.14)" : "rgba(255,229,127,0.14)";
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = viewModel.hasVerifiedScore ? "rgba(72,214,168,0.45)" : "rgba(255,229,127,0.45)";
  ctx.stroke();
  ctx.fillStyle = viewModel.hasVerifiedScore ? "#48D6A8" : "#FFE57F";
  ctx.textAlign = "center";
  ctx.fillText(statusTxt, pillX + pillW / 2, headerY + 23);
  ctx.textAlign = "left";

  // Divider below header
  const div1Y = headerY + 72;
  ctx.fillStyle = "rgba(255,255,255,0.10)";
  ctx.fillRect(innerX, div1Y, innerW, 1);

  const candName = config.showCandidateName ? viewModel.candidateDisplayName : "Candidate";
  const hasScore = config.showScore && viewModel.hasVerifiedScore && viewModel.overallScore !== null;

  if (isPortrait) {
    // Portrait Layout (1080 x 1350)
    let curY = div1Y + 48;

    // Avatar / Initials
    const avR = 48;
    const avCx = innerX + avR;
    const avCy = curY + avR;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.clip();
    if (candidatePhoto) {
      ctx.drawImage(candidatePhoto, avCx - avR, avCy - avR, avR * 2, avR * 2);
    } else {
      ctx.fillStyle = "#111827";
      ctx.fillRect(avCx - avR, avCy - avR, avR * 2, avR * 2);
      const init =
        candName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || "")
          .join("") || "VC";
      ctx.font = '700 32px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#B4A8FF";
      ctx.textAlign = "center";
      ctx.fillText(init, avCx, avCy + 2);
      ctx.textAlign = "left";
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(180,168,255,0.45)";
    ctx.stroke();

    const textStartX = innerX + avR * 2 + 28;
    ctx.font = '600 16px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#B4A8FF";
    ctx.fillText(viewModel.assessmentTypeLabel.toUpperCase(), textStartX, curY + 14);

    ctx.font = '700 38px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#F8FAFC";
    const nameLines = wrapLines(ctx, candName, innerRight - textStartX, 2);
    nameLines.forEach((ln, idx) => ctx.fillText(ln, textStartX, curY + 50 + idx * 44));

    const roleY = curY + 54 + nameLines.length * 44;
    ctx.font = '600 26px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#FFE57F";
    const roleLines = wrapLines(ctx, viewModel.roleTitle, innerRight - textStartX, 2);
    roleLines.forEach((ln, idx) => ctx.fillText(ln, textStartX, roleY + idx * 32));

    curY = Math.max(avCy + avR + 36, roleY + roleLines.length * 32 + 24);

    // Score Showcase Card
    drawRoundedRect(ctx, innerX, curY, innerW, 210, 22);
    ctx.fillStyle = "#111827";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const ringCx = innerX + 108;
    const ringCy = curY + 105;
    const ringR = 66;
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth = 11;
    ctx.stroke();

    if (hasScore) {
      const pct = viewModel.overallScore! / 100;
      ctx.beginPath();
      ctx.arc(ringCx, ringCy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.strokeStyle = viewModel.overallScore! >= 85 ? "#48D6A8" : viewModel.overallScore! >= 70 ? "#635BEE" : "#FFE57F";
      ctx.lineWidth = 11;
      ctx.lineCap = "round";
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.font = '700 40px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#F8FAFC";
      ctx.fillText(String(viewModel.overallScore), ringCx, ringCy - 4);
      ctx.font = '500 16px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#94A3B8";
      ctx.fillText("/ 100", ringCx, ringCy + 24);
      ctx.textAlign = "left";
    } else {
      ctx.textAlign = "center";
      ctx.font = '700 18px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#FFE57F";
      ctx.fillText("N/A", ringCx, ringCy + 2);
      ctx.textAlign = "left";
    }

    const metaX = innerX + 215;
    ctx.font = '700 26px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#F8FAFC";
    ctx.fillText(
      hasScore ? viewModel.performanceBandLabel || "Calibrated Evaluation" : "Score Not Available",
      metaX,
      curY + 64
    );
    ctx.font = '500 18px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(viewModel.statusBadgeLabel, metaX, curY + 100);
    ctx.fillText(
      `Assessed ${viewModel.assessedAtFormatted}${
        viewModel.evidenceCoveragePct !== null ? `  ·  Coverage ${viewModel.evidenceCoveragePct}%` : ""
      }${viewModel.confidenceLabel ? `  ·  ${viewModel.confidenceLabel} Confidence` : ""}`,
      metaX,
      curY + 136
    );
    ctx.font = '500 16px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#B4A8FF";
    ctx.fillText(`Report Ref: ${viewModel.publicReportRef}`, metaX, curY + 168);

    curY += 248;

    // Competency Bars
    if (config.showCompetencies && viewModel.competencies.length > 0) {
      ctx.font = '600 16px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#94A3B8";
      ctx.fillText("KEY COMPETENCY HIGHLIGHTS", innerX, curY);
      curY += 32;

      const list = viewModel.competencies.slice(0, 6);
      for (const comp of list) {
        const assessed = comp.isAssessed && comp.score !== null;
        ctx.font = '600 20px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = "#F8FAFC";
        ctx.fillText(comp.name.slice(0, 44), innerX, curY + 12);

        ctx.textAlign = "right";
        ctx.font = '600 19px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = assessed ? "#F8FAFC" : "#94A3B8";
        ctx.fillText(assessed ? `${comp.score}/100` : "Not Assessed", innerRight, curY + 12);
        ctx.textAlign = "left";

        drawRoundedRect(ctx, innerX, curY + 28, innerW, 12, 6);
        ctx.fillStyle = "#111827";
        ctx.fill();
        if (assessed) {
          const fillW = Math.max(24, (innerW * comp.score!) / 100);
          drawRoundedRect(ctx, innerX, curY + 28, fillW, 12, 6);
          ctx.fillStyle = comp.score! >= 80 ? "#48D6A8" : comp.score! >= 65 ? "#635BEE" : "#FFE57F";
          ctx.fill();
        }
        curY += 62;
      }
    }

    // Bottom Footer Strip
    const footY = H - pad - 132;
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(innerX, footY, innerW, 1);

    ctx.font = '600 20px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#F8FAFC";
    ctx.fillText(viewModel.branding.website, innerX, footY + 46);
    ctx.font = '400 16px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(
      `DELTA Status: ${viewModel.deltaIntegration.relationLabel}`,
      innerX,
      footY + 78
    );

    if (config.verificationUrl) {
      drawQrOnCanvas(ctx, config.verificationUrl, innerRight - 92, footY + 20, 88);
    }
  } else {
    // Landscape Layout (1200 x 627)
    const contentTop = div1Y + 34;
    const leftW = 640;

    // Candidate photo / initials
    const avR = 38;
    const avCx = innerX + avR;
    const avCy = contentTop + avR;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.clip();
    if (candidatePhoto) {
      ctx.drawImage(candidatePhoto, avCx - avR, avCy - avR, avR * 2, avR * 2);
    } else {
      ctx.fillStyle = "#111827";
      ctx.fillRect(avCx - avR, avCy - avR, avR * 2, avR * 2);
      const init =
        candName
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0]?.toUpperCase() || "")
          .join("") || "VC";
      ctx.font = '700 26px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#B4A8FF";
      ctx.textAlign = "center";
      ctx.fillText(init, avCx, avCy + 2);
      ctx.textAlign = "left";
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(180,168,255,0.45)";
    ctx.stroke();

    const textStartX = innerX + avR * 2 + 22;
    const landscapeTextMaxW = leftW - avR * 2 - 26;
    ctx.font = '600 13px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#B4A8FF";
    ctx.fillText(viewModel.assessmentTypeLabel.toUpperCase(), textStartX, contentTop + 12);

    ctx.font = '700 25px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#F8FAFC";
    const nLines = wrapLines(ctx, candName, landscapeTextMaxW, 2);
    let hdrY = contentTop + 42;
    nLines.forEach((ln) => {
      ctx.fillText(ln, textStartX, hdrY);
      hdrY += 30;
    });

    ctx.font = '600 17px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#FFE57F";
    const rLines = wrapLines(ctx, viewModel.roleTitle, landscapeTextMaxW, 2);
    hdrY += 2;
    rLines.forEach((ln) => {
      ctx.fillText(ln, textStartX, hdrY);
      hdrY += 22;
    });

    // Compact up to 4 Competency Bars on Left
    if (config.showCompetencies && viewModel.competencies.length > 0) {
      let cY = Math.max(contentTop + 122, hdrY + 18);
      for (const comp of viewModel.competencies.slice(0, 4)) {
        if (cY + 34 > H - pad - 64) break;
        const assessed = comp.isAssessed && comp.score !== null;
        ctx.font = '500 15px "Inter", "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = "#F8FAFC";
        ctx.fillText(comp.name.slice(0, 38), innerX, cY + 8);
        ctx.textAlign = "right";
        ctx.fillStyle = assessed ? "#F8FAFC" : "#94A3B8";
        ctx.fillText(assessed ? `${comp.score}/100` : "Not Assessed", innerX + leftW - 20, cY + 8);
        ctx.textAlign = "left";

        drawRoundedRect(ctx, innerX, cY + 20, leftW - 20, 8, 4);
        ctx.fillStyle = "#111827";
        ctx.fill();
        if (assessed) {
          drawRoundedRect(ctx, innerX, cY + 20, Math.max(16, ((leftW - 20) * comp.score!) / 100), 8, 4);
          ctx.fillStyle = comp.score! >= 80 ? "#48D6A8" : comp.score! >= 65 ? "#635BEE" : "#FFE57F";
          ctx.fill();
        }
        cY += 44;
      }
    }

    // Right Column Score & QR Box
    const rightBoxX = innerX + leftW + 16;
    const rightBoxW = innerRight - rightBoxX;
    drawRoundedRect(ctx, rightBoxX, contentTop, rightBoxW, 290, 20);
    ctx.fillStyle = "#111827";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const ringCx = rightBoxX + 94;
    const ringCy = contentTop + 100;
    const ringR = 54;
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth = 9;
    ctx.stroke();

    if (hasScore) {
      ctx.beginPath();
      ctx.arc(ringCx, ringCy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (viewModel.overallScore! / 100));
      ctx.strokeStyle = viewModel.overallScore! >= 85 ? "#48D6A8" : "#635BEE";
      ctx.lineWidth = 9;
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.font = '700 32px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#F8FAFC";
      ctx.fillText(String(viewModel.overallScore), ringCx, ringCy - 2);
      ctx.font = '500 13px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#94A3B8";
      ctx.fillText("/ 100", ringCx, ringCy + 20);
      ctx.textAlign = "left";
    } else {
      ctx.textAlign = "center";
      ctx.font = '700 16px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#FFE57F";
      ctx.fillText("N/A", ringCx, ringCy + 2);
      ctx.textAlign = "left";
    }

    const rInfoX = rightBoxX + 170;
    ctx.font = '700 18px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#F8FAFC";
    const bandLines = wrapLines(
      ctx,
      hasScore ? viewModel.performanceBandLabel || "Calibrated" : "Score Not Available",
      rightBoxW - 186,
      2
    );
    bandLines.forEach((ln, idx) => ctx.fillText(ln, rInfoX, contentTop + 70 + idx * 24));

    ctx.font = '500 14px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(viewModel.assessedAtFormatted, rInfoX, contentTop + 128);
    ctx.fillStyle = "#B4A8FF";
    ctx.fillText(viewModel.publicReportRef, rInfoX, contentTop + 152);

    if (config.verificationUrl) {
      drawQrOnCanvas(ctx, config.verificationUrl, rightBoxX + rightBoxW - 102, contentTop + 186, 80);
      ctx.font = '500 13px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#94A3B8";
      ctx.fillText("Scan to verify authenticity", rightBoxX + 24, contentTop + 230);
    } else {
      ctx.font = '500 14px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = "#94A3B8";
      ctx.fillText(
        `DELTA: ${viewModel.deltaIntegration.relationLabel}`,
        rightBoxX + 24,
        contentTop + 228
      );
    }

    // Bottom Strip
    const footY = H - pad - 56;
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    ctx.fillRect(innerX, footY, innerW, 1);
    ctx.font = '600 16px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#F8FAFC";
    ctx.fillText(`${viewModel.branding.website} · Evidence-Grounded Assessment`, innerX, footY + 28);
  }

  return canvas;
}

export async function exportVeyraiSkillCardPng(
  viewModel: AssessmentReportViewModel,
  config: SkillCardExportConfig
): Promise<void> {
  const canvas = await renderVeyraiSkillCardCanvas(viewModel, config);
  const safeRole = viewModel.roleTitle
    .replace(/\s+/g, "_")
    .replace(/[^A-Za-z0-9_-]/g, "")
    .slice(0, 40) || "Assessment";
  const dims = config.format === "PORTRAIT_1080x1350" ? "1080x1350" : "1200x627";
  const dataUrl = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `Veyrai_Skill_Card_${safeRole}_${dims}.png`;
  a.click();
}
