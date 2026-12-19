"use client";

/**
 * Browser-Side Multi-Stage PDF & Image Extraction Engine
 *
 * Stage A: Native PDF.js (`pdfjs-dist`) Web Worker with static local CMaps, standard fonts,
 *          `isEvalSupported: false` script sandbox, and geometry-aware multi-column layout ordering.
 * Stage B: Intelligent text reconstruction (`reconstructExtractedText`).
 * Stage C: Graceful fallback signaling when server parser or OCR recovery is warranted.
 * Stage D: Lazy-loaded `tesseract.js` progressive client-side OCR (only fetched when Stage A+B
 *          detect scanned/image-only or genuinely corrupted glyph layers).
 */

import { reconstructExtractedText } from "../resume/textReconstructor.ts";

export type BrowserExtractionStage =
  | "READING_PDF"
  | "EXTRACTING_TEXT"
  | "RECONSTRUCTING_TEXT"
  | "ALTERNATIVE_EXTRACTION"
  | "OCR_FALLBACK"
  | "VALIDATING"
  | "COMPLETE"
  | "CANCELLED"
  | "FAILED";

export interface BrowserExtractionProgress {
  stage: BrowserExtractionStage;
  message: string;
  currentPage?: number;
  totalPages?: number;
  percent?: number;
}

export interface BrowserDocumentExtractionResult {
  success: boolean;
  cancelled?: boolean;
  text: string;
  pageTexts: string[];
  pageCount: number;
  method: "BROWSER_PDFJS" | "BROWSER_PDFJS_OCR" | "SERVER_FALLBACK";
  ocrUsed: boolean;
  isEncrypted: boolean;
  failureReason?: "PASSWORD_PROTECTED" | "CANCELLED" | "CORRUPT_BINARY" | "EMPTY_DOCUMENT";
  errorMessage?: string;
  recoveryApplied: string[];
  detectedLinks: string[];
  processingDurationMs: number;
}

interface PositionedTextRun {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL?: boolean;
}

const MAX_PDFJS_PAGES = 60;
const MAX_OCR_PAGES = 10;

export function reconstructLinesFromPositionedRuns(
  runs: PositionedTextRun[],
  pageWidth: number
): string {
  const cleanRuns = runs.filter((r) => r.str && r.str.trim().length > 0);
  if (cleanRuns.length === 0) return "";

  const orderColumnRuns = (colRuns: PositionedTextRun[]): string => {
    if (colRuns.length === 0) return "";
    // Sort top-to-bottom (PDF y decreases downward)
    const sorted = [...colRuns].sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: PositionedTextRun[][] = [];

    for (const item of sorted) {
      const yTol = Math.max(3.5, item.height * 0.48);
      const lastRow = rows[rows.length - 1];
      if (lastRow && Math.abs(lastRow[0].y - item.y) <= yTol) {
        lastRow.push(item);
      } else {
        rows.push([item]);
      }
    }

    const rowLines: string[] = [];
    for (const row of rows) {
      row.sort((a, b) => a.x - b.x);

      // Compute pairwise positive gaps so CSS letter-spaced glyph runs
      // don't merge words or split every glyph into separate words.
      const positiveGaps: number[] = [];
      let shortItemCount = 0;
      let prevEnd = -1;
      for (const cell of row) {
        if (cell.str.trim().length <= 2) shortItemCount++;
        const w =
          cell.width > 0
            ? cell.width
            : cell.str.length * Math.max(4, (cell.height || 10) * 0.52);
        if (prevEnd >= 0) {
          const g = cell.x - prevEnd;
          if (g > 0.2) positiveGaps.push(g);
        }
        prevEnd = cell.x + w;
      }

      const isCharSpacedRow =
        row.length >= 6 && shortItemCount / row.length >= 0.7 && positiveGaps.length >= 4;
      let spacedWordThreshold: number | null = null;
      if (isCharSpacedRow) {
        const sortedGaps = [...positiveGaps].sort((a, b) => a - b);
        const smallIntraGap = sortedGaps[Math.floor(sortedGaps.length * 0.35)];
        const rowRefH = Math.max(8, Math.min(28, row[0]?.height || 11));
        spacedWordThreshold = Math.max(smallIntraGap * 1.48, rowRefH * 0.28);
      }

      let line = "";
      let prevEndX: number | null = null;
      let prevHeight = 10;

      for (const cell of row) {
        const chunk = cell.str;
        const estWidth =
          cell.width > 0
            ? cell.width
            : chunk.length * Math.max(4, (cell.height || 10) * 0.52);

        if (prevEndX !== null) {
          const gap = cell.x - prevEndX;
          const refH = Math.max(8, Math.min(24, cell.height || prevHeight));
          if (spacedWordThreshold !== null) {
            if (gap >= spacedWordThreshold && !/\s$/.test(line) && !/^\s/.test(chunk)) {
              line += " ";
            }
          } else if (gap > refH * 1.1) {
            line += "  ";
          } else if (gap > refH * 0.16 && !/\s$/.test(line) && !/^\s/.test(chunk)) {
            line += " ";
          }
        }
        line += chunk;
        prevEndX = cell.x + estWidth;
        if (cell.height > 0) prevHeight = cell.height;
      }

      const trimmed = line.replace(/\s+$/g, "").trimStart();
      if (trimmed) rowLines.push(trimmed);
    }

    return rowLines.join("\n");
  };

  // Adaptive two-column gutter detector (supports 30/70, 35/65, 40/60, 50/50 layouts)
  if (pageWidth > 200 && cleanRuns.length >= 8) {
    const bandTol = 22;
    let bestGutterX: number | null = null;
    let bestScore = -1;

    for (let frac = 0.24; frac <= 0.72; frac += 0.02) {
      const gx = pageWidth * frac;
      const rowBuckets = new Map<number, { hasLeft: boolean; hasRight: boolean }>();
      let straddlers = 0;
      let leftCount = 0;
      let rightCount = 0;
      let leftMinY = Infinity;
      let leftMaxY = -Infinity;
      let rightMinY = Infinity;
      let rightMaxY = -Infinity;

      for (const r of cleanRuns) {
        const w =
          r.width > 0 ? r.width : r.str.length * Math.max(4, (r.height || 10) * 0.52);
        const rEnd = r.x + Math.max(0, w);
        const band = Math.round(r.y / bandTol);
        const entry = rowBuckets.get(band) || { hasLeft: false, hasRight: false };
        if (r.x < gx - 4 && rEnd > gx + 4) {
          straddlers++;
        } else if (rEnd <= gx + 4) {
          entry.hasLeft = true;
          leftCount++;
          if (r.y < leftMinY) leftMinY = r.y;
          if (r.y > leftMaxY) leftMaxY = r.y;
        } else {
          entry.hasRight = true;
          rightCount++;
          if (r.y < rightMinY) rightMinY = r.y;
          if (r.y > rightMaxY) rightMaxY = r.y;
        }
        rowBuckets.set(band, entry);
      }

      const overlapY = Math.max(0, Math.min(leftMaxY, rightMaxY) - Math.max(leftMinY, rightMinY));
      const unionY = Math.max(1, Math.max(leftMaxY, rightMaxY) - Math.min(leftMinY, rightMinY));
      const verticalOverlapRatio = overlapY / unionY;
      const twoColRows = Array.from(rowBuckets.values()).filter((b) => b.hasLeft && b.hasRight).length;

      if (
        straddlers === 0 &&
        leftCount >= 3 &&
        rightCount >= 3 &&
        (twoColRows >= 2 || verticalOverlapRatio >= 0.45)
      ) {
        const candidateScore = twoColRows * 10 + Math.round(verticalOverlapRatio * 20);
        if (candidateScore > bestScore) {
          bestScore = candidateScore;
          bestGutterX = gx;
        }
      }
    }

    if (bestGutterX !== null) {
      const gx = bestGutterX;
      const leftCol = cleanRuns.filter((r) => {
        const w =
          r.width > 0 ? r.width : r.str.length * Math.max(4, (r.height || 10) * 0.52);
        return r.x + w * 0.5 < gx;
      });
      const rightCol = cleanRuns.filter((r) => {
        const w =
          r.width > 0 ? r.width : r.str.length * Math.max(4, (r.height || 10) * 0.52);
        return r.x + w * 0.5 >= gx;
      });
      return [orderColumnRuns(leftCol), orderColumnRuns(rightCol)].filter(Boolean).join("\n\n");
    }
  }

  return orderColumnRuns(cleanRuns);
}

function quickReadabilitySufficient(text: string): boolean {
  const clean = (text || "").trim();
  if (clean.length < 35) return false;
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length < 8) return false;
  const nonWs = clean.replace(/\s+/g, "");
  const alphaCount = (nonWs.match(/\p{L}/gu) || []).length;
  const replacementOrWeird = (clean.match(/[\uFFFD$^~`|\\]/g) || []).length;
  if (replacementOrWeird / Math.max(1, clean.length) > 0.06) return false;
  return alphaCount / Math.max(1, nonWs.length) >= 0.42;
}

export async function extractDocumentInBrowser(
  file: File,
  options?: {
    onProgress?: (progress: BrowserExtractionProgress) => void;
    signal?: AbortSignal;
    ocrLanguage?: string;
    forceOcr?: boolean;
  }
): Promise<BrowserDocumentExtractionResult> {
  const startedAt = performance.now();
  const report = (p: BrowserExtractionProgress) => options?.onProgress?.(p);
  const recoveryApplied: string[] = [];
  const detectedLinks: string[] = [];

  if (options?.signal?.aborted) {
    return {
      success: false,
      cancelled: true,
      text: "",
      pageTexts: [],
      pageCount: 0,
      method: "BROWSER_PDFJS",
      ocrUsed: false,
      isEncrypted: false,
      failureReason: "CANCELLED",
      recoveryApplied,
      detectedLinks,
      processingDurationMs: 0,
    };
  }

  report({ stage: "READING_PDF", message: "Loading PDF structure cleanly in browser...", percent: 8 });

  let pdfjsLib: any;
  let loadingTask: any = null;
  let pdfDoc: any = null;

  try {
    pdfjsLib = await import("pdfjs-dist");
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = "/vendor/pdfjs/pdf.worker.min.mjs";
    }

    const buffer = await file.arrayBuffer();
    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buffer),
      cMapUrl: "/vendor/pdfjs/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: "/vendor/pdfjs/standard_fonts/",
      isEvalSupported: false,
      useSystemFonts: true,
      disableFontFace: false,
    });

    pdfDoc = await loadingTask.promise;
  } catch (err: any) {
    const errName = String(err?.name || "");
    const errMsg = String(err?.message || "");
    if (errName === "PasswordException" || /password/i.test(errMsg)) {
      return {
        success: false,
        text: "",
        pageTexts: [],
        pageCount: 0,
        method: "BROWSER_PDFJS",
        ocrUsed: false,
        isEncrypted: true,
        failureReason: "PASSWORD_PROTECTED",
        errorMessage: "This PDF is password-protected or encrypted. Export an unlocked PDF and re-upload.",
        recoveryApplied,
        detectedLinks,
        processingDurationMs: Math.round(performance.now() - startedAt),
      };
    }
    return {
      success: false,
      text: "",
      pageTexts: [],
      pageCount: 0,
      method: "SERVER_FALLBACK",
      ocrUsed: false,
      isEncrypted: false,
      failureReason: "CORRUPT_BINARY",
      errorMessage: errMsg || "Browser PDF parser handed off to server recovery.",
      recoveryApplied,
      detectedLinks,
      processingDurationMs: Math.round(performance.now() - startedAt),
    };
  }

  try {
    const totalPages = Number(pdfDoc.numPages || 0);
    const pagesToRead = Math.min(totalPages, MAX_PDFJS_PAGES);
    if (totalPages > MAX_PDFJS_PAGES) {
      recoveryApplied.push(`PAGE_CAP_${MAX_PDFJS_PAGES}_OF_${totalPages}`);
    }

    const rawPageTexts: string[] = [];

    if (!options?.forceOcr) {
      for (let pageNum = 1; pageNum <= pagesToRead; pageNum++) {
        if (options?.signal?.aborted) {
          return {
            success: false,
            cancelled: true,
            text: "",
            pageTexts: [],
            pageCount: totalPages,
            method: "BROWSER_PDFJS",
            ocrUsed: false,
            isEncrypted: false,
            failureReason: "CANCELLED",
            recoveryApplied,
            detectedLinks,
            processingDurationMs: Math.round(performance.now() - startedAt),
          };
        }

        report({
          stage: "EXTRACTING_TEXT",
          message: `Extracting page ${pageNum} of ${pagesToRead} with native PDF.js...`,
          currentPage: pageNum,
          totalPages: pagesToRead,
          percent: Math.round(15 + (pageNum / Math.max(1, pagesToRead)) * 35),
        });

        const page = await pdfDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();

        const runs: PositionedTextRun[] = [];
        for (const item of content.items || []) {
          if (item && typeof item.str === "string") {
            const tr = item.transform || [1, 0, 0, 12, 0, 0];
            runs.push({
              str: item.str,
              x: Number(tr[4] || 0),
              y: Number(tr[5] || 0),
              width: Number(item.width || 0),
              height: Math.abs(Number(tr[3] || item.height || 10)),
              hasEOL: Boolean(item.hasEOL),
            });
          }
        }

        // Harvest clickable hyperlink URLs embedded inside PDF Link annotations
        try {
          const annots = await page.getAnnotations();
          for (const a of annots || []) {
            if (a?.url && typeof a.url === "string" && !detectedLinks.includes(a.url)) {
              detectedLinks.push(a.url);
            }
          }
        } catch {}

        rawPageTexts.push(reconstructLinesFromPositionedRuns(runs, viewport.width));
        page.cleanup?.();
      }
    }

    report({
      stage: "RECONSTRUCTING_TEXT",
      message: "Reconstructing word boundaries, columns, and typography...",
      percent: 58,
    });

    const reconstructed = reconstructExtractedText({ pageTexts: rawPageTexts });
    recoveryApplied.push(...reconstructed.recoveryApplied);

    let finalText = reconstructed.text;
    if (detectedLinks.length > 0) {
      const missingLinks = detectedLinks.filter((u) => !finalText.includes(u)).slice(0, 8);
      if (missingLinks.length > 0) {
        finalText = `${finalText}\n\nEXTRACTED LINKS\n${missingLinks.join("\n")}`.trim();
        recoveryApplied.push("PDF_LINK_ANNOTATIONS");
      }
    }

    // Check if Stage A + Stage B succeeded cleanly (and did not collapse long single-spaced lowercase runs)
    const hasCollapsedWordArtifact = /\b[a-z]{24,}\b/.test(finalText);
    if (!options?.forceOcr && quickReadabilitySufficient(finalText) && !hasCollapsedWordArtifact) {
      report({ stage: "COMPLETE", message: "Native PDF extraction complete.", percent: 100 });
      return {
        success: true,
        text: finalText,
        pageTexts: reconstructed.pageTexts,
        pageCount: totalPages,
        method: "BROWSER_PDFJS",
        ocrUsed: false,
        isEncrypted: false,
        recoveryApplied: Array.from(new Set(recoveryApplied)),
        detectedLinks,
        processingDurationMs: Math.round(performance.now() - startedAt),
      };
    }

    if (hasCollapsedWordArtifact && !options?.forceOcr) {
      recoveryApplied.push("SERVER_PARSER_FOR_SPACED_GLYPHS");
      return {
        success: false,
        text: "",
        pageTexts: [],
        pageCount: totalPages,
        method: "SERVER_FALLBACK",
        ocrUsed: false,
        isEncrypted: false,
        recoveryApplied: Array.from(new Set(recoveryApplied)),
        detectedLinks,
        processingDurationMs: Math.round(performance.now() - startedAt),
      };
    }

    // Stage D: Progressive Lazy Client-Side Tesseract.js OCR Fallback
    const ocrPagesCap = Math.min(totalPages, MAX_OCR_PAGES);
    const ocrLang = options?.ocrLanguage?.trim() || "eng";
    report({
      stage: "OCR_FALLBACK",
      message: `No selectable text detected. Running local OCR (${ocrLang}) on ${ocrPagesCap} page(s)...`,
      currentPage: 1,
      totalPages: ocrPagesCap,
      percent: 62,
    });
    recoveryApplied.push("TESSERACT_OCR_FALLBACK");

    const TesseractModule: any = await import("tesseract.js");
    const createWorker =
      TesseractModule.createWorker || TesseractModule.default?.createWorker;
    if (!createWorker) {
      throw new Error("Tesseract OCR worker unavailable in this browser.");
    }

    const ocrWorker = await createWorker(ocrLang);
    const ocrPageTexts: string[] = [];

    try {
      for (let pageNum = 1; pageNum <= ocrPagesCap; pageNum++) {
        if (options?.signal?.aborted) {
          return {
            success: false,
            cancelled: true,
            text: "",
            pageTexts: [],
            pageCount: totalPages,
            method: "BROWSER_PDFJS_OCR",
            ocrUsed: true,
            isEncrypted: false,
            failureReason: "CANCELLED",
            recoveryApplied,
            detectedLinks,
            processingDurationMs: Math.round(performance.now() - startedAt),
          };
        }

        report({
          stage: "OCR_FALLBACK",
          message: `OCR scanning page ${pageNum} of ${ocrPagesCap} (${ocrLang})...`,
          currentPage: pageNum,
          totalPages: ocrPagesCap,
          percent: Math.round(64 + (pageNum / Math.max(1, ocrPagesCap)) * 32),
        });

        const page = await pdfDoc.getPage(pageNum);
        const rawViewport = page.getViewport({ scale: 1 });
        // Cap canvas dimensions cleanly to protect mobile RAM while maintaining crisp OCR DPI
        const scale = Math.min(2.0, Math.max(1.2, 1450 / Math.max(600, rawViewport.width)));
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const context = canvas.getContext("2d");
        if (context) {
          await page.render({ canvasContext: context, viewport }).promise;
          const ocrResult = await ocrWorker.recognize(canvas);
          if (ocrResult?.data?.text) {
            ocrPageTexts.push(ocrResult.data.text);
          }
        }
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup?.();
      }
    } finally {
      await ocrWorker.terminate?.().catch(() => {});
    }

    const ocrReconstructed = reconstructExtractedText({ pageTexts: ocrPageTexts });
    recoveryApplied.push(...ocrReconstructed.recoveryApplied);

    report({ stage: "COMPLETE", message: "Local OCR recovery completed.", percent: 100 });
    return {
      success: Boolean(ocrReconstructed.text.trim()),
      text: ocrReconstructed.text,
      pageTexts: ocrReconstructed.pageTexts,
      pageCount: totalPages,
      method: "BROWSER_PDFJS_OCR",
      ocrUsed: true,
      isEncrypted: false,
      recoveryApplied: Array.from(new Set(recoveryApplied)),
      detectedLinks,
      processingDurationMs: Math.round(performance.now() - startedAt),
      ...(ocrReconstructed.text.trim() ? {} : { failureReason: "EMPTY_DOCUMENT" as const }),
    };
  } finally {
    await pdfDoc?.cleanup?.().catch(() => {});
    await loadingTask?.destroy?.().catch(() => {});
  }
}
