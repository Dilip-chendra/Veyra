import type { ParsedResume, ExtractedProject } from "../../types/index.ts";
import {
  RESUME_PROJECT_EXTRACTION_PIPELINE,
  RESUME_PROJECT_EXTRACTION_VERSION,
} from "./resumeProjectCleanupService.ts";
import zlib from "node:zlib";
import {
  reconstructExtractedText,
  repairSplitSubwordTokens,
} from "../resume/textReconstructor.ts";
import { executeMultiModelIntelligence } from "../ai/multiModelOrchestrator.ts";

export class ResumeService {
  /**
   * Sanitizes candidate resume text for PostgreSQL UTF-8 persistence and downstream AI models.
   * - Eliminates all null bytes (\u0000 / 0x00) which trigger Postgres Error 22021.
   * - Strips lone / dangling UTF-16 surrogate pairs.
   * - Removes non-printable C0 control characters while preserving \t (0x09) and \n (0x0A).
   * - Strips zero-width and bidirectional override characters that disrupt rendering or cause spoofing.
   * - Preserves all valid multilingual characters (Devanagari/Hindi, CJK, Cyrillic, Arabic, Greek, accented Latin).
   * - Preserves code syntax, currency ($ € ₹ £ ¥), math symbols, punctuation, and markdown formatting.
   * - Normalizes CRLF and excessive newlines.
   */
  public static sanitizeResumeText(value: string): string {
    if (!value || typeof value !== "string") {
      return "";
    }

    let text = value;

    // 1. Strip all null characters (0x00 / \u0000)
    text = text.replace(/\0/g, "");

    // 2. Normalize line endings (\r\n -> \n, lone \r -> \n)
    text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");

    // 3. Remove lone/dangling surrogate code points that violate UTF-8
    text = text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");

    // 4. Remove unprintable C0 control characters (except \t (0x09) and \n (0x0A))
    // 0x00-0x08, 0x0B (VT), 0x0C (FF), 0x0E-0x1F, 0x7F (DEL)
    text = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ");

    // 5. Remove zero-width & bidirectional override characters
    text = text.replace(/[\u200B-\u200D\uFEFF\u202A-\u202E\u2066-\u2069]/g, "");

    // 6. Replace multiple horizontal whitespace with a single space
    text = text.replace(/[^\S\n]+/g, " ");

    // 7. Collapse more than two consecutive newlines into double newline
    text = text.replace(/\n{3,}/g, "\n\n");

    return text.trim();
  }

  /**
   * Deterministic, safe PDF text stream extractor using Node.js built-in zlib.
   * Handles FlateDecode compressed streams, BT...ET text blocks, Tj / TJ / ' / " operators,
   * unescapes PDF character sequences, decodes hex strings and UTF-16BE streams,
   * and guarantees output is sanitized of all 0x00 null bytes.
   */
  private static readonly WIN1252_MAP: Record<number, string> = {
    0x80: "\u20ac",
    0x82: "\u201a",
    0x83: "\u0192",
    0x84: "\u201e",
    0x85: "\u2026",
    0x86: "\u2020",
    0x87: "\u2021",
    0x88: "\u02c6",
    0x89: "\u2030",
    0x8a: "\u0160",
    0x8b: "\u2039",
    0x8c: "\u0152",
    0x8e: "\u017d",
    0x91: "\u2018",
    0x92: "\u2019",
    0x93: "\u201c",
    0x94: "\u201d",
    0x95: "\u2022",
    0x96: "\u2013",
    0x97: "\u2014",
    0x98: "\u02dc",
    0x99: "\u2122",
    0x9a: "\u0161",
    0x9b: "\u203a",
    0x9c: "\u0153",
    0x9e: "\u017e",
    0x9f: "\u0178",
  };

  /**
   * Decodes a PDF ToUnicode CMap UTF-16BE hex string (e.g. "004C", "00660069") into Unicode text.
   */
  private static decodeCMapHexToUnicode(hexRaw: string): string {
    const clean = hexRaw.replace(/\s+/g, "");
    if (!clean) return "";
    const evenHex = clean.length % 2 !== 0 ? clean + "0" : clean;
    const buf = Buffer.from(evenHex, "hex");
    if (buf.length === 1) {
      return buf[0] === 0 ? "" : String.fromCharCode(buf[0]);
    }
    let out = "";
    for (let i = 0; i + 1 < buf.length; i += 2) {
      const code = (buf[i] << 8) | buf[i + 1];
      if (code !== 0) {
        out += String.fromCharCode(code);
      }
    }
    return out;
  }

  /**
   * Parses PDF /ToUnicode CMap stream (codespacerange, beginbfchar, beginbfrange) into a glyph lookup table.
   */
  private static parseToUnicodeCMap(cmapText: string): {
    byteLength: 1 | 2;
    map: Map<number, string>;
  } {
    const map = new Map<number, string>();
    let byteLength: 1 | 2 = 1;

    const csMatch = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(cmapText);
    if (csMatch) {
      const firstHex = /<([0-9a-fA-F]+)>/.exec(csMatch[1]);
      if (firstHex && firstHex[1].length >= 4) {
        byteLength = 2;
      }
    }

    // Parse beginbfchar ... endbfchar pairs: <src> <dst>
    const bfCharRegex = /beginbfchar([\s\S]*?)endbfchar/g;
    let charBlock: RegExpExecArray | null;
    while ((charBlock = bfCharRegex.exec(cmapText)) !== null) {
      const pairRegex = /<([0-9a-fA-F\s]+)>\s*<([0-9a-fA-F\s]+)>/g;
      let pair: RegExpExecArray | null;
      while ((pair = pairRegex.exec(charBlock[1])) !== null) {
        const srcHex = pair[1].replace(/\s+/g, "");
        const dstHex = pair[2].replace(/\s+/g, "");
        if (srcHex.length >= 4) byteLength = 2;
        const srcCode = parseInt(srcHex, 16);
        const decoded = ResumeService.decodeCMapHexToUnicode(dstHex);
        if (!Number.isNaN(srcCode) && decoded) {
          map.set(srcCode, decoded);
        }
      }
    }

    // Parse beginbfrange ... endbfrange:
    //   Form A: <start> <end> <dstStart>
    //   Form B: <start> <end> [<dst0> <dst1> ...]
    const bfRangeRegex = /beginbfrange([\s\S]*?)endbfrange/g;
    let rangeBlock: RegExpExecArray | null;
    while ((rangeBlock = bfRangeRegex.exec(cmapText)) !== null) {
      const body = rangeBlock[1];
      let cursor = 0;
      while (cursor < body.length) {
        const firstLt = body.indexOf("<", cursor);
        if (firstLt === -1) break;
        const firstGt = body.indexOf(">", firstLt + 1);
        if (firstGt === -1) break;
        const secondLt = body.indexOf("<", firstGt + 1);
        if (secondLt === -1) break;
        const secondGt = body.indexOf(">", secondLt + 1);
        if (secondGt === -1) break;

        const startHex = body.slice(firstLt + 1, firstGt).replace(/\s+/g, "");
        const endHex = body.slice(secondLt + 1, secondGt).replace(/\s+/g, "");
        if (startHex.length >= 4 || endHex.length >= 4) byteLength = 2;

        const startCode = parseInt(startHex, 16);
        const endCode = parseInt(endHex, 16);
        let pos = secondGt + 1;
        while (pos < body.length && /\s/.test(body[pos])) pos++;

        if (pos < body.length && body[pos] === "[") {
          const closeBracket = body.indexOf("]", pos + 1);
          if (closeBracket === -1) break;
          const arrayBody = body.slice(pos + 1, closeBracket);
          const itemRegex = /<([0-9a-fA-F\s]+)>/g;
          let itemMatch: RegExpExecArray | null;
          let offset = 0;
          while ((itemMatch = itemRegex.exec(arrayBody)) !== null && offset <= 4096) {
            const code = startCode + offset;
            if (code > endCode) break;
            const decoded = ResumeService.decodeCMapHexToUnicode(itemMatch[1]);
            if (decoded) map.set(code, decoded);
            offset++;
          }
          cursor = closeBracket + 1;
        } else if (pos < body.length && body[pos] === "<") {
          const dstGt = body.indexOf(">", pos + 1);
          if (dstGt === -1) break;
          const dstStartHex = body.slice(pos + 1, dstGt).replace(/\s+/g, "");
          const count = Math.min(4096, Math.max(0, endCode - startCode + 1));
          const dstCodeLen = dstStartHex.length;
          if (dstCodeLen <= 4) {
            const dstBase = parseInt(dstStartHex, 16);
            for (let i = 0; i < count; i++) {
              const codePoint = dstBase + i;
              if (codePoint > 0) {
                map.set(startCode + i, String.fromCharCode(codePoint));
              }
            }
          } else {
            // Multi-codepoint fallback: increment final 4-hex code unit
            const prefix = dstStartHex.slice(0, -4);
            const prefixText = ResumeService.decodeCMapHexToUnicode(prefix);
            const tailBase = parseInt(dstStartHex.slice(-4), 16);
            for (let i = 0; i < count; i++) {
              map.set(startCode + i, prefixText + String.fromCharCode(tailBase + i));
            }
          }
          cursor = dstGt + 1;
        } else {
          cursor = pos + 1;
        }
      }
    }

    return { byteLength, map };
  }

  /**
   * Unescapes a PDF literal string token (without surrounding parentheses) into raw PDF byte codes.
   */
  private static readPdfLiteralBytes(inner: string): number[] {
    const bytes: number[] = [];
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch !== "\\") {
        bytes.push(ch.charCodeAt(0) & 0xff);
        continue;
      }
      if (i + 1 >= inner.length) break;
      const next = inner[++i];
      if (next === "n") bytes.push(0x0a);
      else if (next === "r") bytes.push(0x0d);
      else if (next === "t") bytes.push(0x09);
      else if (next === "b") bytes.push(0x08);
      else if (next === "f") bytes.push(0x0c);
      else if (next === "(") bytes.push(0x28);
      else if (next === ")") bytes.push(0x29);
      else if (next === "\\") bytes.push(0x5c);
      else if (next === "\r") {
        if (inner[i + 1] === "\n") i++;
      } else if (next === "\n") {
        // Line continuation: skip backslash + newline
      } else if (next >= "0" && next <= "7") {
        let oct = next;
        for (let k = 0; k < 2 && i + 1 < inner.length; k++) {
          const d = inner[i + 1];
          if (d >= "0" && d <= "7") {
            oct += d;
            i++;
          } else {
            break;
          }
        }
        bytes.push(parseInt(oct, 8) & 0xff);
      } else {
        bytes.push(next.charCodeAt(0) & 0xff);
      }
    }
    return bytes;
  }

  /**
   * Converts raw Windows-1252 / Latin-1 bytes into readable JS string when no CMap applies.
   */
  private static decodeRawBytesFallback(bytes: number[]): string {
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      const buf = Buffer.from(bytes.slice(2));
      return buf.length >= 2 ? buf.swap16().toString("utf16le").replace(/\0/g, "") : "";
    }
    if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[2] === 0x00) {
      const buf = Buffer.from(bytes);
      return buf.swap16().toString("utf16le").replace(/\0/g, "");
    }
    let out = "";
    for (const b of bytes) {
      if (b === 0) continue;
      if (b >= 0x80 && b <= 0x9f) {
        out += ResumeService.WIN1252_MAP[b] ?? "";
      } else {
        out += String.fromCharCode(b);
      }
    }
    return out;
  }

  /**
   * Decodes either a `(literal)` or `<hex>` PDF string token, applying an active /ToUnicode CMap when present.
   */
  private static decodePdfTokenWithCMap(
    rawToken: string,
    cmap: { byteLength: 1 | 2; map: Map<number, string> } | null
  ): string {
    if (!rawToken) return "";
    const trimmed = rawToken.trim();
    let bytes: number[];

    if (trimmed.startsWith("<") && trimmed.endsWith(">")) {
      const hex = trimmed.slice(1, -1).replace(/\s+/g, "");
      if (!hex) return "";
      const evenHex = hex.length % 2 !== 0 ? hex + "0" : hex;
      const buf = Buffer.from(evenHex, "hex");
      bytes = Array.from(buf.values());
    } else if (trimmed.startsWith("(") && trimmed.endsWith(")")) {
      bytes = ResumeService.readPdfLiteralBytes(trimmed.slice(1, -1));
    } else {
      return "";
    }

    if (cmap && cmap.map.size > 0) {
      let out = "";
      if (cmap.byteLength === 2 && bytes.length >= 2) {
        let mappedCount = 0;
        for (let i = 0; i + 1 < bytes.length; i += 2) {
          const code = (bytes[i] << 8) | bytes[i + 1];
          const hit = cmap.map.get(code);
          if (hit !== undefined) {
            out += hit;
            mappedCount++;
          } else if (code >= 0x20 && code <= 0x7e) {
            out += String.fromCharCode(code);
          } else if (bytes[i] === 0 && bytes[i + 1] > 0) {
            out += String.fromCharCode(bytes[i + 1]);
          }
        }
        if (mappedCount > 0 || out.length > 0) {
          return out;
        }
      } else {
        let mappedCount = 0;
        for (const b of bytes) {
          const hit = cmap.map.get(b);
          if (hit !== undefined) {
            out += hit;
            mappedCount++;
          } else if (b > 0) {
            out += ResumeService.WIN1252_MAP[b] ?? String.fromCharCode(b);
          }
        }
        if (mappedCount > 0 || out.length > 0) {
          return out;
        }
      }
    }

    return ResumeService.decodeRawBytesFallback(bytes);
  }

  /**
   * Decompresses a raw PDF stream if Flate-compressed while skipping embedded images and font programs.
   */
  private static decompressPdfStream(dict: string, streamRaw: Buffer): string | null {
    if (
      /\/Subtype\s*\/Image\b/.test(dict) ||
      /\/Filter\s*\/(?:DCTDecode|JPXDecode|JBIG2Decode|CCITTFaxDecode)\b/.test(dict) ||
      /\/Length1\s+\d+/.test(dict)
    ) {
      return null;
    }
    const maxOutputLength = 8 * 1024 * 1024;
    try {
      return zlib.inflateSync(streamRaw, { maxOutputLength }).toString("latin1");
    } catch {
      try {
        return zlib.inflateRawSync(streamRaw, { maxOutputLength }).toString("latin1");
      } catch {
        if (!/\/Filter\s*\//.test(dict)) {
          return streamRaw.subarray(0, maxOutputLength).toString("latin1");
        }
        return null;
      }
    }
  }

  /**
   * Linear O(n) tokenizer/extractor for a PDF content stream (`BT ... ET`) with font-size,
   * CMap, glyph-advance geometry (`Tm`/`Td`), and tracked-character `TJ` awareness.
   */
  private static extractLinesFromContentStream(
    content: string,
    fontMap: Map<string, { byteLength: 1 | 2; map: Map<number, string> }>,
    fallbackFontMap: Map<string, { byteLength: 1 | 2; map: Map<number, string> }>
  ): string[] {
    const lines: string[] = [];
    let currentLine = "";
    let activeCMap: { byteLength: 1 | 2; map: Map<number, string> } | null = null;
    let inTextObject = false;
    let fontSizePt = 11;
    let tmScale = 1;
    let lastTmX: number | null = null;
    let lastTmY: number | null = null;
    let lastDrawnChars = 0;
    const operandStack: Array<
      | { kind: "str"; raw: string }
      | { kind: "arr"; items: Array<{ kind: "str"; raw: string } | { kind: "num"; value: number }> }
      | { kind: "num"; value: number }
      | { kind: "name"; value: string }
    > = [];

    const effectiveFontSize = () =>
      Math.max(4, Math.min(96, Math.abs(fontSizePt || 11) * (Math.abs(fontSizePt) <= 2.5 ? tmScale : 1)));

    const flushLine = () => {
      // Preserve double spaces temporarily so Stage B repairExcessiveCharacterSpacing
      // can distinguish true word gaps from intra-word glyph spacing.
      const cleaned = currentLine.trim();
      if (cleaned.length > 0) {
        lines.push(cleaned);
      }
      currentLine = "";
      lastDrawnChars = 0;
    };

    const appendText = (chunk: string) => {
      if (!chunk) return;
      currentLine += chunk;
      lastDrawnChars += chunk.length;
    };

    const appendSpaceIfNeeded = () => {
      if (currentLine.length > 0 && !/\s$/.test(currentLine)) {
        currentLine += " ";
        lastDrawnChars = 0;
      }
    };

    let i = 0;
    const len = content.length;

    const readLiteralToken = (): string => {
      const start = i;
      i++; // skip '('
      let depth = 1;
      while (i < len && depth > 0) {
        const c = content[i];
        if (c === "\\") {
          i += 2;
          continue;
        }
        if (c === "(") depth++;
        else if (c === ")") depth--;
        i++;
      }
      return content.slice(start, i);
    };

    const readHexToken = (): string => {
      const close = content.indexOf(">", i + 1);
      if (close === -1) {
        i = len;
        return "";
      }
      const tok = content.slice(i, close + 1);
      i = close + 1;
      return tok;
    };

    while (i < len) {
      const ch = content[i];

      // Whitespace
      if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n" || ch === "\f") {
        i++;
        continue;
      }

      // Comment
      if (ch === "%") {
        const nl = content.indexOf("\n", i + 1);
        i = nl === -1 ? len : nl + 1;
        continue;
      }

      // Literal string
      if (ch === "(") {
        operandStack.push({ kind: "str", raw: readLiteralToken() });
        if (operandStack.length > 32) operandStack.shift();
        continue;
      }

      // Dict << >> or Hex string <...>
      if (ch === "<") {
        if (content[i + 1] === "<") {
          i += 2;
          continue;
        }
        operandStack.push({ kind: "str", raw: readHexToken() });
        if (operandStack.length > 32) operandStack.shift();
        continue;
      }
      if (ch === ">" && content[i + 1] === ">") {
        i += 2;
        continue;
      }

      // Array [ ... ]
      if (ch === "[") {
        i++;
        const items: Array<{ kind: "str"; raw: string } | { kind: "num"; value: number }> = [];
        while (i < len && content[i] !== "]") {
          const ac = content[i];
          if (ac === " " || ac === "\t" || ac === "\r" || ac === "\n") {
            i++;
          } else if (ac === "(") {
            items.push({ kind: "str", raw: readLiteralToken() });
          } else if (ac === "<" && content[i + 1] !== "<") {
            items.push({ kind: "str", raw: readHexToken() });
          } else if (ac === "-" || ac === "+" || ac === "." || (ac >= "0" && ac <= "9")) {
            const numStart = i;
            i++;
            while (i < len) {
              const nc = content[i];
              if ((nc >= "0" && nc <= "9") || nc === "." || nc === "-") i++;
              else break;
            }
            const val = parseFloat(content.slice(numStart, i));
            if (!Number.isNaN(val)) items.push({ kind: "num", value: val });
          } else {
            i++;
          }
        }
        if (i < len && content[i] === "]") i++;
        operandStack.push({ kind: "arr", items });
        if (operandStack.length > 32) operandStack.shift();
        continue;
      }

      // Name /F1
      if (ch === "/") {
        const start = i;
        i++;
        while (
          i < len &&
          !" \t\r\n\f()<>[]{}/%".includes(content[i])
        ) {
          i++;
        }
        operandStack.push({ kind: "name", value: content.slice(start, i) });
        if (operandStack.length > 32) operandStack.shift();
        continue;
      }

      // Number
      if (ch === "-" || ch === "+" || ch === "." || (ch >= "0" && ch <= "9")) {
        const start = i;
        i++;
        while (i < len) {
          const nc = content[i];
          if ((nc >= "0" && nc <= "9") || nc === "." || nc === "e" || nc === "E") i++;
          else break;
        }
        const val = parseFloat(content.slice(start, i));
        if (!Number.isNaN(val)) {
          operandStack.push({ kind: "num", value: val });
          if (operandStack.length > 32) operandStack.shift();
        }
        continue;
      }

      // Keyword / Operator (including ' and ")
      let op = "";
      if (ch === "'" || ch === '"') {
        op = ch;
        i++;
      } else {
        const start = i;
        while (i < len && !" \t\r\n\f()<>[]{}/%'\"%".includes(content[i])) {
          i++;
        }
        op = content.slice(start, i);
        if (!op) {
          i++;
          continue;
        }
      }

      if (op === "BT") {
        inTextObject = true;
        tmScale = 1;
        lastTmX = null;
        lastTmY = null;
        lastDrawnChars = 0;
        operandStack.length = 0;
      } else if (op === "ET") {
        flushLine();
        inTextObject = false;
        operandStack.length = 0;
      } else if (op === "Tf") {
        // /FontName size Tf
        const fontOp = operandStack.length >= 2 ? operandStack[operandStack.length - 2] : null;
        const sizeOp = operandStack.length >= 1 ? operandStack[operandStack.length - 1] : null;
        if (sizeOp && sizeOp.kind === "num" && sizeOp.value !== 0) {
          fontSizePt = sizeOp.value;
        }
        if (fontOp && fontOp.kind === "name") {
          activeCMap = fontMap.get(fontOp.value) ?? fallbackFontMap.get(fontOp.value) ?? null;
        }
        operandStack.length = 0;
      } else if (inTextObject && (op === "Tj" || op === "'" || op === '"')) {
        if (op === "'" || op === '"') {
          flushLine();
        }
        const strOp = operandStack[operandStack.length - 1];
        if (strOp && strOp.kind === "str") {
          appendText(ResumeService.decodePdfTokenWithCMap(strOp.raw, activeCMap));
        }
        operandStack.length = 0;
      } else if (inTextObject && op === "TJ") {
        const arrOp = operandStack[operandStack.length - 1];
        if (arrOp && arrOp.kind === "arr") {
          const decodedChunks: Array<{ isNum: boolean; num?: number; text?: string }> = [];
          let strCount = 0;
          let strCharTotal = 0;
          for (const item of arrOp.items) {
            if (item.kind === "num") {
              decodedChunks.push({ isNum: true, num: item.value });
            } else {
              const t = ResumeService.decodePdfTokenWithCMap(item.raw, activeCMap);
              if (t) {
                strCount++;
                strCharTotal += t.length;
                decodedChunks.push({ isNum: false, text: t });
              }
            }
          }
          const avgChunkLen = strCount > 0 ? strCharTotal / strCount : 4;
          // Tracked single/short-glyph TJ runs (e.g. "m em bers", Canva/Figma headers) use
          // negative kerning up to ~ -300 between glyphs, while whole-word TJ separators use -210..-600.
          const tjSpaceThreshold = avgChunkLen <= 2.5 ? -325 : -205;
          for (const c of decodedChunks) {
            if (c.isNum) {
              const offset = c.num ?? 0;
              if (offset <= -1500) {
                if (!/\s{2}$/.test(currentLine)) {
                  currentLine = currentLine.replace(/ +$/, "") + "  ";
                  lastDrawnChars = 0;
                }
              } else if (offset <= tjSpaceThreshold) {
                appendSpaceIfNeeded();
              }
            } else if (c.text) {
              appendText(c.text);
            }
          }
        }
        operandStack.length = 0;
      } else if (inTextObject && (op === "Td" || op === "TD")) {
        const ty = operandStack[operandStack.length - 1];
        const tx = operandStack[operandStack.length - 2];
        const fsSize = effectiveFontSize();
        if (ty?.kind === "num" && Math.abs(ty.value) > Math.max(2, fsSize * 0.28)) {
          flushLine();
        } else if (tx?.kind === "num" && currentLine.length > 0) {
          const expectedWidth = lastDrawnChars * fsSize * 0.48;
          const visualGap = tx.value - expectedWidth;
          if (visualGap > fsSize * 0.85) {
            if (!/\s{2}$/.test(currentLine)) {
              currentLine = currentLine.replace(/ +$/, "") + "  ";
              lastDrawnChars = 0;
            }
          } else if (visualGap > fsSize * 0.30) {
            appendSpaceIfNeeded();
          }
          lastDrawnChars = 0;
        }
        operandStack.length = 0;
      } else if (inTextObject && op === "T*") {
        flushLine();
        operandStack.length = 0;
      } else if (inTextObject && op === "Tm" && operandStack.length >= 6) {
        const y = operandStack[operandStack.length - 1];
        const x = operandStack[operandStack.length - 2];
        const b = operandStack[operandStack.length - 5];
        const a = operandStack[operandStack.length - 6];
        if (a?.kind === "num" && b?.kind === "num") {
          const nextScale = Math.hypot(a.value, b.value);
          if (nextScale > 0.1) tmScale = nextScale;
        }
        const fsSize = effectiveFontSize();
        if (y?.kind === "num" && x?.kind === "num") {
          if (lastTmY !== null && Math.abs(y.value - lastTmY) > Math.max(2, fsSize * 0.28)) {
            flushLine();
          } else if (lastTmX !== null && currentLine.length > 0) {
            const dx = x.value - lastTmX;
            const expectedWidth = lastDrawnChars * fsSize * 0.48;
            const visualGap = dx - expectedWidth;
            if (visualGap > fsSize * 0.85) {
              if (!/\s{2}$/.test(currentLine)) {
                currentLine = currentLine.replace(/ +$/, "") + "  ";
                lastDrawnChars = 0;
              }
            } else if (visualGap > fsSize * 0.30) {
              appendSpaceIfNeeded();
            }
          }
          lastTmX = x.value;
          lastTmY = y.value;
          lastDrawnChars = 0;
        }
        operandStack.length = 0;
      } else {
        operandStack.length = 0;
      }
    }

    flushLine();
    return lines;
  }

  /**
   * Extracts clean text from PDF buffers using linear O(n) object parsing,
   * `/ToUnicode` CMap decoding (1-byte & 2-byte UTF-16BE), `/ObjStm` support, and TJ kerning spacing.
   * Returns an empty string rather than raw binary bytes if no readable text streams can be decoded.
   */
  /**
   * Rich PDF extraction returning page-level slices, encryption status, and Stage B reconstruction audit.
   */
  public static extractPdfWithDiagnostics(rawBuffer: Buffer): {
    text: string;
    pageTexts: string[];
    pageCount: number;
    isEncrypted: boolean;
    recoveryApplied: string[];
  } {
    if (!rawBuffer || rawBuffer.length === 0) {
      return { text: "", pageTexts: [], pageCount: 0, isEncrypted: false, recoveryApplied: [] };
    }

    try {
      const rawStr = rawBuffer.toString("latin1");
      if (!rawStr.slice(0, 2048).includes("%PDF-")) {
        return { text: "", pageTexts: [], pageCount: 0, isEncrypted: false, recoveryApplied: [] };
      }
      const isEncrypted = /\/Encrypt\s+(?:\d+\s+\d+\s+R|<<)/.test(rawStr);

      // 1. Linear scan of indirect PDF objects: <num> <gen> obj ... [stream...endstream] ... endobj
      const objects = new Map<string, { dict: string; decompressed: string | null }>();
      const objHeaderRegex = /(?:^|[\r\n])(\d+)\s+(\d+)\s+obj\b/g;
      let objMatch: RegExpExecArray | null;
      let totalDecompressedBytes = 0;
      const MAX_TOTAL_DECOMPRESSED = 24 * 1024 * 1024;

      while ((objMatch = objHeaderRegex.exec(rawStr)) !== null) {
        const objId = `${objMatch[1]} ${objMatch[2]}`;
        const bodyStart = objMatch.index + objMatch[0].length;
        const nextEndObj = rawStr.indexOf("endobj", bodyStart);
        if (nextEndObj === -1) break;

        const headerSlice = rawStr.slice(bodyStart, nextEndObj);
        const streamTagMatch = /\bstream(?:\r\n|\n|\r)/.exec(headerSlice);
        if (streamTagMatch) {
          const dict = headerSlice.slice(0, streamTagMatch.index);
          const streamDataStart = bodyStart + streamTagMatch.index + streamTagMatch[0].length;
          const endStreamIdx = rawStr.indexOf("endstream", streamDataStart);
          if (endStreamIdx !== -1) {
            let streamDataEnd = endStreamIdx;
            if (rawStr[streamDataEnd - 1] === "\n") streamDataEnd--;
            if (rawStr[streamDataEnd - 1] === "\r") streamDataEnd--;
            const streamBuf = rawBuffer.subarray(streamDataStart, Math.max(streamDataStart, streamDataEnd));
            const decompressed =
              totalDecompressedBytes < MAX_TOTAL_DECOMPRESSED
                ? ResumeService.decompressPdfStream(dict, streamBuf)
                : null;
            if (decompressed) totalDecompressedBytes += decompressed.length;
            objects.set(objId, { dict, decompressed });
            const postEndObj = rawStr.indexOf("endobj", endStreamIdx + 9);
            objHeaderRegex.lastIndex = postEndObj !== -1 ? postEndObj + 6 : endStreamIdx + 9;
            continue;
          }
        }

        objects.set(objId, { dict: headerSlice, decompressed: null });
        objHeaderRegex.lastIndex = nextEndObj + 6;
      }

      // 2. Expand PDF 1.5+ compressed /ObjStm streams (often hold /Type /Font & Page /Resources)
      for (const [, obj] of Array.from(objects.entries())) {
        if (!/\/Type\s*\/ObjStm\b/.test(obj.dict) || !obj.decompressed) continue;
        const nMatch = /\/N\s+(\d+)/.exec(obj.dict);
        const firstMatch = /\/First\s+(\d+)/.exec(obj.dict);
        if (!nMatch || !firstMatch) continue;
        const count = Math.min(2000, parseInt(nMatch[1], 10));
        const firstOffset = parseInt(firstMatch[1], 10);
        const headerPart = obj.decompressed.slice(0, firstOffset).trim().split(/\s+/);
        const bodyPart = obj.decompressed.slice(firstOffset);
        const entries: Array<{ id: string; off: number }> = [];
        for (let k = 0; k + 1 < headerPart.length && entries.length < count; k += 2) {
          entries.push({
            id: `${headerPart[k]} 0`,
            off: parseInt(headerPart[k + 1], 10),
          });
        }
        for (let k = 0; k < entries.length; k++) {
          const startOff = entries[k].off;
          const endOff = k + 1 < entries.length ? entries[k + 1].off : bodyPart.length;
          if (!objects.has(entries[k].id) && startOff >= 0 && endOff >= startOff) {
            objects.set(entries[k].id, {
              dict: bodyPart.slice(startOff, endOff),
              decompressed: null,
            });
          }
        }
      }

      // 3. Build FontObjId -> ToUnicode CMap lookup
      const fontObjCMap = new Map<string, { byteLength: 1 | 2; map: Map<number, string> }>();
      for (const [objId, obj] of objects.entries()) {
        const toUnicodeMatch = /\/ToUnicode\s+(\d+)\s+(\d+)\s+R\b/.exec(obj.dict);
        if (toUnicodeMatch) {
          const cmapObjId = `${toUnicodeMatch[1]} ${toUnicodeMatch[2]}`;
          const cmapObj = objects.get(cmapObjId);
          if (cmapObj?.decompressed) {
            const parsed = ResumeService.parseToUnicodeCMap(cmapObj.decompressed);
            if (parsed.map.size > 0) {
              fontObjCMap.set(objId, parsed);
            }
          }
        }
      }

      // 4. Resolve Font dictionaries (/Font << /F1 8 0 R >> or /Font 7 0 R) -> CMap maps & page groups
      const resolveFontTable = (dict: string): Map<string, { byteLength: 1 | 2; map: Map<number, string> }> => {
        const resolved = new Map<string, { byteLength: 1 | 2; map: Map<number, string> }>();
        const assignPairs = (fontBody: string) => {
          const pairRegex = /(\/[^\s/<>\[\]()]+)\s+(\d+)\s+(\d+)\s+R\b/g;
          let m: RegExpExecArray | null;
          while ((m = pairRegex.exec(fontBody)) !== null) {
            const cmap = fontObjCMap.get(`${m[2]} ${m[3]}`);
            if (cmap) resolved.set(m[1], cmap);
          }
        };

        const inlineFont = /\/Font\s*<<([\s\S]*?)>>/.exec(dict);
        if (inlineFont) assignPairs(inlineFont[1]);
        const refFont = /\/Font\s+(\d+)\s+(\d+)\s+R\b/.exec(dict);
        if (refFont) {
          const fontDictObj = objects.get(`${refFont[1]} ${refFont[2]}`);
          if (fontDictObj) assignPairs(fontDictObj.dict);
        }
        return resolved;
      };

      const globalFontMap = new Map<string, { byteLength: 1 | 2; map: Map<number, string> }>();
      const streamFontMaps = new Map<string, Map<string, { byteLength: 1 | 2; map: Map<number, string> }>>();
      const pageContentGroups: string[][] = [];

      for (const [, obj] of objects.entries()) {
        let resourceDict = obj.dict;
        const resRef = /\/Resources\s+(\d+)\s+(\d+)\s+R\b/.exec(obj.dict);
        if (resRef) {
          const resObj = objects.get(`${resRef[1]} ${resRef[2]}`);
          if (resObj) resourceDict += "\n" + resObj.dict;
        }
        const localFonts = resolveFontTable(resourceDict);
        for (const [fName, cmap] of localFonts.entries()) {
          if (!globalFontMap.has(fName)) globalFontMap.set(fName, cmap);
        }

        if (/\/Type\s*\/Page\b/.test(obj.dict)) {
          const arrContents = /\/Contents\s*\[([\s\S]*?)\]/.exec(obj.dict);
          const singleContents = /\/Contents\s+(\d+)\s+(\d+)\s+R\b/.exec(obj.dict);
          const contentIds: string[] = [];
          if (arrContents) {
            const refRe = /(\d+)\s+(\d+)\s+R\b/g;
            let rm: RegExpExecArray | null;
            while ((rm = refRe.exec(arrContents[1])) !== null) {
              contentIds.push(`${rm[1]} ${rm[2]}`);
            }
          } else if (singleContents) {
            contentIds.push(`${singleContents[1]} ${singleContents[2]}`);
          }
          if (contentIds.length > 0) {
            pageContentGroups.push(contentIds);
            for (const cid of contentIds) {
              if (!streamFontMaps.has(cid)) streamFontMaps.set(cid, localFonts);
            }
          }
        }
      }

      // 5. Extract text per page in order, then any remaining orphan BT..ET content streams
      const rawPageTexts: string[] = [];
      const visitedStreams = new Set<string>();

      const extractStream = (streamId: string, content: string): string[] => {
        if (visitedStreams.has(streamId)) return [];
        visitedStreams.add(streamId);
        if (!content.includes("BT") || !content.includes("ET")) return [];
        const fMap = streamFontMaps.get(streamId) ?? globalFontMap;
        return ResumeService.extractLinesFromContentStream(content, fMap, globalFontMap);
      };

      for (const group of pageContentGroups.slice(0, 200)) {
        const pageLines: string[] = [];
        for (const cid of group) {
          const streamObj = objects.get(cid);
          if (streamObj?.decompressed) {
            pageLines.push(...extractStream(cid, streamObj.decompressed));
          }
        }
        if (pageLines.length > 0) {
          rawPageTexts.push(pageLines.join("\n"));
        }
      }

      const orphanLines: string[] = [];
      for (const [objId, obj] of objects.entries()) {
        if (obj.decompressed && !/\/Type\s*\/ObjStm\b/.test(obj.dict) && !/begincmap/.test(obj.decompressed)) {
          orphanLines.push(...extractStream(objId, obj.decompressed));
        }
      }
      if (orphanLines.length > 0) {
        rawPageTexts.push(orphanLines.join("\n"));
      }

      const reconstructed = reconstructExtractedText({
        pageTexts: rawPageTexts,
      });

      return {
        text: ResumeService.sanitizeResumeText(reconstructed.text),
        pageTexts: reconstructed.pageTexts,
        pageCount: Math.max(pageContentGroups.length, rawPageTexts.length),
        isEncrypted,
        recoveryApplied: reconstructed.recoveryApplied,
      };
    } catch (e: any) {
      console.warn("[ResumeService] PDF stream/CMap extraction failed:", e?.message || e);
      return { text: "", pageTexts: [], pageCount: 0, isEncrypted: false, recoveryApplied: [] };
    }
  }

  /**
   * Extracts clean text from PDF buffers using linear O(n) object parsing,
   * `/ToUnicode` CMap decoding (1-byte & 2-byte UTF-16BE), `/ObjStm` support,
   * geometry-aware Tm/Td/TJ spacing, and Stage B text reconstruction.
   */
  public static extractTextFromPdfBuffer(rawBuffer: Buffer): string {
    return ResumeService.extractPdfWithDiagnostics(rawBuffer).text;
  }

  /**
   * Decodes an individual PDF token: literal string `(text)` or hex string `<48656C6C6F>`.
   */
  public static decodePdfToken(rawToken: string): string {
    return ResumeService.decodePdfTokenWithCMap(rawToken, null);
  }

  /**
   * Unescapes PDF literal string escapes and handles UTF-16BE character sequences safely.
   * Guarantees that octal escapes such as \000 do NOT produce null bytes (\u0000).
   */
  public static unescapePdfString(str: string): string {
    if (!str) return "";
    const bytes = ResumeService.readPdfLiteralBytes(str);
    return ResumeService.decodeRawBytesFallback(bytes);
  }

  /**
   * Extracts readable text from DOCX buffer (OpenXML ZIP archive) using Node.js built-ins.
   * Parses word/document.xml without external dependencies and returns sanitized UTF-8 text.
   */
  public static extractTextFromDocxBuffer(rawBuffer: Buffer): string {
    if (!rawBuffer || rawBuffer.length < 30) {
      return "";
    }

    let xmlContent: string | null = null;

    try {
      // 1. Attempt scan of Local File Headers
      let offset = 0;
      while (offset + 30 <= rawBuffer.length) {
        if (rawBuffer.readUInt32LE(offset) === 0x04034b50) {
          const method = rawBuffer.readUInt16LE(offset + 8);
          const compressedSize = rawBuffer.readUInt32LE(offset + 18);
          const fnLen = rawBuffer.readUInt16LE(offset + 26);
          const extraLen = rawBuffer.readUInt16LE(offset + 28);
          const name = rawBuffer.toString("utf8", offset + 30, offset + 30 + fnLen);
          const dataStart = offset + 30 + fnLen + extraLen;

          if (name === "word/document.xml" && compressedSize > 0 && dataStart + compressedSize <= rawBuffer.length) {
            const rawData = rawBuffer.subarray(dataStart, dataStart + compressedSize);
            xmlContent = method === 8 ? zlib.inflateRawSync(rawData).toString("utf-8") : rawData.toString("utf-8");
            break;
          }

          if (compressedSize > 0) {
            offset = dataStart + compressedSize;
          } else {
            break; // Might be using streaming data descriptor, fall back to Central Directory
          }
        } else {
          break;
        }
      }

      // 2. Fallback: Parse Central Directory from EOCD
      if (!xmlContent) {
        for (let i = rawBuffer.length - 22; i >= 0 && i >= rawBuffer.length - 65557; i--) {
          if (rawBuffer.readUInt32LE(i) === 0x06054b50) {
            const cdOffset = rawBuffer.readUInt32LE(i + 16);
            const cdSize = rawBuffer.readUInt32LE(i + 12);
            let cur = cdOffset;
            const cdEnd = Math.min(rawBuffer.length, cdOffset + cdSize);

            while (cur + 46 <= cdEnd) {
              if (rawBuffer.readUInt32LE(cur) !== 0x02014b50) break;
              const method = rawBuffer.readUInt16LE(cur + 10);
              const compSize = rawBuffer.readUInt32LE(cur + 20);
              const fnLen = rawBuffer.readUInt16LE(cur + 28);
              const extraLen = rawBuffer.readUInt16LE(cur + 30);
              const commLen = rawBuffer.readUInt16LE(cur + 32);
              const locOffset = rawBuffer.readUInt32LE(cur + 42);
              const name = rawBuffer.toString("utf8", cur + 46, cur + 46 + fnLen);

              if (name === "word/document.xml" && locOffset + 30 <= rawBuffer.length) {
                const locFnLen = rawBuffer.readUInt16LE(locOffset + 26);
                const locExtraLen = rawBuffer.readUInt16LE(locOffset + 28);
                const dStart = locOffset + 30 + locFnLen + locExtraLen;
                if (dStart + compSize <= rawBuffer.length) {
                  const rawData = rawBuffer.subarray(dStart, dStart + compSize);
                  xmlContent = method === 8 ? zlib.inflateRawSync(rawData).toString("utf-8") : rawData.toString("utf-8");
                  break;
                }
              }
              cur += 46 + fnLen + extraLen + commLen;
            }
            break;
          }
        }
      }
    } catch (err: any) {
      console.warn("[ResumeService] DOCX zip extraction error:", err.message);
    }

    if (!xmlContent) {
      return "";
    }

    // Extract text from Word XML
    const paragraphs: string[] = [];
    const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
    let pMatch: RegExpExecArray | null;

    while ((pMatch = pRegex.exec(xmlContent)) !== null) {
      const pContent = pMatch[1];
      const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
      let tMatch: RegExpExecArray | null;
      const pParts: string[] = [];

      while ((tMatch = tRegex.exec(pContent)) !== null) {
        let tText = tMatch[1]
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
          .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        pParts.push(tText);
      }

      const pStr = pParts.join("").trim();
      if (pStr.length > 0) {
        paragraphs.push(pStr);
      }
    }

    // Fallback if no <w:p> matched
    if (paragraphs.length === 0) {
      const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
      let tMatch: RegExpExecArray | null;
      while ((tMatch = tRegex.exec(xmlContent)) !== null) {
        let tText = tMatch[1]
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'");
        if (tText.trim()) paragraphs.push(tText.trim());
      }
    }

    return ResumeService.sanitizeResumeText(paragraphs.join("\n"));
  }

  /**
   * Unified file extractor supporting PDF, DOCX, and TXT/MD/RTF.
   * Guarantees sanitized UTF-8 text output with zero null bytes.
   */
  public static extractTextFromFileBuffer(filename: string, rawBuffer: Buffer): string {
    const ext = (filename || "").toLowerCase();
    let text = "";

    if (ext.endsWith(".pdf")) {
      text = ResumeService.extractTextFromPdfBuffer(rawBuffer);
    } else if (ext.endsWith(".docx")) {
      text = ResumeService.extractTextFromDocxBuffer(rawBuffer);
    } else {
      // Plain text formats (.txt, .md, .rtf)
      text = rawBuffer.toString("utf-8");
    }

    return ResumeService.sanitizeResumeText(text);
  }

  private static readonly PROJECT_STOPWORDS = new Set([
    "a", "an", "and", "or", "the", "of", "in", "on", "at", "by", "to", "for", "with", "from",
    "into", "onto", "upon", "about", "across", "after", "before", "between", "during", "through",
    "under", "over", "above", "below", "near", "without", "within", "via", "per", "as", "is",
    "are", "was", "were", "be", "been", "being", "have", "has", "had", "do", "does", "did",
    "can", "could", "should", "would", "will", "shall", "may", "might", "must", "that", "this",
    "these", "those", "it", "its", "they", "them", "their", "we", "our", "you", "your", "i",
    "other", "others", "team", "teams", "member", "members", "freelancer", "freelancers",
    "deliverable", "deliverables", "submitted", "submit", "code", "pass", "passes", "test",
    "testing", "tests", "running", "run", "review", "reviewing", "qa", "track", "tracking",
    "work", "works", "working", "role", "roles", "task", "tasks", "summary", "profile",
    "experience", "education", "skills", "certifications", "projects", "project", "vision",
    "company", "pvt", "ltd", "inc", "llc", "overview", "introduction", "conclusion",
    "responsibilities", "achievements", "details", "description", "notes", "more", "etc",
  ]);

  private static normalizeProjectTitleCandidate(rawTitle: string): string {
    return rawTitle
      .replace(/^[•\-\*–—\d+.)\]]+\s*/, "")
      .replace(/^project\s*:\s*/i, "")
      .replace(/[,:;]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  private static isValidProjectCandidateTitle(
    rawTitle: string,
    evidenceText: string
  ): boolean {
    const clean = ResumeService.normalizeProjectTitleCandidate(rawTitle);
    if (!clean || clean.length < 2 || clean.length > 88) return false;
    // Reject pure symbols, bullets, lone letters, numeric/date tokens
    if (!/[A-Za-z]{2,}/.test(clean)) return false;
    if (/^[0-9\s\-–/|&+.,:;]+$/.test(clean)) return false;

    // Reject trailing fragment prepositions / dangling punctuation in original rawTitle
    if (/^(?:or|and|by|on|in|to|of|for|with|from|the|other|team|members?)\b/i.test(clean) && clean.split(/\s+/).length <= 3) {
      return false;
    }
    if (/,\s*$/.test(rawTitle.trim()) && clean.split(/\s+/).length <= 2) {
      return false;
    }

    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length > 10) return false;

    const lowerClean = clean.toLowerCase();
    if (ResumeService.PROJECT_STOPWORDS.has(lowerClean)) return false;

    // Strip punctuation inside word checks
    const normWords = words
      .map((w) => w.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ""))
      .filter(Boolean);
    if (normWords.length === 0) return false;
    if (normWords.every((w) => ResumeService.PROJECT_STOPWORDS.has(w) || w.length <= 1)) {
      return false;
    }

    const stopCount = normWords.filter((w) => ResumeService.PROJECT_STOPWORDS.has(w)).length;
    if (stopCount / normWords.length > 0.55) return false;

    // Reject multi-word lowercase sentence fragments unless it looks like a repository slug
    const isRepoSlug = /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/i.test(clean);
    const hasCapWord = words.some((w) => /^[A-Z]/.test(w));
    if (!hasCapWord && !isRepoSlug) return false;

    // Single-word project name (e.g. "Veyrai", "Atlas", "Chronos") requires strong contextual
    // evidence (action verbs, tech tags, repo/live URL, dates, or multi-sentence detail) and
    // must never be a lowercase or generic verb/gerund/fragment like "Testing" or "Reviewing".
    if (words.length === 1) {
      if (/(?:ing|ed)$/i.test(clean) && !/github\.com|https?:\/\//i.test(evidenceText)) {
        return false;
      }
      const hasStrongContext =
        evidenceText.length >= 24 &&
        (/(?:github\.com|https?:\/\/)/i.test(evidenceText) ||
          /\b(20\d\d|19\d\d)\b/.test(evidenceText) ||
          /\b(?:built|designed|implemented|architected|developed|engineered|deployed|created|trained|optimized|python|typescript|javascript|react|node|next\.js|go|java|docker|kubernetes|postgres|redis|mongodb|aws|ai|llm|rag)\b/i.test(
            evidenceText
          ));
      if (!hasStrongContext) return false;
    }

    return true;
  }

  /**
   * Coalesces soft-wrapped prose lines inside a section while preserving headers,
   * bullet items, URLs, and title|meta lines so multi-line sentences never shatter
   * into single-word fake project headers.
   */
  private static coalesceSectionLines(sectionLines: string[]): string[] {
    const out: string[] = [];
    for (const rawLine of sectionLines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (out.length === 0) {
        out.push(line);
        continue;
      }

      const prev = out[out.length - 1];
      const startsBullet = /^[•\-\*–—\d+[.)]\s*/.test(line);
      const hasStructuralHeaderSignal =
        /[|—–]/.test(line) ||
        /^project\s*:/i.test(line) ||
        /^[A-Z][A-Za-z0-9\s.+&-]{1,55}\([^)]{2,60}\)\s*$/.test(line);
      const prevIsClearHeading =
        prev.length <= 65 &&
        (/^[•\-\*–—\d+[.)]\s*/.test(prev) === false) &&
        (/[|—–:]/.test(prev) ||
          (/\b(20\d\d|19\d\d|present)\b/i.test(prev) && prev.split(/\s+/).length <= 8));

      const prevEndsContinuation =
        /[,;:\-&/+]$/.test(prev) ||
        /\b(?:or|and|by|with|for|of|in|on|to|from|the|a|an|other|team)$/i.test(prev);
      const curStartsLowerContinuation = /^[a-z0-9(,;&+]/.test(line);
      const curIsTinyFragment =
        line.split(/\s+/).length <= 2 &&
        line.length <= 24 &&
        !hasStructuralHeaderSignal &&
        !startsBullet;

      if (
        !startsBullet &&
        !hasStructuralHeaderSignal &&
        !prevIsClearHeading &&
        (prevEndsContinuation || curStartsLowerContinuation || curIsTinyFragment)
      ) {
        out[out.length - 1] = `${prev} ${line}`.replace(/\s+/g, " ").trim();
      } else {
        out.push(line);
      }
    }
    return out;
  }

  /**
   * Complete, evidence-grounded resume parser.
   * Extracts only validated projects backed by contextual evidence and rejects
   * stopwords, broken PDF glyphs, and random sentence fragments.
   * All extracted text is sanitized to guarantee PostgreSQL UTF-8 compatibility.
   */
  public static parseResumeText(rawText: string): ParsedResume {
    const preRepaired = repairSplitSubwordTokens(rawText || "").text;
    const sanitizedRawText = ResumeService.sanitizeResumeText(preRepaired);
    const rawLines = sanitizedRawText.split(/\r?\n/).map((l) => l.trim());
    const lines = rawLines.filter(Boolean);

    const technologies: Set<string> = new Set();
    const claims: string[] = [];
    const metrics: string[] = [];

    const techDictionary = [
      "Python", "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Express",
      "FastAPI", "Django", "Flask", "Go", "Golang", "Java", "Spring Boot", "Rust", "C++", "C#",
      "PostgreSQL", "MySQL", "MongoDB", "Redis", "Elasticsearch", "Kafka", "RabbitMQ",
      "AWS", "GCP", "Azure", "Docker", "Kubernetes", "Terraform", "GraphQL", "REST", "gRPC",
      "PyTorch", "TensorFlow", "Keras", "Scikit-Learn", "XGBoost", "LightGBM", "CatBoost",
      "Pandas", "NumPy", "OpenCV", "HuggingFace", "Transformers", "BERT", "LLM", "RAG",
      "LangChain", "LlamaIndex", "Vector DB", "Chroma", "Pinecone", "Qdrant", "Weaviate", "Milvus",
      "Celery", "Airflow", "Spark", "Hadoop", "Flink", "Snowflake", "dbt", "SQLAlchemy", "Prisma"
    ];

    for (const tech of techDictionary) {
      const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(`\\b${escaped}\\b`, "i");
      if (regex.test(sanitizedRawText)) {
        technologies.add(tech);
      }
    }

    // Extract quantified metric statements (claims)
    const metricRegex = /(reduced|increased|improved|scaled|cut|saved|optimized|accelerated|handled|achieved|boosted|delivered)\s+[^.!?\n]*(?:\d+[%xXkKM]|\$\d+|\b\d+\s*(?:ms|seconds|min|users|rps|tps|queries)\b)[^.!?\n]*/gi;
    let match: RegExpExecArray | null;
    while ((match = metricRegex.exec(sanitizedRawText)) !== null) {
      const statement = ResumeService.sanitizeResumeText(match[0]);
      if (statement.length > 15 && statement.length < 220) {
        metrics.push(statement);
        claims.push(statement);
      }
    }

    // Extract specific project or system claims
    const claimKeywords = ["built", "designed", "architected", "deployed", "implemented", "migrated", "engineered", "spearheaded", "authored"];
    for (const line of lines) {
      const lower = line.toLowerCase();
      if (claimKeywords.some((kw) => lower.includes(kw)) && line.length > 25 && line.length < 220) {
        const cleanClaim = ResumeService.sanitizeResumeText(line);
        if (!claims.includes(cleanClaim)) {
          claims.push(cleanClaim);
        }
      }
    }

    const experience: ParsedResume["experience"] = [];
    const education: ParsedResume["education"] = [];

    // Parse Sections cleanly
    let currentSection: "NONE" | "EXPERIENCE" | "PROJECTS" | "EDUCATION" = "NONE";
    const rawProjectSectionLines: string[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (!line) continue;
      const lower = line.toLowerCase().replace(/[:\-]+$/g, "").trim();

      if (/^(experience|work history|employment history|work experience|professional experience)$/i.test(lower)) {
        currentSection = "EXPERIENCE";
        continue;
      } else if (/^(projects|personal projects|technical projects|academic projects|key projects|selected projects|notable projects)$/i.test(lower)) {
        currentSection = "PROJECTS";
        continue;
      } else if (/^(education|academic background|qualifications|academics)$/i.test(lower)) {
        currentSection = "EDUCATION";
        continue;
      } else if (/^(skills|technical skills|core competencies|technologies|certifications|awards|honors|publications|interests|summary|objective|about|profile)$/i.test(lower)) {
        currentSection = "NONE";
        continue;
      }

      if (currentSection === "PROJECTS") {
        rawProjectSectionLines.push(line);
      } else if (currentSection === "EXPERIENCE" && line.length > 10) {
        if (!line.startsWith("•") && !line.startsWith("-") && /developer|engineer|lead|architect|manager|intern|specialist|consultant|founder/i.test(line)) {
          const parts = line.split(/[|–-]/);
          experience.push({
            title: parts[0]?.trim() || line,
            company: parts[1]?.trim() || "Technology Company",
            duration: parts[2]?.trim() || "Recent",
            responsibilities: [],
            achievements: [],
          });
        } else if (experience.length > 0 && (line.startsWith("•") || line.startsWith("-") || line.startsWith("*"))) {
          const content = line.replace(/^[•\-*]\s*/, "");
          if (/\d+%|\d+x|\$\d+|\d+\s*(?:ms|users|rps)/i.test(content)) {
            experience[experience.length - 1].achievements.push(content);
          } else {
            experience[experience.length - 1].responsibilities.push(content);
          }
        }
      } else if (currentSection === "EDUCATION" && line.length > 5) {
        if (/bachelor|master|phd|b\.s|m\.s|degree|university|college|institute|polytechnic/i.test(line)) {
          education.push({
            institution: line,
            degree: /master|m\.s/i.test(line) ? "Master of Science" : /phd|doctor/i.test(line) ? "Doctor of Philosophy" : "Bachelor of Science",
            field: /computer|data|software|electrical|information|electronics/i.test(line) ? "Computer Science" : "Engineering",
            year: (line.match(/\b(20\d\d|19\d\d)\b/) || [""])[0],
          });
        }
      }
    }

    const coalescedProjectLines = ResumeService.coalesceSectionLines(rawProjectSectionLines);
    const projectRawChunks: { header: string; lines: string[]; explicitRepoOnly?: boolean }[] = [];

    for (let i = 0; i < coalescedProjectLines.length; i++) {
      const line = coalescedProjectLines[i];
      const isBullet = /^[•\-\*–—]\s*/.test(line) || /^\d+[.)]\s+/.test(line);
      const nextLine = coalescedProjectLines[i + 1] || "";
      const nextIsBullet = /^[•\-\*–—]\s*/.test(nextLine);
      const hasSeparatorMeta = /[|—–]/.test(line) || /^[^:]{3,55}:\s+\S+/.test(line);
      const hasDateOrParenTech =
        /\((?:[^)]{2,60})\)/.test(line) || /\b(?:20\d\d|19\d\d|Present)\b/i.test(line);
      const hasUrl = /(?:https?:\/\/|github\.com\/)/i.test(line);

      // A line inside PROJECTS opens a new project chunk ONLY with structural project cues:
      //  1) explicit separator / meta ("Name | React, Go | 2024" or "Name: Description")
      //  2) explicit GitHub/live link on its header
      //  3) clean Title-Case heading followed by bullet details or tech/date cue
      //  4) numbered bullet whose left side before colon/dash is a project title
      const cleanLeft = ResumeService.normalizeProjectTitleCandidate(line.split(/[|—–:]/)[0] || line);
      const looksLikeHeadingText =
        !isBullet &&
        line.length >= 3 &&
        line.length <= 92 &&
        !/[.!?]$/.test(line) &&
        !/,$/.test(line) &&
        /^[A-Z]/.test(cleanLeft) &&
        cleanLeft.split(/\s+/).length <= 8;

      if (
        (hasSeparatorMeta || hasUrl || hasDateOrParenTech || (looksLikeHeadingText && nextIsBullet)) &&
        ResumeService.isValidProjectCandidateTitle(cleanLeft, `${line} ${nextLine}`)
      ) {
        if (/^[^:]{3,55}:\s+\S+/.test(line) && !hasUrl && !/[|—–]/.test(line)) {
          const colonIdx = line.indexOf(":");
          projectRawChunks.push({
            header: line.slice(0, colonIdx).trim(),
            lines: [line.slice(colonIdx + 1).trim()],
          });
        } else {
          projectRawChunks.push({ header: line, lines: [] });
        }
        continue;
      }

      if (isBullet && projectRawChunks.length === 0) {
        // Bullet at top level in PROJECTS with inline title before separator ("• Chronos - Distributed job scheduler")
        const stripped = line.replace(/^[•\-\*–—\d+.)\]]+\s*/, "").trim();
        const bulletSep = stripped.match(/^([^|:—–]{3,55})\s*[|:—–-]\s+(.+)$/);
        if (bulletSep && ResumeService.isValidProjectCandidateTitle(bulletSep[1], stripped)) {
          projectRawChunks.push({ header: bulletSep[1].trim(), lines: [bulletSep[2].trim()] });
          continue;
        }
      }

      if (projectRawChunks.length > 0) {
        projectRawChunks[projectRawChunks.length - 1].lines.push(
          line.replace(/^[•\-\*–—]\s*/, "")
        );
      }
    }

    // Fallback when no explicit PROJECTS section existed: check explicit "Project:" lines or GitHub repo URLs
    if (projectRawChunks.length === 0) {
      for (const line of lines) {
        if (/^project\s*:\s*(.+)/i.test(line)) {
          const pName = line.replace(/^project\s*:\s*/i, "").trim();
          const colonMeta = pName.split(/[|—–]/);
          if (ResumeService.isValidProjectCandidateTitle(colonMeta[0], line)) {
            projectRawChunks.push({ header: pName, lines: [] });
          }
        }
      }
    }

    const projects: ExtractedProject[] = [];
    const seenProjectNames = new Set<string>();

    for (let idx = 0; idx < projectRawChunks.length; idx++) {
      const chunk = projectRawChunks[idx];
      const headerParts = chunk.header.split(/[|—–]|(?:\s+-\s+)/);
      const title = ResumeService.normalizeProjectTitleCandidate(headerParts[0] || "");
      const headerMeta = headerParts.slice(1).join(" - ").trim();

      const allProjectLines = [...chunk.lines];
      if (headerMeta) allProjectLines.unshift(headerMeta);
      const combinedText = [title, ...allProjectLines].join(" ").trim();

      // Match URLs first so they contribute to evidence validation
      const ghMatch = combinedText.match(/https?:\/\/github\.com\/[a-zA-Z0-9_\-.]+\/[a-zA-Z0-9_\-.]+/i);
      const liveMatch = combinedText.match(/https?:\/\/(?!github\.com)[a-zA-Z0-9_\-.]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?/i);

      // Strict candidate validation against fragments, stopwords & single-word nouns without evidence
      if (!ResumeService.isValidProjectCandidateTitle(title, combinedText)) {
        continue;
      }
      const dedupKey = title.toLowerCase();
      if (seenProjectNames.has(dedupKey)) continue;

      // Match Technologies specifically for this project
      const projTechs: string[] = [];
      for (const tech of techDictionary) {
        const escaped = tech.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const r = new RegExp(`\\b${escaped}\\b`, "i");
        if (r.test(combinedText)) {
          projTechs.push(tech);
        }
      }

      // Reject multi-word titles that have ZERO description, ZERO tech, ZERO links, and ZERO verbs
      const hasActionOrDetail =
        allProjectLines.some((l) => l.length >= 16) ||
        /\b(?:built|designed|implemented|architected|developed|engineered|deployed|created|trained|optimized|system|platform|pipeline|service|engine|dashboard|api|app|cli|model)\b/i.test(
          combinedText
        );
      if (
        allProjectLines.length === 0 &&
        projTechs.length === 0 &&
        !ghMatch &&
        !liveMatch &&
        !hasActionOrDetail
      ) {
        continue;
      }
      seenProjectNames.add(dedupKey);

      // Detect Algorithms & Models
      const algoKeywords = [
        "Random Forest", "XGBoost", "LightGBM", "CatBoost", "Logistic Regression", "Linear Regression",
        "Decision Tree", "SVM", "Support Vector Machine", "KNN", "K-Means", "DBSCAN", "PCA",
        "CNN", "Convolutional", "RNN", "LSTM", "GRU", "Transformer", "BERT", "GPT", "ResNet",
        "SMOTE", "Under-sampling", "Over-sampling", "Gradient Boosting", "Dijkstra", "A* Search",
        "Breadth-First", "Depth-First", "Dynamic Programming", "Paxos", "Raft", "MapReduce"
      ];
      const projAlgos: string[] = [];
      for (const algo of algoKeywords) {
        const escaped = algo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`\\b${escaped}\\b`, "i").test(combinedText)) {
          projAlgos.push(algo);
        }
      }

      // Detect Datasets
      const datasetKeywords = [
        "Kaggle", "ImageNet", "MNIST", "CIFAR", "Credit Card Fraud Detection dataset",
        "MIMIC", "CoNLL", "SQuAD", "IMDb", "custom synthetic dataset", "SQL database dump",
        "production logs", "telemetry stream"
      ];
      const projDatasets: string[] = [];
      for (const ds of datasetKeywords) {
        if (new RegExp(ds, "i").test(combinedText)) {
          projDatasets.push(ds);
        }
      }

      // Detect Architecture
      let architecture = "";
      if (/microservices/i.test(combinedText)) architecture = "Microservices Architecture";
      else if (/event-driven|kafka|rabbitmq/i.test(combinedText)) architecture = "Event-Driven Stream Architecture";
      else if (/serverless|lambda/i.test(combinedText)) architecture = "Serverless Cloud Architecture";
      else if (/rag|retrieval-augmented/i.test(combinedText)) architecture = "Retrieval-Augmented Generation (RAG) Architecture";
      else if (/rest|graphql/i.test(combinedText)) architecture = "Client-Server API Architecture";

      // Detect Metrics
      const projMetrics: string[] = [];
      const mMatches = combinedText.match(/(?:reduced|increased|improved|scaled|achieved|accuracy of|f1-score of|latency of)\s+[^.!?,\n]*(?:\d+[%xXkKM]|\$\d+|\b\d+\s*(?:ms|seconds|users|rps)\b)[^.!?,\n]*/gi);
      if (mMatches) {
        projMetrics.push(...mMatches.map((m) => m.trim()));
      }

      // Detect Candidate Individual Contributions
      const projContributions: string[] = [];
      for (const l of allProjectLines) {
        if (/\b(built|designed|implemented|spearheaded|developed|engineered|optimized|authored|trained|evaluated|deployed)\b/i.test(l)) {
          projContributions.push(l);
        }
      }

      // Extract Problem Statement & Proposed Solution
      let problemStatement = "";
      let solutionApproach = "";
      for (const l of allProjectLines) {
        if (/(to address|to solve|aimed at|problem of|in response to|challenge of|struggled with)/i.test(l)) {
          problemStatement = l;
        } else if (/(developed|built|created|implemented|architected|trained|designed)/i.test(l) && !solutionApproach) {
          solutionApproach = l;
        }
      }

      // Identify Missing Information explicitly
      const missingInformation: string[] = [];
      if (projAlgos.length === 0 && (projTechs.includes("Python") || /machine learning|ai|model|data/i.test(combinedText))) {
        missingInformation.push("Specific machine learning models or algorithms evaluated were not documented in resume");
      }
      if (projDatasets.length === 0 && /model|dataset|trained|classification|detection/i.test(combinedText)) {
        missingInformation.push("Training dataset source, volume, and preprocessing strategy were not specified");
      }
      if (projMetrics.length === 0) {
        missingInformation.push("Quantitative baseline performance or evaluation metrics were omitted");
      }
      if (!architecture) {
        missingInformation.push("High-level system architecture and data storage paradigm were not specified");
      }
      if (projContributions.length === 0) {
        missingInformation.push("Individual contribution boundary versus team/pre-built library scope was not articulated");
      }
      if (!ghMatch && !liveMatch) {
        missingInformation.push("Public repository or live deployment link not provided in resume text");
      }

      const description = allProjectLines.length > 0 ? allProjectLines.join("\n") : headerMeta || "";
      const confidence: "high" | "medium" =
        Boolean(ghMatch || liveMatch) || (projTechs.length >= 1 && allProjectLines.length >= 1) || allProjectLines.length >= 2
          ? "high"
          : "medium";
      const evidenceSnippet = ResumeService.sanitizeResumeText(
        [chunk.header, ...chunk.lines].join(" | ")
      ).slice(0, 260);

      projects.push({
        id: `proj_${idx + 1}_${Date.now()}`,
        name: ResumeService.sanitizeResumeText(title),
        description: ResumeService.sanitizeResumeText(description),
        problemStatement: problemStatement ? ResumeService.sanitizeResumeText(problemStatement) : undefined,
        solutionApproach: solutionApproach ? ResumeService.sanitizeResumeText(solutionApproach) : undefined,
        technologies: projTechs.map((t) => ResumeService.sanitizeResumeText(t)),
        algorithms: projAlgos.length > 0 ? projAlgos.map((a) => ResumeService.sanitizeResumeText(a)) : undefined,
        datasets: projDatasets.length > 0 ? projDatasets.map((d) => ResumeService.sanitizeResumeText(d)) : undefined,
        architecture: architecture ? ResumeService.sanitizeResumeText(architecture) : undefined,
        candidateContribution: projContributions.length > 0 ? projContributions.map((c) => ResumeService.sanitizeResumeText(c)) : undefined,
        metrics: projMetrics.length > 0 ? projMetrics.map((m) => ResumeService.sanitizeResumeText(m)) : undefined,
        githubUrl: ghMatch ? ResumeService.sanitizeResumeText(ghMatch[0]) : undefined,
        liveUrl: liveMatch ? ResumeService.sanitizeResumeText(liveMatch[0]) : undefined,
        confidence,
        evidenceSnippet,
        missingInformation: missingInformation.length > 0 ? missingInformation.map((m) => ResumeService.sanitizeResumeText(m)) : undefined,
        rawSnippet: ResumeService.sanitizeResumeText([chunk.header, ...chunk.lines].join("\n")),
      });
    }

    return {
      experience,
      education,
      projects,
      technologies: Array.from(technologies),
      skills: Array.from(technologies),
      claims: claims.slice(0, 20).map((c) => ResumeService.sanitizeResumeText(c)),
      metrics: metrics.slice(0, 15).map((m) => ResumeService.sanitizeResumeText(m)),
      rawText: sanitizedRawText,
      extractionVersion: RESUME_PROJECT_EXTRACTION_VERSION,
      extractionPipeline: RESUME_PROJECT_EXTRACTION_PIPELINE,
    };
  }

  /**
   * Deterministic parse plus optional bounded multi-model disambiguation strictly when a
   * candidate has an explicit PROJECTS section whose entries lacked clear separator cues.
   * All AI-returned titles MUST appear verbatim in the source text and pass entity validation.
   */
  public static async parseResumeTextWithOptionalAI(
    rawText: string,
    env?: Record<string, string | undefined>
  ): Promise<ParsedResume> {
    const base = ResumeService.parseResumeText(rawText);
    if (base.projects.length > 0) return base;

    const rawTextSafe = base.rawText || rawText || "";
    const projSectionMatch = rawTextSafe.match(
      /(?:^|\n)(?:projects|personal projects|technical projects|key projects|selected projects)\s*:?\s*\n([\s\S]{80,2500})(?:\n(?:experience|education|skills|certifications|awards|publications)\b|$)/i
    );
    if (!projSectionMatch) return base;

    try {
      const sectionBody = projSectionMatch[1].slice(0, 2200);
      const aiRes = await executeMultiModelIntelligence({
        taskType: "DOCUMENT_EXTRACTION",
        systemPrompt: `You extract ONLY genuine named software/technical projects from a candidate resume's PROJECTS section.
STRICT ANTI-FABRICATION RULES:
1. NEVER invent project names or extract individual words/conjunctions/prose fragments ("or", "team", "other", "by", "Testing", "deliverables").
2. Every returned "name" MUST appear verbatim (case-insensitive) inside the source section.
3. If the section contains only general prose or job descriptions with NO distinct named projects, return {"projects": []}.
Return STRICT JSON: {"projects":[{"name":"string","description":"string","technologies":["string"],"githubUrl":"optional string"}]}`,
        userPrompt: `PROJECTS SECTION SOURCE:\n${sectionBody}`,
        temperature: 0.1,
        maxTokens: 900,
        requireJson: true,
        env,
      });

      const list = Array.isArray(aiRes.parsedJson?.projects) ? aiRes.parsedJson.projects : [];
      const lowerSource = rawTextSafe.toLowerCase();
      const verifiedProjects: ExtractedProject[] = [];
      for (let idx = 0; idx < list.length && verifiedProjects.length < 8; idx++) {
        const item = list[idx];
        const cleanName = ResumeService.normalizeProjectTitleCandidate(String(item?.name || ""));
        const desc = ResumeService.sanitizeResumeText(String(item?.description || ""));
        const combined = `${cleanName} ${desc}`;
        if (
          cleanName.length >= 2 &&
          lowerSource.includes(cleanName.toLowerCase()) &&
          ResumeService.isValidProjectCandidateTitle(cleanName, combined) &&
          desc.length >= 12
        ) {
          verifiedProjects.push({
            id: `proj_ai_${idx + 1}_${Date.now()}`,
            name: cleanName,
            description: desc,
            technologies: Array.isArray(item?.technologies)
              ? item.technologies.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 10)
              : [],
            githubUrl: typeof item?.githubUrl === "string" ? item.githubUrl.trim() || undefined : undefined,
            confidence: "medium",
            evidenceSnippet: combined.slice(0, 220),
          });
        }
      }
      if (verifiedProjects.length > 0) {
        return { ...base, projects: verifiedProjects };
      }
    } catch {
      // Safe fallback to deterministic output
    }
    return base;
  }
}
