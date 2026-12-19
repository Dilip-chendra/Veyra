/**
 * Browser- & Edge-safe pure JS resume section extractor (Layer A).
 * Intentionally zero Node.js built-in imports (`node:zlib`, `fs`, etc.) so both
 * Next.js Client Components and Cloudflare Workers can bundle it cleanly.
 */

import {
  normalizeResumeTextForMatching,
  resolveExplicitSkillsFromText,
} from "./taxonomyRegistry.ts";

export interface StructuredResumeSectionBuckets {
  summary: string | null;
  education: string[];
  workExperience: string[];
  internships: string[];
  projects: string[];
  certifications: string[];
  achievements: string[];
  publications: string[];
  leadership: string[];
  brokenOrDuplicateLinks: string[];
}

export interface ParsedResumeSections {
  candidateName: string | null;
  email: string | null;
  phone: string | null;
  links: string[];
  skills: string[];
  skillCategories: Record<string, string[]>;
  claims: string[];
  metrics: string[];
  sectionHeadings: string[];
  detectedSectionKeys: string[];
  bulletLines: string[];
  weakBullets: string[];
  strongBullets: string[];
  wordCount: number;
  lineCount: number;
  experienceCount: number;
  projectCount: number;
  educationCount: number;
  structuredSections: StructuredResumeSectionBuckets;
  normalizedText: string;
}

const CANONICAL_HEADING_MAP: Array<{ key: string; patterns: string[] }> = [
  { key: "summary", patterns: ["summary", "professional summary", "profile", "about", "objective", "career summary"] },
  { key: "experience", patterns: ["experience", "work experience", "professional experience", "employment", "employment history", "career history"] },
  { key: "internships", patterns: ["internship", "internships", "industrial training"] },
  { key: "projects", patterns: ["projects", "key projects", "academic projects", "personal projects", "selected projects"] },
  { key: "skills", patterns: ["skills", "technical skills", "core competencies", "technologies", "tech stack", "tools"] },
  { key: "education", patterns: ["education", "academic background", "qualifications", "academics"] },
  { key: "certifications", patterns: ["certifications", "certificates", "licenses", "courses"] },
  { key: "achievements", patterns: ["achievements", "honors", "awards", "accomplishments"] },
  { key: "publications", patterns: ["publications", "research", "papers", "patents"] },
  { key: "leadership", patterns: ["leadership", "extracurricular", "volunteering", "activities", "positions of responsibility"] },
];

const WEAK_STARTERS = [
  "worked on",
  "helped with",
  "responsible for",
  "assisted in",
  "assisted with",
  "participated in",
  "involved in",
  "did ",
  "handled ",
  "made ",
];

const STRONG_VERBS = [
  "architected",
  "built",
  "designed",
  "engineered",
  "implemented",
  "launched",
  "led",
  "migrated",
  "optimized",
  "reduced",
  "scaled",
  "automated",
  "delivered",
  "accelerated",
  "spearheaded",
  "improved",
  "resolved",
  "deployed",
  "orchestrated",
  "evaluated",
  "integrated",
];

function classifySectionHeading(line: string): string | null {
  const cleaned = line
    .toLowerCase()
    .replace(/^[^a-z]+|[^a-z\s&/]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned.length > 48 || cleaned.split(/\s+/).length > 5) return null;
  for (const entry of CANONICAL_HEADING_MAP) {
    if (entry.patterns.some((p) => cleaned === p || cleaned.startsWith(`${p} `))) {
      return entry.key;
    }
  }
  return null;
}

export function extractStructuredSections(sanitizedText: string): ParsedResumeSections {
  const normalizedText = normalizeResumeTextForMatching(sanitizedText);
  const lines = normalizedText
    .split(/\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = normalizedText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = normalizedText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4}/);

  const rawLinks =
    normalizedText.match(
      /https?:\/\/[^\s)<>]+|(?:github\.com|linkedin\.com|huggingface\.co|leetcode\.com|kaggle\.com)\/[^\s)<>]+/gi
    ) || [];
  const seenNormalizedLinks = new Set<string>();
  const linkMatches: string[] = [];
  const brokenOrDuplicateLinks: string[] = [];

  for (const raw of rawLinks.slice(0, 16)) {
    const trimmedUrl = raw.replace(/[.,;]+$/, "");
    const key = trimmedUrl.toLowerCase().replace(/^https?:\/\/(?:www\.)?/, "");
    if (seenNormalizedLinks.has(key)) {
      brokenOrDuplicateLinks.push(`Duplicate link: ${trimmedUrl}`);
      continue;
    }
    seenNormalizedLinks.add(key);
    if (
      /localhost|127\.0\.0\.1|example\.com|your-?name|placeholder/i.test(trimmedUrl) ||
      (trimmedUrl.endsWith("/") && trimmedUrl.split("/").filter(Boolean).length <= 2)
    ) {
      brokenOrDuplicateLinks.push(`Incomplete or placeholder link: ${trimmedUrl}`);
    }
    linkMatches.push(trimmedUrl);
  }

  let candidateName: string | null = null;
  for (const line of lines.slice(0, 5)) {
    if (
      line.length >= 3 &&
      line.length <= 52 &&
      !line.includes("@") &&
      !/http|github|linkedin|\d{4}/i.test(line) &&
      !classifySectionHeading(line) &&
      line.split(/\s+/).length <= 5
    ) {
      candidateName = line;
      break;
    }
  }

  const sectionHeadings: string[] = [];
  const detectedSectionKeys: string[] = [];
  const buckets: Record<string, string[]> = {
    summary: [],
    education: [],
    experience: [],
    internships: [],
    projects: [],
    skills: [],
    certifications: [],
    achievements: [],
    publications: [],
    leadership: [],
  };

  let activeSectionKey: string | null = null;

  for (const line of lines) {
    const canonicalHeading = classifySectionHeading(line);
    if (canonicalHeading) {
      sectionHeadings.push(line);
      if (!detectedSectionKeys.includes(canonicalHeading)) {
        detectedSectionKeys.push(canonicalHeading);
      }
      activeSectionKey = canonicalHeading;
      continue;
    }
    if (activeSectionKey && buckets[activeSectionKey]) {
      buckets[activeSectionKey].push(line);
      if (
        activeSectionKey === "experience" &&
        /\bintern(?:ship)?\b/i.test(line) &&
        !buckets.internships.includes(line)
      ) {
        buckets.internships.push(line);
      }
    } else if (!activeSectionKey && candidateName && line !== candidateName && line.length > 45 && !/@|http/.test(line)) {
      buckets.summary.push(line);
    }
  }

  const explicitSkills = resolveExplicitSkillsFromText(normalizedText);
  const skillCategories: Record<string, string[]> = {};
  for (const item of explicitSkills) {
    if (!skillCategories[item.category]) skillCategories[item.category] = [];
    if (!skillCategories[item.category].includes(item.canonical)) {
      skillCategories[item.category].push(item.canonical);
    }
  }

  const bulletLines = lines
    .filter(
      (l) =>
        /^[-*•▪▫▸‣]/.test(l) ||
        (l.split(/\s+/).length >= 5 && l.length <= 260 && !classifySectionHeading(l))
    )
    .map((l) => l.replace(/^[-*•▪▫▸‣]\s*/, "").trim())
    .filter((l) => l.length >= 12);

  const weakBullets: string[] = [];
  const strongBullets: string[] = [];
  const metrics = Array.from(
    new Set(
      (
        normalizedText.match(
          /(?:\d+(?:\.\d+)?\s*(?:%|x|k|m|b|ms|s|sec|mins?|hrs?|users|rps|tps|reqs?|tokens?)|[$₹€]\s*\d+)/gi
        ) || []
      ).slice(0, 12)
    )
  );

  for (const bullet of bulletLines) {
    const lower = bullet.toLowerCase();
    const hasMetric = /(?:\d+(?:\.\d+)?\s*(?:%|x|k|m|b|ms|s|sec|mins?|hrs?|users|rps|tps|reqs?|tokens?)|[$₹€]\s*\d+)/i.test(
      bullet
    );
    const hasWeakStarter = WEAK_STARTERS.some((w) => lower.startsWith(w));
    const hasStrongVerb = STRONG_VERBS.some((v) => lower.includes(v));

    if (hasWeakStarter || (!hasMetric && (!hasStrongVerb || bullet.split(/\s+/).length < 9))) {
      weakBullets.push(bullet);
    } else if (hasMetric || hasStrongVerb) {
      strongBullets.push(bullet);
    }
  }

  const wordCount = normalizedText.split(/\s+/).filter(Boolean).length;

  const experienceCount =
    buckets.experience.filter((l) =>
      /\b(20\d{2}|19\d{2}|present|intern|engineer|developer|architect|analyst)\b/i.test(l)
    ).length > 0
      ? Math.min(8, Math.max(1, buckets.experience.filter((l) => /\b(19|20)\d{2}\b|present/i.test(l)).length))
      : buckets.internships.length > 0
      ? 1
      : 0;

  const projectCount =
    buckets.projects.filter((l) => l.length >= 12 && !/^[-*•]/.test(l)).length > 0
      ? Math.min(8, Math.max(1, buckets.projects.filter((l) => !/^[-*•]/.test(l) && l.length <= 95).length))
      : 0;

  const educationCount = buckets.education.some((l) =>
    /\b(b\.?tech|b\.?e\.?|b\.?s\.?|m\.?s\.?|m\.?tech|phd|university|college|institute|gpa|cgpa|degree)\b/i.test(l)
  )
    ? 1
    : 0;

  const claims = strongBullets.length > 0 ? strongBullets.slice(0, 12) : bulletLines.slice(0, 8);

  return {
    candidateName,
    email: emailMatch ? emailMatch[0] : null,
    phone: phoneMatch ? phoneMatch[0] : null,
    links: linkMatches.slice(0, 8),
    skills: explicitSkills.map((s) => s.canonical),
    skillCategories,
    claims,
    metrics,
    sectionHeadings: Array.from(new Set(sectionHeadings)),
    detectedSectionKeys,
    bulletLines: bulletLines.slice(0, 40),
    weakBullets: weakBullets.slice(0, 12),
    strongBullets: strongBullets.slice(0, 15),
    wordCount,
    lineCount: lines.length,
    experienceCount,
    projectCount,
    educationCount,
    structuredSections: {
      summary: buckets.summary.length > 0 ? buckets.summary.join(" ").slice(0, 500) : null,
      education: buckets.education.slice(0, 10),
      workExperience: buckets.experience.slice(0, 20),
      internships: buckets.internships.slice(0, 10),
      projects: buckets.projects.slice(0, 20),
      certifications: buckets.certifications.slice(0, 10),
      achievements: buckets.achievements.slice(0, 10),
      publications: buckets.publications.slice(0, 10),
      leadership: buckets.leadership.slice(0, 10),
      brokenOrDuplicateLinks,
    },
    normalizedText,
  };
}
