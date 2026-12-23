/**
 * Stage B — Intelligent Text Reconstruction Engine (Browser & Cloudflare Edge safe)
 *
 * Repairs recoverable PDF & OCR extraction artifacts without mangling legitimate prose
 * or technical tokens (`C++`, `C#`, `.NET`, `Node.js`, `CI/CD`, `AI/ML`, `GPT-4.1`):
 *  - Unicode NFKC normalization + typographic ligatures (fi, fl, ffi, ffl, ff)
 *  - Excessive inter-character spacing (`C l o u d   C o u n s e l a g e` -> `Cloud Counselage`)
 *  - Hyphenated soft line-break repair
 *  - Multi-page repeated header/footer & `Page X of Y` noise removal
 *  - Line ending & whitespace cleanup
 */

export interface TextReconstructionInput {
  rawText?: string;
  pageTexts?: string[];
}

export interface TextReconstructionResult {
  text: string;
  pageTexts: string[];
  recoveryApplied: string[];
  spacedCharArtifactRepaired: boolean;
}

const KNOWN_DOTTED_TECH_SUFFIX_RE = /^(?:net|js|ts|jsx|tsx|mjs|cjs|py|go|io|ai|dev|org|com|edu|in|co|uk|gov|mil|app|cloud|db|sql|xml|json|yaml|yml|md|pdf|docx|txt|csv|env|css|scss|html)$/i;

const VALID_SHORT_WORDS = new Set([
  "a", "i", "am", "an", "as", "at", "be", "by", "do", "go", "he", "hi", "if", "in", "is", "it",
  "me", "my", "no", "of", "oh", "ok", "on", "or", "ox", "so", "to", "up", "us", "we",
  "act", "add", "age", "ago", "aid", "aim", "air", "all", "and", "any", "app", "apt", "arc",
  "are", "arm", "art", "ask", "ate", "bad", "bag", "ban", "bar", "bat", "bay", "bed", "bet",
  "bid", "big", "bin", "bio", "bit", "bot", "box", "boy", "bug", "bus", "but", "buy", "can",
  "cap", "car", "cat", "cpu", "cup", "cut", "day", "dev", "did", "die", "dig", "dim", "doc",
  "dog", "dot", "dry", "due", "dug", "ear", "eat", "eco", "egg", "end", "era", "err", "eve",
  "eye", "fan", "far", "fat", "fed", "fee", "few", "fit", "fix", "fly", "for", "fun", "gap",
  "gas", "gen", "get", "gig", "god", "got", "gun", "gut", "guy", "had", "has", "hat", "her",
  "hex", "hid", "him", "his", "hit", "hot", "how", "hub", "hug", "ice", "ill", "ink", "ion",
  "its", "jam", "jar", "jaw", "jet", "job", "jog", "joy", "key", "kid", "kit", "lab", "lag",
  "lap", "law", "lay", "led", "leg", "let", "lid", "lie", "lip", "lit", "log", "lot", "low",
  "mad", "man", "map", "mat", "max", "may", "men", "met", "mid", "min", "mix", "mob", "mod",
  "mom", "mud", "mug", "net", "new", "nod", "nor", "not", "now", "nut", "odd", "off", "oil",
  "old", "one", "ops", "opt", "our", "out", "owe", "own", "pad", "pan", "par", "pay", "pen",
  "per", "pet", "pic", "pie", "pin", "pit", "pod", "pop", "pot", "pro", "pub", "put", "rag",
  "ram", "ran", "rap", "rat", "raw", "red", "rep", "rib", "rid", "rig", "rim", "rob", "rod",
  "row", "rub", "rug", "run", "sad", "sat", "saw", "say", "sdk", "sea", "see", "set", "she",
  "shy", "sin", "sip", "sir", "sit", "six", "ski", "sky", "son", "sow", "spa", "spy", "sql",
  "sub", "sum", "sun", "tab", "tag", "tap", "tar", "tax", "tea", "ten", "the", "tie", "tin",
  "tip", "toe", "ton", "too", "top", "tow", "toy", "try", "two", "ups", "urn", "use", "van",
  "vet", "via", "war", "was", "wax", "way", "web", "wed", "wet", "who", "why", "win", "wit",
  "won", "yes", "yet", "you", "zip", "zoo",
  // Tech abbreviations that must remain separate
  "ai", "api", "aws", "ci", "cd", "cli", "cnn", "css", "csv", "db", "dl", "dom", "eda",
  "etl", "gcp", "git", "gpu", "gui", "http", "iaas", "ide", "io", "ios", "ip", "js", "json",
  "jvm", "k8s", "kpi", "llm", "ml", "mvp", "nat", "nlp", "npm", "ocr", "oop", "orm", "os",
  "paas", "pdf", "py", "qa", "rb", "rest", "rnn", "rpc", "rs", "saas", "sh", "sre", "ssh",
  "ssl", "sso", "tcp", "tf", "tls", "ts", "ui", "url", "ux", "vpc", "xml", "yaml",
]);

/**
 * Stage B2 — Repairs PDF optical kerning subword splits like "m em bers" -> "members"
 * and "subm itted" -> "submitted" where pieces are orphaned non-words.
 * Never merges valid standalone English words or tech acronyms.
 */
export function repairSplitSubwordTokens(text: string): { text: string; repaired: boolean } {
  if (!text) return { text: "", repaired: false };
  let repairedAny = false;

  const fixedLines = text.split("\n").map((line) => {
    const tokens = line.split(" ").filter((t) => t.length > 0);
    if (tokens.length < 2) return line;

    const out: string[] = [];
    let i = 0;
    while (i < tokens.length) {
      const stripPunct = (tok: string) => {
        const m = tok.match(/^([A-Za-z]+)([.,;:!?)]*)$/);
        return m ? { word: m[1], trail: m[2] } : null;
      };

      const p1 = stripPunct(tokens[i]);
      if (
        p1 &&
        !p1.trail &&
        p1.word.length >= 1 &&
        p1.word.length <= 4 &&
        /^[a-z]+$/.test(p1.word) &&
        !VALID_SHORT_WORDS.has(p1.word.toLowerCase())
      ) {
        // Greedily merge 1..3 adjacent orphaned lowercase subword fragments (e.g. "m" + "em" + "bers,")
        let combinedWord = p1.word;
        let trail = "";
        let j = i + 1;
        let mergedCount = 1;
        while (j < tokens.length && mergedCount < 4) {
          const pj = stripPunct(tokens[j]);
          if (
            !pj ||
            pj.word.length > 5 ||
            !/^[a-z]+$/.test(pj.word) ||
            (VALID_SHORT_WORDS.has(pj.word.toLowerCase()) && j > i + 1)
          ) {
            break;
          }
          // Stop before merging a clear valid standalone word at j if we already merged 2 parts
          if (mergedCount >= 2 && VALID_SHORT_WORDS.has(pj.word.toLowerCase())) {
            break;
          }
          combinedWord += pj.word;
          trail = pj.trail;
          mergedCount++;
          j++;
          if (trail) break;
        }

        if (
          mergedCount >= 2 &&
          combinedWord.length >= 4 &&
          /[aeiouy]/i.test(combinedWord)
        ) {
          out.push(combinedWord + trail);
          repairedAny = true;
          i = j;
          continue;
        }
      }

      // Also check case where p1 is valid-looking prefix like "P" + "vt." or "subm" + "itted" (even capitalized p1 like "Mem" + "bers")
      const p2 = i + 1 < tokens.length ? stripPunct(tokens[i + 1]) : null;
      if (
        p1 &&
        p2 &&
        !p1.trail &&
        p1.word.length >= 1 &&
        p1.word.length <= 5 &&
        p2.word.length >= 2 &&
        p2.word.length <= 5 &&
        /^[A-Z]?[a-z]*$/.test(p1.word) &&
        /^[a-z]+$/.test(p2.word) &&
        !VALID_SHORT_WORDS.has(p1.word.toLowerCase()) &&
        !VALID_SHORT_WORDS.has(p2.word.toLowerCase()) &&
        /[aeiouy]/i.test(p1.word + p2.word)
      ) {
        out.push(p1.word + p2.word + p2.trail);
        repairedAny = true;
        i += 2;
        continue;
      }

      out.push(tokens[i]);
      i++;
    }
    return out.join(" ");
  });

  return { text: fixedLines.join("\n"), repaired: repairedAny };
}

export function normalizeUnicodeAndLigatures(raw: string): string {
  if (!raw) return "";
  return raw
    .normalize("NFKC")
    .replace(/\uFB00/g, "ff")
    .replace(/\uFB01/g, "fi")
    .replace(/\uFB02/g, "fl")
    .replace(/\uFB03/g, "ffi")
    .replace(/\uFB04/g, "ffl")
    .replace(/\uFB05/g, "st")
    .replace(/\uFB06/g, "st")
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}

function coalesceSingleCharSegments(rawLine: string): { line: string; repaired: boolean } {
  const trimmed = rawLine.trim();
  if (!trimmed) return { line: "", repaired: false };

  // Check if the line exhibits spaced-character runs
  const singleSpaceTokens = trimmed.split(/ +/).filter(Boolean);
  if (singleSpaceTokens.length < 5) {
    return { line: rawLine.replace(/ {2,}/g, " ").trim(), repaired: false };
  }

  let singleCharCount = 0;
  let longestSingleRun = 0;
  let curRun = 0;
  for (const tok of singleSpaceTokens) {
    const clean = tok.replace(/^[•*-]+/, "");
    if (clean.length === 1 && /[A-Za-z0-9.,:;!?/()&+-]/.test(clean)) {
      singleCharCount++;
      curRun++;
      if (curRun > longestSingleRun) longestSingleRun = curRun;
    } else {
      curRun = 0;
    }
  }

  const singleRatio = singleCharCount / singleSpaceTokens.length;
  // Require strong evidence (>= 3 consecutive 1-char glyphs AND >= 55% 1-char tokens)
  // so valid sentences like "I built a C++ API" are never modified.
  if (longestSingleRun < 3 || singleRatio < 0.55) {
    return { line: rawLine.replace(/ {2,}/g, " ").trim(), repaired: false };
  }

  // Prefer word boundaries already preserved as 2+ spaces or tabs
  if (/ {2,}|\t/.test(trimmed)) {
    const groups = trimmed.split(/ {2,}|\t+/);
    const rebuilt = groups
      .map((g) => {
        const sub = g.trim().split(" ").filter(Boolean);
        const subSingle = sub.filter((t) => t.length === 1).length;
        if (sub.length >= 2 && subSingle / sub.length >= 0.65) {
          return sub.join("");
        }
        return g.trim();
      })
      .filter(Boolean)
      .join(" ");
    return { line: rebuilt, repaired: true };
  }

  // Single-space-only fallback: if a run exceeds ~18 contiguous all-lowercase letters
  // (meaning word spaces AND letter gaps were indistinguishable single spaces), only join
  // when CamelCase/TitleCase breaks exist rather than swallowing entire sentences into one 40-char word.
  if (singleSpaceTokens.length > 18 && singleRatio > 0.75) {
    const joinedAll = singleSpaceTokens.join("");
    if (!/[a-z][A-Z]/.test(joinedAll) && /^[a-z.,:;!?'-]+$/i.test(joinedAll)) {
      return { line: rawLine.replace(/ {2,}/g, " ").trim(), repaired: false };
    }
  }

  const outWords: string[] = [];
  let idx = 0;
  while (idx < singleSpaceTokens.length) {
    if (singleSpaceTokens[idx].length === 1) {
      let end = idx;
      while (end < singleSpaceTokens.length && singleSpaceTokens[end].length === 1) {
        end++;
      }
      const runLen = end - idx;
      if (runLen >= 3) {
        let joined = singleSpaceTokens.slice(idx, end).join("");
        // Insert spaces before CamelCase boundaries ONLY inside newly joined multi-word runs
        if (runLen >= 6) {
          joined = joined
            .replace(/([a-z])([A-Z])/g, "$1 $2")
            .replace(/([A-Z]{2,})([A-Z][a-z])/g, "$1 $2")
            .replace(/([.,;!?])([A-Za-z])/g, (m, p1, p2, offset, fullStr) => {
              if (p1 === ".") {
                const tail = fullStr.slice(offset + 1).match(/^([A-Za-z]+)/)?.[1] || "";
                if (KNOWN_DOTTED_TECH_SUFFIX_RE.test(tail)) return m;
              }
              return `${p1} ${p2}`;
            });
        }
        outWords.push(joined);
        idx = end;
        continue;
      }
    }
    outWords.push(singleSpaceTokens[idx]);
    idx++;
  }

  return { line: outWords.join(" ").replace(/ {2,}/g, " ").trim(), repaired: true };
}

export function repairExcessiveCharacterSpacing(text: string): {
  text: string;
  repaired: boolean;
} {
  let repairedAny = false;
  const lines = text.split("\n");
  const rebuilt = lines.map((line) => {
    const res = coalesceSingleCharSegments(line);
    if (res.repaired) repairedAny = true;
    return res.line;
  });
  return {
    text: rebuilt.join("\n"),
    repaired: repairedAny,
  };
}

export function repairHyphenatedLineBreaks(text: string): {
  text: string;
  repaired: boolean;
} {
  let repaired = false;
  // Join lowercase word wraps split by line break hyphen, preserve Compound-Proper / CI-CD
  const out = text.replace(/([A-Za-z][a-z]+)-\s*\n\s*([a-z]{2,})/g, (_, a, b) => {
    repaired = true;
    return `${a}${b}`;
  });
  return { text: out, repaired };
}

function normalizeBoilerplateLine(line: string): string {
  return line
    .trim()
    .toLowerCase()
    .replace(/\bpage\s+\d+\s*(?:of\s*\d+)?\b/g, "page_x")
    .replace(/\b\d+\b/g, "#")
    .replace(/\s+/g, " ");
}

export function deduplicateRepeatedHeadersFooters(pages: string[]): {
  pageTexts: string[];
  removedCount: number;
} {
  if (!pages || pages.length < 3) {
    return { pageTexts: pages || [], removedCount: 0 };
  }

  const freq = new Map<string, number>();
  const pageLines = pages.map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean));

  for (const lines of pageLines) {
    const candidates = new Set<string>();
    for (const l of lines.slice(0, 2)) {
      if (l.length >= 4 && l.length <= 120) candidates.add(normalizeBoilerplateLine(l));
    }
    for (const l of lines.slice(-2)) {
      if (l.length >= 4 && l.length <= 120) candidates.add(normalizeBoilerplateLine(l));
    }
    for (const c of candidates) {
      freq.set(c, (freq.get(c) || 0) + 1);
    }
  }

  const minPages = Math.max(3, Math.ceil(pages.length * 0.6));
  const repeatedSet = new Set<string>();
  for (const [key, count] of freq.entries()) {
    if (count >= minPages) repeatedSet.add(key);
  }
  if (repeatedSet.size === 0) {
    return { pageTexts: pages, removedCount: 0 };
  }

  let removedCount = 0;
  const seenFirst = new Set<string>();

  const cleanedPages = pageLines.map((lines) => {
    const kept: string[] = [];
    lines.forEach((l, idx) => {
      const isEdge = idx < 2 || idx >= lines.length - 2;
      const norm = normalizeBoilerplateLine(l);
      const isPageNum = /^(?:page\s*\d+(?:\s*(?:of|\/)\s*\d+)?|\d+\s*\/\s*\d+)$/i.test(l);
      if (isEdge && (isPageNum || repeatedSet.has(norm))) {
        if (!isPageNum && !seenFirst.has(norm)) {
          seenFirst.add(norm);
          kept.push(l);
        } else {
          removedCount++;
        }
        return;
      }
      kept.push(l);
    });
    return kept.join("\n");
  });

  return { pageTexts: cleanedPages, removedCount };
}

export function reconstructExtractedText(
  input: TextReconstructionInput
): TextReconstructionResult {
  const recoveryApplied: string[] = [];
  let spacedCharArtifactRepaired = false;

  const rawPages =
    Array.isArray(input.pageTexts) && input.pageTexts.length > 0
      ? input.pageTexts
      : [input.rawText || ""];

  const processedPages: string[] = [];
  for (const rawPage of rawPages) {
    const unicodeFixed = normalizeUnicodeAndLigatures(rawPage);
    if (unicodeFixed !== rawPage) {
      if (!recoveryApplied.includes("UNICODE_LIGATURE_NORMALIZATION")) {
        recoveryApplied.push("UNICODE_LIGATURE_NORMALIZATION");
      }
    }
    const spacingFixed = repairExcessiveCharacterSpacing(unicodeFixed);
    if (spacingFixed.repaired) {
      spacedCharArtifactRepaired = true;
      if (!recoveryApplied.includes("CHARACTER_SPACING_RECONSTRUCTION")) {
        recoveryApplied.push("CHARACTER_SPACING_RECONSTRUCTION");
      }
    }
    const hyphenFixed = repairHyphenatedLineBreaks(spacingFixed.text);
    if (hyphenFixed.repaired && !recoveryApplied.includes("HYPHEN_LINEBREAK_REPAIR")) {
      recoveryApplied.push("HYPHEN_LINEBREAK_REPAIR");
    }
    const subwordFixed = repairSplitSubwordTokens(hyphenFixed.text);
    if (subwordFixed.repaired && !recoveryApplied.includes("KERNING_SUBWORD_REPAIR")) {
      recoveryApplied.push("KERNING_SUBWORD_REPAIR");
    }
    processedPages.push(
      subwordFixed.text
        .replace(/[^\S\n]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    );
  }

  const deduped = deduplicateRepeatedHeadersFooters(processedPages);
  if (deduped.removedCount > 0) {
    recoveryApplied.push("HEADER_FOOTER_DEDUP");
  }

  const combined = deduped.pageTexts.filter(Boolean).join("\n\n").trim();

  return {
    text: combined,
    pageTexts: deduped.pageTexts,
    recoveryApplied,
    spacedCharArtifactRepaired,
  };
}
