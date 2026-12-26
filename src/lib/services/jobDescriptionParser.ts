/**
 * VEYRAI DETERMINISTIC JOB DESCRIPTION PARSER
 *
 * 100% Rule-Based, Zero AI, Zero LLM, Zero External APIs.
 * Deterministically parses unstructured, semi-structured, numbered, and Markdown
 * job descriptions into structured section blocks and metadata.
 */

export interface ParsedRawSection {
  header: string;
  normalizedHeader: string;
  lines: string[];
  rawText: string;
}

export interface ParsedJobDescription {
  // Direct key-values detected (e.g. "Company: Binocs", "Location: Bengaluru")
  metadata: Record<string, string>;
  // Sections detected (e.g. Responsibilities, Qualifications, Benefits, Custom)
  sections: ParsedRawSection[];
  // Found URLs
  urls: string[];
  // Found Emails
  emails: string[];
  // Raw lines
  rawLines: string[];
}

/**
 * Standard known heading patterns to categorize sections
 */
export const HEADING_SYNONYMS: Record<string, string[]> = {
  title: [
    "job title",
    "position",
    "role",
    "designation",
    "title",
    "job role",
    "position title",
    "opening",
    "profile",
  ],
  company: [
    "company",
    "company name",
    "organization",
    "organisation",
    "employer",
    "hiring company",
    "firm",
    "corporate",
  ],
  website: [
    "company website",
    "company website url",
    "official website",
    "company url",
    "website url",
    "website",
    "web",
    "url",
  ],
  category: [
    "category",
    "categories",
    "job category",
    "job categories",
    "job domain",
    "domain",
    "department",
    "field",
    "job function",
    "industry",
    "role category",
    "tracks",
  ],
  employmentType: [
    "employment type",
    "job type",
    "role type",
    "position type",
    "work schedule",
    "engagement type",
  ],
  graduationBatch: [
    "graduation batch",
    "target batch",
    "eligible batch",
    "eligible batches",
    "passout batch",
    "passing year",
    "graduation year",
    "class of",
    "batch",
  ],
  deadline: [
    "application deadline",
    "apply by",
    "last date",
    "closing date",
    "deadline",
    "valid through",
    "expires on",
  ],
  workMode: [
    "work mode",
    "work arrangement",
    "location type",
    "mode of work",
    "workplace type",
    "working mode",
    "work environment",
  ],
  experience: [
    "experience level",
    "experience required",
    "experience",
    "seniority",
    "years of experience",
    "experience range",
    "eligible candidates",
    "eligibility level",
  ],
  location: [
    "location",
    "job location",
    "office location",
    "work location",
    "locations",
    "city",
    "place of posting",
    "base location",
  ],
  salary: [
    "salary",
    "salary / stipend",
    "salary range",
    "stipend",
    "compensation",
    "ctc",
    "package",
    "pay range",
    "remuneration",
    "allowance",
    "pay",
  ],
  applicationUrl: [
    "official application url",
    "application url",
    "apply link",
    "official application link",
    "application link",
    "apply url",
    "job link",
    "careers link",
    "portal link",
  ],
  applicationEmail: [
    "application email",
    "apply via email",
    "send resume to",
    "send cv to",
    "contact email",
    "hiring email",
    "hr email",
    "email to apply",
  ],
  aboutRole: [
    "about the role",
    "about role",
    "job overview",
    "position overview",
    "description",
    "job description",
    "role summary",
    "role overview",
    "summary",
    "introduction",
    "about us",
    "about company",
    "company overview",
  ],
  responsibilities: [
    "key responsibilities",
    "responsibilities",
    "what you'll do",
    "what you will do",
    "roles and responsibilities",
    "duties",
    "day-to-day",
    "what you will be doing",
    "your mission",
    "the role entails",
    "scope of work",
  ],
  qualifications: [
    "eligibility & required qualifications",
    "eligibility and required qualifications",
    "eligibility",
    "required qualifications",
    "qualifications",
    "requirements",
    "basic qualifications",
    "minimum qualifications",
    "who you are",
    "educational requirements",
    "education requirement",
    "eligibility criteria",
  ],
  skills: [
    "required technical skills & tools",
    "required technical skills and tools",
    "required technical skills",
    "technical skills",
    "skills required",
    "tech stack",
    "skills",
    "key skills",
    "tools and technologies",
    "tools & technologies",
    "technologies",
    "must have skills",
  ],
  preferredQualifications: [
    "preferred qualifications",
    "preferred skills",
    "nice to have",
    "bonus points",
    "good to have",
    "desired skills",
    "plus points",
    "additional qualifications",
  ],
  benefits: [
    "benefits & perks",
    "benefits and perks",
    "benefits",
    "perks",
    "what we offer",
    "perks and benefits",
    "why join us",
    "compensation & benefits",
    "our perks",
  ],
  duration: [
    "internship duration",
    "duration",
    "period",
    "internship period",
    "training period",
    "contract duration",
  ],
  referral: [
    "referral",
    "referral information",
    "referral note",
    "employee referral",
    "referral opportunity",
    "internal referral",
  ],
};

/**
 * Clean raw Markdown artifacts (code blocks, bold asterisks, backticks)
 */
export function cleanMarkdownText(text: string): string {
  if (!text) return "";
  return text
    // Remove code block markers
    .replace(/^```[a-z0-9_-]*\r?\n?/gim, "")
    .replace(/\r?\n?```$/gm, "")
    .replace(/```/g, "")
    // Remove bold and italic markers: **bold**, *italic*, __bold__, _italic_
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    // Remove inline code ticks: `code` -> code
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

/**
 * Clean and normalize a heading line
 */
export function normalizeHeading(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[\s#*•\-_>~`]+/, "") // Remove leading Markdown symbols & bullets
    .replace(/^(\d+[\.\)\-:]|\([a-z0-9]+\))\s*/i, "") // Remove numbers like "1.", "1)", "10 -"
    .replace(/[:\-–—\s#*~`]+$/, "") // Remove trailing colons, hyphens, formatting
    .replace(/[^\w\s/&'-]/g, " ") // Remove irregular characters/emojis
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Classify a normalized heading into a recognized category key.
 * Prioritizes exact matches, then longest specific phrase matches.
 */
export function classifyHeading(normalized: string): string {
  const norm = normalized.toLowerCase().trim();
  if (!norm) return "custom";

  // 1. Exact match pass
  for (const [key, synonyms] of Object.entries(HEADING_SYNONYMS)) {
    for (const syn of synonyms) {
      if (norm === syn) {
        return key;
      }
    }
  }

  // 2. Longest phrase match pass (specific phrases beat short single words like "url" or "company")
  const allSynonyms: Array<{ key: string; syn: string }> = [];
  for (const [key, synonyms] of Object.entries(HEADING_SYNONYMS)) {
    for (const syn of synonyms) {
      allSynonyms.push({ key, syn });
    }
  }
  allSynonyms.sort((a, b) => b.syn.length - a.syn.length);

  for (const { key, syn } of allSynonyms) {
    if (norm === syn) return key;
    // Only prefix/suffix match if the phrase is a concise heading (max 5 words, <= 40 chars)
    if (norm.split(/\s+/).length <= 5 && norm.length <= 40) {
      if (norm.startsWith(syn + " ") || norm.startsWith(syn + ":") || norm.startsWith(syn + " -")) {
        return key;
      }
      if (norm.endsWith(" " + syn) && norm.split(/\s+/).length <= 3) {
        return key;
      }
    }
  }

  // 3. Fallback targeted regex checks (ONLY for short headings)
  if (norm.split(/\s+/).length <= 5 && norm.length <= 45) {
    if (/^responsibilit/i.test(norm) || /what you'll do/i.test(norm)) return "responsibilities";
    if (/^qualification/i.test(norm) || /^requirement/i.test(norm) || /^eligib/i.test(norm)) return "qualifications";
    if (/technical skill/i.test(norm) || /tech stack/i.test(norm) || /^skills/i.test(norm)) return "skills";
    if (/preferred/i.test(norm) || /nice to have/i.test(norm) || /good to have/i.test(norm)) return "preferredQualifications";
    if (/benefit/i.test(norm) || /perk/i.test(norm) || /what we offer/i.test(norm)) return "benefits";
    if (/about the role/i.test(norm) || /job overview/i.test(norm) || /about us/i.test(norm)) return "aboutRole";
    if (/^duration/i.test(norm) || /internship duration/i.test(norm)) return "duration";
    if (/salary/i.test(norm) || /stipend/i.test(norm) || /compensation/i.test(norm)) return "salary";
    if (/apply/i.test(norm) && /url|link/i.test(norm)) return "applicationUrl";
    if (/apply/i.test(norm) && /email/i.test(norm)) return "applicationEmail";
  }

  return "custom";
}

/**
 * Check if a line is likely a heading
 */
export function isHeadingLine(line: string, nextLine?: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;

  // Never classify code block fences as headings
  if (/^```/.test(trimmed)) return false;

  // Markdown headers: # Heading, ## Heading, ### Heading
  if (/^#{1,4}\s+\S+/.test(trimmed)) return true;

  // Numbered headers: "1. Job Title:", "12. Benefits & Perks", "1) Role: Engineer"
  if (/^\d{1,2}[\.\)\-:]\s+[A-Za-z]/.test(trimmed)) {
    const afterNum = trimmed.replace(/^\d{1,2}[\.\)\-:]\s*/, "").trim();
    const hasColon = afterNum.includes(":");
    const headerPart = hasColon ? afterNum.split(":")[0].trim() : afterNum;

    // A numbered header MUST have a colon OR be very short (<= 4 words, <= 30 chars) and be a known heading
    if (hasColon && headerPart.length <= 40 && headerPart.split(/\s+/).length <= 6) {
      const norm = normalizeHeading(headerPart);
      if (classifyHeading(norm) !== "custom" || /^[A-Z]/.test(headerPart)) {
        return true;
      }
    } else if (!hasColon && headerPart.length <= 30 && headerPart.split(/\s+/).length <= 4) {
      const norm = normalizeHeading(headerPart);
      if (classifyHeading(norm) !== "custom") {
        return true;
      }
    }
    return false;
  }

  // Bold headings: **Responsibilities:** or **Key Skills**
  if (/^\*\*[^*]+\*\*[:]?$/.test(trimmed)) return true;

  // Key-value headers with colon: "Job Title: Senior Software Engineer" or "**Job Title:** Senior"
  if (trimmed.includes(":")) {
    const colonIdx = trimmed.indexOf(":");
    const beforeColon = trimmed
      .slice(0, colonIdx)
      .replace(/^[\s#*•\-_>~`]+/, "")
      .replace(/[*~`]+$/, "")
      .trim();
    if (beforeColon.length >= 2 && beforeColon.length <= 50 && beforeColon.split(/\s+/).length <= 6) {
      const isKnown = classifyHeading(normalizeHeading(beforeColon)) !== "custom";
      if (isKnown) return true;
    }
  }

  // Underlined headers with === or --- on nextLine
  if (nextLine && /^(=+|-{3,})$/.test(nextLine.trim())) return true;

  // Capitalized standalone short lines ending with colon: "Requirements:"
  if (/^[A-Za-z0-9\s/&'-]{3,50}:$/.test(trimmed)) {
    if (trimmed.split(/\s+/).length <= 6) return true;
  }

  // Known heading phrases on their own line under 45 chars and <= 5 words
  const norm = normalizeHeading(trimmed);
  if (trimmed.length <= 45 && trimmed.split(/\s+/).length <= 5 && classifyHeading(norm) !== "custom") {
    // Avoid classifying list items as headings
    if (!/^[-*•]/.test(trimmed)) return true;
  }

  return false;
}

/**
 * Extract clean bullet point or text item from a line
 */
export function cleanListItem(line: string): string {
  const strippedBullet = line
    .replace(/^[\s-*•·✓✔►▪▫–—]+/, "") // Remove bullet characters
    .replace(/^(\d+[\.\)\-:]|\([a-z0-9]+\))\s*/i, "") // Remove numbered bullets
    .trim();
  return cleanMarkdownText(strippedBullet);
}

/**
 * Check if a line is a bullet/list item
 */
export function isListItem(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  return (
    /^[-*•·✓✔►▪▫–—]\s+/.test(trimmed) ||
    /^\d+[\.\)\-]\s+/.test(trimmed) ||
    /^\([a-z0-9]+\)\s+/i.test(trimmed)
  );
}

/**
 * Extract all URLs from a text block
 */
export function extractUrls(text: string): string[] {
  const urlRegex = /(https?:\/\/[^\s<>"'{}|\\^`[\]]+)/gi;
  const matches = text.match(urlRegex) || [];
  return Array.from(new Set(matches.map((u) => u.replace(/[.,;:)\]]+$/, ""))));
}

/**
 * Extract all emails from a text block
 */
export function extractEmails(text: string): string[] {
  const emailRegex = /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const matches = text.match(emailRegex) || [];
  return Array.from(new Set(matches.map((e) => e.toLowerCase())));
}

/**
 * Main parser entry point
 */
export function parseJobDescription(rawInput: string): ParsedJobDescription {
  if (!rawInput || !rawInput.trim()) {
    return {
      metadata: {},
      sections: [],
      urls: [],
      emails: [],
      rawLines: [],
    };
  }

  const rawLines = rawInput.split(/\r?\n/);
  const metadata: Record<string, string> = {};
  const sections: ParsedRawSection[] = [];
  const urls = extractUrls(rawInput);
  const emails = extractEmails(rawInput);

  let currentSection: ParsedRawSection | null = null;
  let inCodeBlock = false;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i];
    const trimmed = line.trim();
    const nextLine = rawLines[i + 1];

    if (!trimmed) {
      if (currentSection && currentSection.lines.length > 0) {
        // preserve blank line inside section
        currentSection.lines.push("");
      }
      continue;
    }

    // Skip Markdown underline decorative rows (=== or ---)
    if (/^(=+|-{3,})$/.test(trimmed) && currentSection) {
      continue;
    }

    // Handle Markdown code block fences (``` or ```text or ```json)
    if (/^```[a-z0-9_-]*$/i.test(trimmed)) {
      inCodeBlock = !inCodeBlock;
      continue; // Skip code fence marker so it never pollutes the content!
    }

    if (inCodeBlock) {
      // Lines inside code block belong to current section, never treated as heading
      if (currentSection) {
        const cleaned = cleanMarkdownText(line);
        if (cleaned.length > 0) {
          currentSection.lines.push(cleaned);
        }
      }
      continue;
    }

const METADATA_CLASSIFICATION_KEYS = new Set([
  "title",
  "company",
  "website",
  "category",
  "workMode",
  "experience",
  "employmentType",
  "graduationBatch",
  "location",
  "salary",
  "applicationUrl",
  "applicationEmail",
  "duration",
  "deadline",
  "referral",
]);

    // Check if this line is an inline key-value pair, e.g. "Job Title: Software Engineer" or "Category | AI/ML Jobs"
    const cleanKvLine = trimmed
      .replace(/^\|+/, "")
      .replace(/\|+$/, "")
      .replace(/^(?:\d+[\.\)\-:]|\([a-z0-9]+\))\s*/i, "")
      .replace(/\*\*/g, "")
      .trim();
    const inlineKvMatch =
      cleanKvLine.match(/^([A-Za-z0-9\s/&'-]{2,48}):\s*(.+)$/) ||
      cleanKvLine.match(/^([A-Za-z0-9\s/&'-]{2,40})\s*\|\s*(.+)$/);
    if (inlineKvMatch) {
      const keyCandidate = normalizeHeading(inlineKvMatch[1]);
      const valueCandidate = inlineKvMatch[2].trim();
      const classifiedKey = classifyHeading(keyCandidate);

      // Record recognized single-line metadata fields (including category, employmentType, batch, deadline)
      if (classifiedKey !== "custom" && METADATA_CLASSIFICATION_KEYS.has(classifiedKey)) {
        if (classifiedKey === "category") {
          metadata.category = metadata.category
            ? `${metadata.category}, ${valueCandidate}`
            : valueCandidate;
        } else if (!metadata[classifiedKey] || metadata[classifiedKey].length < valueCandidate.length) {
          metadata[classifiedKey] = valueCandidate;
        }
      }
    }

    // Check for Section Heading
    if (isHeadingLine(line, nextLine)) {
      // Clean header
      let headerText = trimmed;
      let inlineValue = "";

      // If heading contains inline colon with content: "Key Responsibilities: Develop features" or "Application URL: https://..."
      const colonIndex = trimmed.indexOf(":");
      if (colonIndex > 0) {
        const potentialKey = trimmed
          .slice(0, colonIndex)
          .replace(/^[\s#*•\-_>~`]+/, "")
          .replace(/[*~`]+$/, "")
          .trim();
        const potentialVal = trimmed
          .slice(colonIndex + 1)
          .replace(/^[\s*~`]+/, "")
          .replace(/[*~`]+$/, "")
          .trim();
        const classified = classifyHeading(normalizeHeading(potentialKey));

        if (classified !== "custom") {
          headerText = potentialKey;
          inlineValue = potentialVal;
          if (METADATA_CLASSIFICATION_KEYS.has(classified) && potentialVal) {
            if (classified === "category") {
              if (!metadata.category || !metadata.category.includes(potentialVal)) {
                metadata.category = metadata.category ? `${metadata.category}, ${potentialVal}` : potentialVal;
              }
            } else if (!metadata[classified] || metadata[classified].length < potentialVal.length) {
              metadata[classified] = potentialVal;
            }
          }
        }
      }

      const normalized = normalizeHeading(headerText);

      // Save previous section if exists
      if (currentSection) {
        currentSection.rawText = currentSection.lines.join("\n").trim();
        if (classifyHeading(currentSection.normalizedHeader) === "category" && currentSection.lines.length > 0) {
          const combinedCats = currentSection.lines.join("\n").trim();
          metadata.category =
            metadata.category && !metadata.category.includes(combinedCats)
              ? `${metadata.category}\n${combinedCats}`
              : metadata.category || combinedCats;
        }
        sections.push(currentSection);
      }

      currentSection = {
        header: headerText.replace(/^[\s#*•\-_>~`]+/, "").replace(/[*~`]+$/, "").trim(),
        normalizedHeader: normalized,
        lines: inlineValue ? [inlineValue] : [],
        rawText: inlineValue || "",
      };
      continue;
    }

    // Add content line to current active section or unassigned
    if (currentSection) {
      const cleaned = cleanMarkdownText(trimmed);
      if (cleaned.length > 0) {
        currentSection.lines.push(cleaned);
      }
    } else {
      // First section before any heading: treat as "aboutRole" or preamble
      currentSection = {
        header: "About the Role",
        normalizedHeader: "about the role",
        lines: [trimmed],
        rawText: trimmed,
      };
    }
  }

  // Push final section
  if (currentSection && currentSection.lines.length > 0) {
    currentSection.rawText = currentSection.lines.join("\n").trim();
    if (classifyHeading(currentSection.normalizedHeader) === "category") {
      const combinedCats = currentSection.lines.join("\n").trim();
      metadata.category =
        metadata.category && !metadata.category.includes(combinedCats)
          ? `${metadata.category}\n${combinedCats}`
          : metadata.category || combinedCats;
    }
    sections.push(currentSection);
  }

  return {
    metadata,
    sections,
    urls,
    emails,
    rawLines,
  };
}
