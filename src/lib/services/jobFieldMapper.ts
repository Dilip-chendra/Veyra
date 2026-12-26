/**
 * VEYRAI JOB FIELD MAPPER
 *
 * 100% Deterministic, Rule-Based, Zero AI.
 * Maps parsed job sections and metadata into Veyrai job creation form fields and JobSectionConfig[].
 * Validates extraction confidence with zero AI hallucination.
 */

import type { ParsedJobDescription } from "./jobDescriptionParser.ts";
import {
  classifyHeading,
  cleanListItem,
  cleanMarkdownText,
  isListItem,
  isHeadingLine,
} from "./jobDescriptionParser.ts";
import type { JobSectionConfig } from "../data/jobSections.ts";
import { getDefaultEmptySections } from "../data/jobSections.ts";

export type FieldExtractionStatus = "SUCCESS" | "NEEDS_REVIEW" | "NOT_PROVIDED" | "INVALID";

export interface FieldExtractionSummary {
  status: FieldExtractionStatus;
  message?: string;
}

export interface MappedJobData {
  title: string;
  companyName: string;
  websiteUrl: string;
  location: string;
  workMode: "ONSITE" | "REMOTE" | "HYBRID" | "NOT_SPECIFIED";
  employmentType: "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERNSHIP";
  experienceLevel: "FRESHER" | "ZERO_TO_ONE" | "ONE_TO_THREE" | "THREE_TO_FIVE" | "FIVE_PLUS" | "NOT_SPECIFIED";
  experienceRequirement: string;
  graduationYear: string;
  duration: string;
  applicationDeadline: string;
  categoryText: string;
  salaryRange: string;
  applicationType: "EXTERNAL" | "EMAIL" | "REFERRAL_ONLY";
  applicationUrl: string;
  applicationEmail: string;
  aboutRole: string;
  hasReferral: boolean;
  referralNote: string;
  sections: JobSectionConfig[];
  fieldStatuses: Record<string, FieldExtractionSummary>;
  unmappedCustomHeaders: string[];
}

/**
 * Normalize Work Mode deterministically — NEVER fabricate ONSITE when omitted or Not Specified
 */
export function normalizeWorkMode(raw: string): "ONSITE" | "REMOTE" | "HYBRID" | "NOT_SPECIFIED" {
  const norm = String(raw || "").toLowerCase().trim();
  if (!norm || /^(not specified|not disclosed|unspecified|tbd|tba|n\/?a|none)$/i.test(norm)) {
    return "NOT_SPECIFIED";
  }
  if (/remote|work from home|wfh|anywhere|virtual/i.test(norm)) return "REMOTE";
  if (/hybrid|flexible/i.test(norm)) return "HYBRID";
  if (/onsite|on[- ]site|in[- ]office|office[- ]based/i.test(norm)) return "ONSITE";
  return "NOT_SPECIFIED";
}

/**
 * Normalize Employment Type deterministically
 */
export function normalizeEmploymentType(
  raw: string,
  titleText: string = ""
): "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERNSHIP" {
  const combined = (String(raw || "") + " " + String(titleText || "")).toLowerCase().trim();
  if (/intern(?:ship)?|trainee|apprentice|co[- ]?op/i.test(combined)) return "INTERNSHIP";
  if (/contract|freelance|consultant|temporary/i.test(combined)) return "CONTRACT";
  if (/part[- ]?time/i.test(combined)) return "PART_TIME";
  return "FULL_TIME";
}

/**
 * Normalize Experience Level deterministically without fabricating graduation batches
 */
export function normalizeExperienceLevel(
  raw: string,
  fullText: string = ""
): "FRESHER" | "ZERO_TO_ONE" | "ONE_TO_THREE" | "THREE_TO_FIVE" | "FIVE_PLUS" | "NOT_SPECIFIED" {
  const rawClean = String(raw || "").trim();
  if (rawClean && /^(not specified|not disclosed|unspecified|tbd|n\/?a)$/i.test(rawClean)) {
    return "NOT_SPECIFIED";
  }
  const combined = (rawClean + " " + String(fullText || "")).toLowerCase();

  if (/5\s*\+\s*years?|6\s*\+\s*years?|7\s*\+\s*years?|senior|lead|staff|principal/i.test(rawClean)) {
    return "FIVE_PLUS";
  }
  if (/3\s*-\s*5\s*years?|4\s*years?|mid[- ]?level/i.test(rawClean)) {
    return "THREE_TO_FIVE";
  }
  if (/1\s*-\s*3\s*years?|2\s*years?/i.test(rawClean)) {
    return "ONE_TO_THREE";
  }
  if (/0\s*-\s*1\s*years?|1\s*year/i.test(rawClean)) {
    return "ZERO_TO_ONE";
  }
  if (/fresher|freshers|students?\b|entry[- ]level|intern(?:ship)?|2024|2025|2026\s*batch|college|graduate|new grad/i.test(combined)) {
    return "FRESHER";
  }

  return "NOT_SPECIFIED";
}

/**
 * Check if a string is a valid HTTP/HTTPS URL
 */
export function isValidUrl(url: string): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Check if a string is a valid email
 */
export function isValidEmail(email: string): boolean {
  if (!email || typeof email !== "string") return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/**
 * Select icon key for custom sections
 */
function pickCustomSectionIcon(header: string): string {
  const h = header.toLowerCase();
  if (/duration|period|time/i.test(h)) return "clock";
  if (/process|interview|steps|selection/i.test(h)) return "workflow";
  if (/team|department|who we are/i.test(h)) return "users";
  if (/perk|benefit|culture/i.test(h)) return "heart";
  if (/training|mentorship|learning/i.test(h)) return "book-open";
  if (/tool|technology|stack/i.test(h)) return "terminal";
  if (/location|office|place/i.test(h)) return "map-pin";
  return "layers";
}

/**
 * Map parsed job description into Veyrai form fields & JobSectionConfig[]
 */
export function mapParsedJobDescription(parsed: ParsedJobDescription): MappedJobData {
  const fieldStatuses: Record<string, FieldExtractionSummary> = {};
  const unmappedCustomHeaders: string[] = [];

  // Group sections by classified category key
  const sectionBuckets: Record<string, string[]> = {
    responsibilities: [],
    qualifications: [],
    skills: [],
    preferredQualifications: [],
    benefits: [],
    aboutRole: [],
  };

  const customSectionsList: Array<{ header: string; lines: string[] }> = [];

  // Extract from parsed.sections
  for (const sec of parsed.sections) {
    const classified = classifyHeading(sec.normalizedHeader);

    if (classified === "title" && !parsed.metadata.title) {
      parsed.metadata.title = sec.lines[0] || sec.header;
    } else if (classified === "company" && !parsed.metadata.company) {
      parsed.metadata.company = sec.lines[0] || sec.header;
    } else if (classified === "location" && !parsed.metadata.location) {
      parsed.metadata.location = sec.lines[0] || sec.header;
    } else if (classified === "salary" && !parsed.metadata.salary) {
      parsed.metadata.salary = sec.lines[0] || sec.header;
    } else if (classified === "applicationUrl" && !parsed.metadata.applicationUrl) {
      parsed.metadata.applicationUrl = sec.lines[0] || "";
    } else if (classified === "applicationEmail" && !parsed.metadata.applicationEmail) {
      parsed.metadata.applicationEmail = sec.lines[0] || "";
    } else if (classified === "workMode" && !parsed.metadata.workMode) {
      parsed.metadata.workMode = sec.lines[0] || sec.header;
    } else if (classified === "experience" && !parsed.metadata.experience) {
      parsed.metadata.experience = sec.lines[0] || sec.header;
    } else if (classified === "duration" && !parsed.metadata.duration) {
      parsed.metadata.duration = sec.lines[0] || sec.header;
    } else if (classified === "employmentType" && !parsed.metadata.employmentType) {
      parsed.metadata.employmentType = sec.lines[0] || sec.header;
    } else if (classified === "graduationBatch" && !parsed.metadata.graduationBatch) {
      parsed.metadata.graduationBatch = sec.lines[0] || sec.header;
    } else if (classified === "deadline" && !parsed.metadata.deadline) {
      parsed.metadata.deadline = sec.lines[0] || sec.header;
    } else if (classified === "category") {
      const extra = sec.lines.map((l) => l.trim()).filter(Boolean).join("\n");
      if (extra && (!parsed.metadata.category || !parsed.metadata.category.includes(extra))) {
        parsed.metadata.category = parsed.metadata.category
          ? `${parsed.metadata.category}\n${extra}`
          : extra;
      }
    } else if (sectionBuckets[classified]) {
      // Clean and push lines
      const cleanLines = sec.lines.map((l) => l.trim()).filter(Boolean);
      sectionBuckets[classified].push(...cleanLines);
    } else {
      // Preserve as custom section
      customSectionsList.push({
        header: sec.header,
        lines: sec.lines.map((l) => l.trim()).filter(Boolean),
      });
      unmappedCustomHeaders.push(sec.header);
    }
  }

  // 1. Job Title
  let title = (parsed.metadata.title || "").trim();
  // Strip "Job Title:" prefix if retained
  title = title.replace(/^(job\s*title|position|role|designation)\s*[:\-]\s*/i, "").trim();
  if (title) {
    fieldStatuses.title = { status: "SUCCESS" };
  } else {
    // Fallback: look at the very first line of text
    const firstLine = parsed.rawLines.find((l) => l.trim().length > 0 && l.trim().length < 80);
    if (firstLine && !classifyHeading(firstLine).startsWith("custom")) {
      title = firstLine.trim();
      fieldStatuses.title = { status: "NEEDS_REVIEW", message: "Inferred from first line" };
    } else {
      fieldStatuses.title = { status: "NOT_PROVIDED" };
    }
  }

  // 2. Company Name
  let companyName = (parsed.metadata.company || "").trim();
  companyName = companyName.replace(/^(company\s*name|company|organization|employer)\s*[:\-]\s*/i, "").trim();
  if (companyName) {
    fieldStatuses.companyName = { status: "SUCCESS" };
  } else {
    fieldStatuses.companyName = { status: "NOT_PROVIDED" };
  }

  // 3. Company Website URL
  let websiteUrl = (parsed.metadata.website || "").trim();
  if (!websiteUrl) {
    // If there are URLs, look for one that is not an apply URL
    const nonApplyUrl = parsed.urls.find((u) => !/apply|career|job|lever\.co|greenhouse\.io|workday/i.test(u));
    if (nonApplyUrl) {
      websiteUrl = nonApplyUrl;
    }
  }
  if (websiteUrl) {
    fieldStatuses.websiteUrl = isValidUrl(websiteUrl)
      ? { status: "SUCCESS" }
      : { status: "INVALID", message: "Malformed website URL" };
  } else {
    fieldStatuses.websiteUrl = { status: "NOT_PROVIDED" };
  }

  // 4. Location
  let location = (parsed.metadata.location || "").trim();
  location = location.replace(/^(location|job\s*location|office\s*location)\s*[:\-]\s*/i, "").trim();
  if (/^(not specified|not disclosed|unspecified|n\/?a)$/i.test(location)) {
    location = "";
  }
  if (location) {
    fieldStatuses.location = { status: "SUCCESS" };
  } else {
    // Check if whole text mentions common Indian tech hubs or explicit remote city
    const fullTextLoc = parsed.rawLines.join(" ");
    const hubMatch = fullTextLoc.match(/\b(Bengaluru|Bangalore|Hyderabad|Pune|Mumbai|Delhi|Noida|Gurugram|Gurgaon|Chennai|Kolkata|Ahmedabad)\b/i);
    if (hubMatch) {
      location = `${hubMatch[1]}, India`;
      fieldStatuses.location = { status: "NEEDS_REVIEW", message: `Inferred city "${hubMatch[1]}" from content` };
    } else {
      fieldStatuses.location = { status: "NOT_PROVIDED" };
    }
  }

  // 5. Work Mode (never fabricate ONSITE if missing or Not Specified)
  const rawWorkMode = (parsed.metadata.workMode || "").trim() || (parsed.rawLines.join(" ").match(/\b(remote|hybrid|onsite|on-site|in-office)\b/i)?.[1] || "");
  const workMode = normalizeWorkMode(rawWorkMode);
  fieldStatuses.workMode =
    workMode !== "NOT_SPECIFIED"
      ? { status: "SUCCESS" }
      : { status: "NOT_PROVIDED", message: "Work mode not specified in job description" };

  // 6. Employment Type
  const rawEmp = [parsed.metadata.employmentType, parsed.metadata.duration, title, parsed.rawLines.join(" ")].filter(Boolean).join(" ");
  const employmentType = normalizeEmploymentType(rawEmp, title);
  fieldStatuses.employmentType = { status: "SUCCESS" };

  // 7. Experience Level & Verbatim Requirement / Graduation Batch (never invent batch year)
  const rawExpMeta = (parsed.metadata.experience || "").trim();
  const experienceLevel = normalizeExperienceLevel(rawExpMeta, parsed.rawLines.join(" "));
  const experienceRequirement =
    rawExpMeta && !/^(not specified|not disclosed|n\/?a)$/i.test(rawExpMeta)
      ? rawExpMeta
      : "";
  fieldStatuses.experienceLevel =
    experienceLevel !== "NOT_SPECIFIED"
      ? { status: "SUCCESS" }
      : { status: "NOT_PROVIDED", message: "Experience requirement not specified" };

  const rawBatchMeta = (parsed.metadata.graduationBatch || "").trim();
  let graduationYear = "";
  const explicitYearMatch =
    rawBatchMeta.match(/\b(202[4-9]|203[0-5])(?:\s*[-/–]\s*(202[4-9]|203[0-5]))?\b/) ||
    parsed.rawLines.join(" ").match(/(?:batch|graduating|class of)\s*(?:of|:|-)?\s*(202[4-9]|203[0-5](?:\s*[-/–]\s*202[4-9]|203[0-5])?)/i);
  if (explicitYearMatch) {
    graduationYear = explicitYearMatch[0].replace(/^(?:batch|graduating|class of)\s*(?:of|:|-)?\s*/i, "").trim();
  } else if (rawBatchMeta && !/^(not specified|not disclosed|n\/?a)$/i.test(rawBatchMeta) && /\b\d{4}\b/.test(rawBatchMeta)) {
    graduationYear = rawBatchMeta;
  }

  // Optional Application Deadline (never invent!)
  let applicationDeadline = "";
  const rawDeadlineMeta = (parsed.metadata.deadline || "").trim();
  if (rawDeadlineMeta && !/^(not specified|not disclosed|n\/?a|rolling|open)$/i.test(rawDeadlineMeta)) {
    const parsedDate = new Date(rawDeadlineMeta);
    if (!Number.isNaN(parsedDate.getTime())) {
      applicationDeadline = parsedDate.toISOString().slice(0, 10);
    }
  }

  // 8. Salary / Stipend (Preserve explicit "Not Disclosed" accurately without fabricating numbers!)
  const rawSalaryMeta = (parsed.metadata.salary || "").replace(/^(salary|stipend|compensation|ctc)\s*[:\-]\s*/i, "").trim();
  const isExplicitlyNotDisclosed = /^(not specified|not disclosed|undisclosed|as per (?:industry|company) norms)$/i.test(rawSalaryMeta);
  const isBlankOrNa = /^(n\/?a|none|tbd|tba|-)?$/i.test(rawSalaryMeta);

  let salaryRange = "";
  if (isExplicitlyNotDisclosed) {
    salaryRange = "Not Disclosed";
  } else if (!isBlankOrNa && rawSalaryMeta) {
    salaryRange = rawSalaryMeta;
  } else {
    // Look for genuine salary patterns requiring at least one digit
    const fullTextSal = parsed.rawLines.join("\n");
    const salMatch = fullTextSal.match(
      /(?:(?:₹|\bRs\.?|\bINR|\$)\s*\d+[\d,]*(?:\.\d+)?(?:\s*-\s*(?:₹|\bRs\.?|\bINR|\$)?\s*\d+[\d,]*(?:\.\d+)?)?(?:\s*(?:LPA|per month|\/month|month|\/year|year))?|\b\d+(?:\.\d+)?\s*-\s*\d+(?:\.\d+)?\s*LPA)/i
    );
    if (salMatch) {
      salaryRange = salMatch[0].trim();
    }
  }

  if (salaryRange && !isExplicitlyNotDisclosed) {
    fieldStatuses.salaryRange = { status: "SUCCESS" };
  } else {
    fieldStatuses.salaryRange = { status: "NOT_PROVIDED", message: isExplicitlyNotDisclosed ? "Explicitly marked Not Disclosed" : "No salary details in JD" };
  }

  // 9. Application Method & URL / Email
  let applicationType: "EXTERNAL" | "EMAIL" | "REFERRAL_ONLY" = "EXTERNAL";
  let applicationUrl = (parsed.metadata.applicationUrl || "").trim();
  let applicationEmail = (parsed.metadata.applicationEmail || "").trim();

  // If application URL not in metadata, inspect parsed.urls
  if (!applicationUrl && parsed.urls.length > 0) {
    // Find URL with apply/job/career, or first URL
    const applyCandidate = parsed.urls.find((u) => /apply|career|job|lever|greenhouse|workday/i.test(u)) || parsed.urls[0];
    if (applyCandidate && applyCandidate !== websiteUrl) {
      applicationUrl = applyCandidate;
    }
  }

  // If application email not in metadata, inspect parsed.emails
  if (!applicationEmail && parsed.emails.length > 0) {
    applicationEmail = parsed.emails[0];
  }

  // Detect referral-only indicator
  const fullText = parsed.rawLines.join(" ").toLowerCase();
  const isReferralOnly =
    /referral[- ]only|exclusive referral|internal referral only|direct referral pass only/i.test(fullText);
  let hasReferral = Boolean(parsed.metadata.referral || isReferralOnly || /referral/i.test(fullText));
  let referralNote = (parsed.metadata.referral || "").trim();

  if (isReferralOnly) {
    applicationType = "REFERRAL_ONLY";
    hasReferral = true;
    fieldStatuses.applicationType = { status: "SUCCESS", message: "Detected Referral-Only opportunity" };
  } else if (applicationEmail && !applicationUrl) {
    applicationType = "EMAIL";
    fieldStatuses.applicationType = { status: "SUCCESS", message: "Detected Direct Email application" };
  } else {
    applicationType = "EXTERNAL";
    fieldStatuses.applicationType = { status: "SUCCESS", message: "Standard Career Portal application" };
  }

  if (applicationUrl) {
    fieldStatuses.applicationUrl = isValidUrl(applicationUrl)
      ? { status: "SUCCESS" }
      : { status: "INVALID", message: "Malformed application link" };
  } else {
    fieldStatuses.applicationUrl = { status: "NOT_PROVIDED" };
  }

  if (applicationEmail) {
    fieldStatuses.applicationEmail = isValidEmail(applicationEmail)
      ? { status: "SUCCESS" }
      : { status: "INVALID", message: "Malformed email address" };
  } else {
    fieldStatuses.applicationEmail = { status: "NOT_PROVIDED" };
  }

  // 10. About the Role
  let aboutRole = sectionBuckets.aboutRole
    .map((l) => cleanMarkdownText(l))
    .filter((l) => l.length > 0)
    .join("\n\n")
    .trim();
  if (!aboutRole) {
    // Grab introductory text before bullet points
    const introLines = parsed.rawLines
      .slice(0, 15)
      .filter((l) => !isHeadingLine(l) && !isListItem(l) && l.trim().length > 30);
    if (introLines.length > 0) {
      aboutRole = introLines.join(" ").trim();
      fieldStatuses.aboutRole = { status: "NEEDS_REVIEW", message: "Inferred from introductory text" };
    } else {
      fieldStatuses.aboutRole = { status: "NOT_PROVIDED" };
    }
  } else {
    fieldStatuses.aboutRole = { status: "SUCCESS" };
  }

  // 11. Build JobSectionConfig[]
  const standardSections = getDefaultEmptySections();
  const builtSections: JobSectionConfig[] = [];
  let currentOrder = 0;

  // Helper to process list items
  const formatItems = (lines: string[]): string[] => {
    return lines
      .map((l) => cleanListItem(l))
      .filter((l) => l.length > 0);
  };

  // Responsibilities
  const respItems = formatItems(sectionBuckets.responsibilities);
  builtSections.push({
    id: "responsibilities",
    title: "Key Responsibilities",
    icon: "check-circle",
    order: currentOrder++,
    isVisible: true,
    contentType: "list",
    items: respItems,
  });
  fieldStatuses.responsibilities = respItems.length > 0 ? { status: "SUCCESS" } : { status: "NOT_PROVIDED" };

  // Qualifications
  const qualItems = formatItems(sectionBuckets.qualifications);
  builtSections.push({
    id: "requiredQualifications",
    title: "Required Qualifications & Eligibility",
    icon: "graduation-cap",
    order: currentOrder++,
    isVisible: true,
    contentType: "list",
    items: qualItems,
  });
  fieldStatuses.qualifications = qualItems.length > 0 ? { status: "SUCCESS" } : { status: "NOT_PROVIDED" };

  // Skills
  const skillItems = formatItems(sectionBuckets.skills);
  builtSections.push({
    id: "requiredSkills",
    title: "Required Technical Skills & Tools",
    icon: "terminal",
    order: currentOrder++,
    isVisible: true,
    contentType: "list",
    items: skillItems,
  });
  fieldStatuses.skills = skillItems.length > 0 ? { status: "SUCCESS" } : { status: "NOT_PROVIDED" };

  // Preferred Qualifications
  const prefItems = formatItems(sectionBuckets.preferredQualifications);
  builtSections.push({
    id: "preferredQualifications",
    title: "Preferred Qualifications",
    icon: "award",
    order: currentOrder++,
    isVisible: true,
    contentType: "list",
    items: prefItems,
  });
  fieldStatuses.preferredQualifications = prefItems.length > 0 ? { status: "SUCCESS" } : { status: "NOT_PROVIDED" };

  // Benefits
  const benItems = formatItems(sectionBuckets.benefits);
  builtSections.push({
    id: "benefits",
    title: "Benefits & Perks",
    icon: "sparkles",
    order: currentOrder++,
    isVisible: true,
    contentType: "list",
    items: benItems,
  });
  fieldStatuses.benefits = benItems.length > 0 ? { status: "SUCCESS" } : { status: "NOT_PROVIDED" };

  // Custom Sections: preserve original headings and formatting!
  for (const custom of customSectionsList) {
    const customItems = formatItems(custom.lines);
    const slug = custom.header.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    builtSections.push({
      id: `custom-${slug || Date.now()}`,
      title: custom.header,
      icon: pickCustomSectionIcon(custom.header),
      order: currentOrder++,
      isVisible: true,
      contentType: customItems.length > 1 ? "list" : "text",
      items: customItems.length > 1 ? customItems : [],
      content: customItems.length <= 1 ? custom.lines.join("\n") : undefined,
    });
  }

  // If Duration was found, preserve it as custom section if not already present
  if (parsed.metadata.duration && !builtSections.some((s) => /duration/i.test(s.title))) {
    builtSections.push({
      id: "custom-internship-duration",
      title: "Internship Duration",
      icon: "clock",
      order: currentOrder++,
      isVisible: true,
      contentType: "text",
      items: [],
      content: parsed.metadata.duration,
    });
  }

  return {
    title,
    companyName,
    websiteUrl,
    location,
    workMode,
    employmentType,
    experienceLevel,
    experienceRequirement,
    graduationYear,
    duration: (parsed.metadata.duration || parsed.metadata.employmentType || "").trim(),
    applicationDeadline,
    categoryText: (parsed.metadata.category || "").trim(),
    salaryRange,
    applicationType,
    applicationUrl,
    applicationEmail,
    aboutRole,
    hasReferral,
    referralNote,
    sections: builtSections,
    fieldStatuses,
    unmappedCustomHeaders,
  };
}
