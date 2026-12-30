"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Copy, Check, Quote, Terminal, Sparkles } from "lucide-react";

interface MarkdownRendererProps {
  content: string;
  className?: string;
  tableOfContents?: { id: string; title: string }[];
}

/**
 * Format math expressions by converting LaTeX symbols into clean mathematical typography.
 */
export function formatMathExpression(expr: string): string {
  return expr
    .replace(/\\text\{([^}]+)\}/g, "$1")
    .replace(/\\left\(/g, "(")
    .replace(/\\right\)/g, ")")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1 / $2)")
    .replace(/\\sqrt\{([^}]+)\}/g, "√($1)")
    .replace(/\\sqrt/g, "√")
    .replace(/\\rightarrow/g, "→")
    .replace(/\\leftarrow/g, "←")
    .replace(/\\cdot/g, "·")
    .replace(/\\times/g, "×")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\ne/g, "≠")
    .replace(/\\approx/g, "≈")
    .replace(/\\log/g, "log")
    .replace(/\\sum/g, "∑")
    .replace(/\\prod/g, "∏")
    .replace(/\\infty/g, "∞")
    .replace(/\\alpha/g, "α")
    .replace(/\\beta/g, "β")
    .replace(/\\gamma/g, "γ")
    .replace(/\\theta/g, "θ")
    .replace(/\^T\b/g, "ᵀ")
    .replace(/\^2\b/g, "²")
    .replace(/\^3\b/g, "³")
    .replace(/_/g, " ")
    .trim();
}

/**
 * Parse inline Markdown (bold, italic, code, links, math, arrows) into React nodes.
 */
export function renderInlineContent(text: string): React.ReactNode[] {
  if (!text) return [];

  // Token regex for:
  // 1. Links: [text](url)
  // 2. Bold: **text** or __text__
  // 3. Inline code: `text`
  // 4. Inline math: $expr$
  // 5. Italic: *text* or _text_
  const tokenRegex = /(\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`|\$([^$]+)\$|\*([^*]+)\*|_([^_]+)_)/g;

  const elements: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    // Push preceding plain text
    if (match.index > lastIndex) {
      elements.push(
        <React.Fragment key={`text-${keyIdx++}`}>
          {cleanPlainText(text.substring(lastIndex, match.index))}
        </React.Fragment>
      );
    }

    const fullMatch = match[0];

    // 1. Link: [label](href)
    if (match[2] && match[3]) {
      const label = match[2];
      const href = match[3];
      const isInternal = href.startsWith("/") || href.startsWith("#");

      if (isInternal) {
        elements.push(
          <Link
            key={`link-${keyIdx++}`}
            href={href}
            className="text-indigo-400 hover:text-indigo-300 font-medium underline underline-offset-4 decoration-indigo-500/40 hover:decoration-indigo-400 transition-colors"
          >
            {label}
          </Link>
        );
      } else {
        elements.push(
          <a
            key={`link-${keyIdx++}`}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-400 hover:text-indigo-300 font-medium underline underline-offset-4 decoration-indigo-500/40 hover:decoration-indigo-400 transition-colors"
          >
            {label}
          </a>
        );
      }
    }
    // 2. Bold: **text** or __text__
    else if (match[4] || match[5]) {
      const boldText = match[4] || match[5];
      elements.push(
        <strong key={`bold-${keyIdx++}`} className="font-semibold text-white">
          {boldText}
        </strong>
      );
    }
    // 3. Inline code: `text`
    else if (match[6]) {
      const codeText = match[6];
      elements.push(
        <code
          key={`code-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-indigo-950/60 border border-indigo-500/20 text-indigo-300 font-mono text-xs sm:text-[13px]"
        >
          {codeText}
        </code>
      );
    }
    // 4. Inline math: $expr$
    else if (match[7]) {
      const mathExpr = formatMathExpression(match[7]);
      elements.push(
        <code
          key={`math-${keyIdx++}`}
          className="px-1.5 py-0.5 rounded bg-purple-950/50 border border-purple-500/30 text-purple-200 font-mono text-xs sm:text-[13px] tracking-wide"
        >
          {mathExpr}
        </code>
      );
    }
    // 5. Italic: *text* or _text_
    else if (match[8] || match[9]) {
      const italicText = match[8] || match[9];
      elements.push(
        <em key={`italic-${keyIdx++}`} className="italic text-slate-200">
          {italicText}
        </em>
      );
    }

    lastIndex = match.index + fullMatch.length;
  }

  // Push remaining plain text
  if (lastIndex < text.length) {
    elements.push(
      <React.Fragment key={`text-${keyIdx++}`}>
        {cleanPlainText(text.substring(lastIndex))}
      </React.Fragment>
    );
  }

  return elements;
}

/**
 * Clean plain text from isolated leftover artifacts or unescaped arrows
 */
function cleanPlainText(text: string): string {
  return text
    .replace(/\\rightarrow/g, "→")
    .replace(/\\leftarrow/g, "←")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·");
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-6 rounded-2xl overflow-hidden border border-white/10 bg-[#08090f] shadow-2xl">
      <div className="flex items-center justify-between px-4 py-2.5 bg-white/[0.03] border-b border-white/5 text-xs font-mono text-slate-400">
        <div className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-indigo-400" />
          <span className="uppercase tracking-wider text-slate-300 font-semibold">
            {language || "code"}
          </span>
        </div>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[11px] text-emerald-400 font-sans">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span className="text-[11px] font-sans">Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 sm:p-5 text-xs sm:text-sm font-mono text-indigo-100 overflow-x-auto w-full min-w-0 max-w-full leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownRenderer({
  content,
  className = "",
  tableOfContents = [],
}: MarkdownRendererProps) {
  if (!content) return null;

  // Split into paragraphs / blocks by double newlines
  const rawBlocks = content.split(/\n{2,}/);

  return (
    <div className={`space-y-6 text-slate-300 leading-relaxed font-normal ${className}`}>
      {rawBlocks.map((rawBlock, blockIdx) => {
        const trimmed = rawBlock.trim();
        if (!trimmed) return null;

        // 1. Horizontal Rule: --- or ***
        if (/^(\-{3,}|\*{3,})$/.test(trimmed)) {
          return (
            <div key={`hr-${blockIdx}`} className="py-4 my-2">
              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-white/10" />
                <div className="absolute px-3 bg-[#06070d] text-[10px] font-mono tracking-widest text-slate-500 uppercase">
                  • • •
                </div>
              </div>
            </div>
          );
        }

        // 2. Code Block: ```lang\ncode\n```
        if (trimmed.startsWith("```")) {
          const lines = trimmed.split("\n");
          const firstLine = lines[0].replace(/^```/, "").trim();
          const language = firstLine || "text";
          const lastLineIdx = lines[lines.length - 1].startsWith("```")
            ? lines.length - 1
            : lines.length;
          const codeBody = lines.slice(1, lastLineIdx).join("\n");
          return (
            <CodeBlock
              key={`code-${blockIdx}`}
              language={language}
              code={codeBody}
            />
          );
        }

        // 3. Block Math: $$ formula $$
        if (trimmed.startsWith("$$") && trimmed.endsWith("$$")) {
          const formula = trimmed.slice(2, -2).trim();
          const formattedFormula = formatMathExpression(formula);
          return (
            <div
              key={`math-${blockIdx}`}
              className="my-6 p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-indigo-950/30 via-purple-950/20 to-slate-900/50 border border-indigo-500/20 text-center shadow-lg"
            >
              <div className="text-xs font-mono uppercase tracking-wider text-indigo-400 mb-2 flex items-center justify-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                <span>Mathematical Formulation</span>
              </div>
              <div className="text-base sm:text-lg font-mono font-medium text-white tracking-wide overflow-x-auto w-full min-w-0 max-w-full py-1">
                {formattedFormula}
              </div>
            </div>
          );
        }

        // 4. Headings (blog articles use ### for top-level sections and #### for subsections)
        if (trimmed.startsWith("### ")) {
          const headingText = trimmed.replace("### ", "").trim();
          // Find matching TOC ID
          const cleanHeading = headingText.replace(/\*\*/g, "").replace(/\$/g, "");
          const matchTOC = tableOfContents.find(
            (t) =>
              cleanHeading.toLowerCase().includes(t.title.toLowerCase()) ||
              t.title.toLowerCase().includes(cleanHeading.toLowerCase())
          );
          const id =
            matchTOC?.id ||
            cleanHeading
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/(^-|-$)/g, "");

          return (
            <h2
              key={`h2-${blockIdx}`}
              id={id}
              className="text-2xl sm:text-3xl font-black text-white pt-8 pb-2 tracking-tight flex items-center gap-2 group scroll-mt-28"
            >
              <span>{renderInlineContent(headingText)}</span>
            </h2>
          );
        }

        if (trimmed.startsWith("#### ")) {
          const headingText = trimmed.replace("#### ", "").trim();
          return (
            <h3
              key={`h3-${blockIdx}`}
              className="text-lg sm:text-xl font-bold text-indigo-200 pt-5 pb-1 tracking-tight"
            >
              {renderInlineContent(headingText)}
            </h3>
          );
        }

        if (trimmed.startsWith("## ")) {
          const headingText = trimmed.replace("## ", "").trim();
          const cleanHeading = headingText.replace(/\*\*/g, "").replace(/\$/g, "");
          const id = cleanHeading
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "");
          return (
            <h2
              key={`h2-${blockIdx}`}
              id={id}
              className="text-2xl sm:text-3xl font-extrabold text-white pt-8 pb-3 border-b border-white/10 tracking-tight scroll-mt-28"
            >
              {renderInlineContent(headingText)}
            </h2>
          );
        }

        // 5. Blockquote: > text
        if (trimmed.startsWith("> ")) {
          const quoteLines = trimmed.split("\n").map((l) => l.replace(/^>\s*/, ""));
          const quoteText = quoteLines.join(" ");
          return (
            <blockquote
              key={`quote-${blockIdx}`}
              className="my-6 p-5 sm:p-6 rounded-2xl bg-indigo-950/20 border-l-4 border-indigo-500 text-slate-200 shadow-inner flex items-start gap-4"
            >
              <Quote className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm sm:text-base leading-relaxed italic">
                {renderInlineContent(quoteText)}
              </div>
            </blockquote>
          );
        }

        // 6. Markdown Table: | col1 | col2 |
        if (trimmed.startsWith("|") && trimmed.includes("|")) {
          const tableLines = trimmed
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);

          if (tableLines.length >= 2) {
            // First line is header
            const headerCells = tableLines[0]
              .split("|")
              .slice(1, -1)
              .map((c) => c.trim());

            // Check if second line is divider (e.g. | :--- | :--- |)
            const hasDivider =
              tableLines.length >= 2 &&
              tableLines[1].includes("-") &&
              tableLines[1].startsWith("|");

            const rowLines = hasDivider ? tableLines.slice(2) : tableLines.slice(1);

            return (
              <div
                key={`table-${blockIdx}`}
                className="overflow-x-auto w-full min-w-0 max-w-full my-8 rounded-2xl border border-white/10 bg-white/[0.01] shadow-xl"
              >
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-white/5 border-b border-white/10 text-slate-200 font-mono text-[11px] sm:text-xs uppercase tracking-wider">
                    <tr>
                      {headerCells.map((h, i) => (
                        <th key={i} className="p-3.5 sm:p-4 font-bold text-white">
                          {renderInlineContent(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {rowLines.map((row, rIdx) => {
                      const cells = row
                        .split("|")
                        .slice(1, -1)
                        .map((c) => c.trim());
                      return (
                        <tr
                          key={rIdx}
                          className="hover:bg-white/[0.03] transition-colors even:bg-white/[0.01]"
                        >
                          {cells.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className={`p-3.5 sm:p-4 text-slate-300 leading-relaxed ${
                                cIdx === 0 ? "font-semibold text-white" : ""
                              }`}
                            >
                              {renderInlineContent(cell)}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            );
          }
        }

        // 7. Unordered List: - item or * item
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const listItems = trimmed
            .split("\n")
            .filter((l) => /^\s*[-*]\s/.test(l))
            .map((l) => l.replace(/^\s*[-*]\s*/, "").trim());

          return (
            <ul key={`ul-${blockIdx}`} className="space-y-3 my-4 pl-1">
              {listItems.map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-slate-300 text-sm sm:text-base">
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 mt-2.5 shrink-0 shadow-sm shadow-indigo-400/50" />
                  <div className="leading-relaxed flex-1">
                    {renderInlineContent(item)}
                  </div>
                </li>
              ))}
            </ul>
          );
        }

        // 8. Ordered List: 1. item
        if (/^\d+\.\s/.test(trimmed)) {
          const listItems = trimmed
            .split("\n")
            .filter((l) => /^\s*\d+\.\s/.test(l))
            .map((l) => l.replace(/^\s*\d+\.\s*/, "").trim());

          return (
            <ol key={`ol-${blockIdx}`} className="space-y-3.5 my-5 pl-1">
              {listItems.map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-slate-300 text-sm sm:text-base">
                  <span className="px-2 py-0.5 rounded-md bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-mono text-xs font-bold shrink-0 mt-0.5">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="leading-relaxed flex-1">
                    {renderInlineContent(item)}
                  </div>
                </li>
              ))}
            </ol>
          );
        }

        // 9. Standard Paragraph with inline formatting
        return (
          <p
            key={`p-${blockIdx}`}
            className="text-slate-300 leading-relaxed text-sm sm:text-base font-normal"
          >
            {renderInlineContent(trimmed)}
          </p>
        );
      })}
    </div>
  );
}
