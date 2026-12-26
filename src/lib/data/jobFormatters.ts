// @ts-check

/**
 * Deterministically formats a date into "MMM d, yyyy" using UTC.
 * Guarantees identical output on both SSR (server) and browser (client),
 * eliminating React Hydration Error #418 caused by locale/timezone divergence.
 */
export function formatJobDate(dateInput: Date | string | null | undefined): string {
  if (!dateInput) return "";
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return "";

  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];

  const month = months[d.getUTCMonth()];
  const day = d.getUTCDate();
  const year = d.getUTCFullYear();

  return `${month} ${day}, ${year}`;
}

/**
 * Normalizes and formats the authoritative experience requirement for a job.
 * Ensures JobCard and JobDetailView display identical, verified experience eligibility.
 */
export function formatJobWorkMode(workMode?: string | null): string {
  const mode = String(workMode || "").trim().toUpperCase();
  if (mode === "REMOTE") return "Remote";
  if (mode === "HYBRID") return "Hybrid";
  if (mode === "ONSITE" || mode === "ON_SITE" || mode === "ON-SITE") return "On-site";
  if (!mode || mode === "NOT_SPECIFIED" || mode === "UNSPECIFIED") return "Work Mode Not Specified";
  return mode;
}

export function formatJobExperience(job: {
  experienceRequirement?: string | null;
  experienceLevel?: string | null;
}): string {
  const req = job.experienceRequirement?.trim();
  if (req) {
    return req;
  }

  const level = (job.experienceLevel || "").trim().toUpperCase();
  switch (level) {
    case "FRESHER":
      return "Students / Freshers";
    case "ZERO_TO_ONE":
      return "0–1 years";
    case "ONE_TO_THREE":
      return "1–3 years";
    case "THREE_TO_FIVE":
      return "3–5 years";
    case "ZERO_TO_FIVE":
      return "0–5 years";
    case "FIVE_PLUS":
      return "5+ years";
    case "INTERNSHIP":
      return "Students / Intern";
    default:
      if (level && level !== "NOT_SPECIFIED") {
        return level.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
      }
      return "Experience not specified";
  }
}

/**
 * Formats employment classification, cleanly distinguishing position type
 * (Internship vs Full-time employment) without fabricating unverified schedule badges.
 */
export function formatJobEmploymentType(employmentType?: string | null): {
  positionType: string;
  isInternship: boolean;
  scheduleBadge?: string;
} {
  const type = (employmentType || "").trim().toUpperCase();

  if (type === "INTERNSHIP") {
    return {
      positionType: "Internship",
      isInternship: true,
    };
  }

  if (type === "FULL_TIME") {
    return {
      positionType: "Full Time",
      isInternship: false,
    };
  }

  if (type === "PART_TIME") {
    return {
      positionType: "Part Time",
      isInternship: false,
    };
  }

  if (type === "CONTRACT") {
    return {
      positionType: "Contract",
      isInternship: false,
    };
  }

  return {
    positionType: type ? type.replace(/_/g, " ") : "Full Time",
    isInternship: false,
  };
}

/**
 * Validates whether an external application URL uses secure HTTP or HTTPS protocols.
 * Rejects javascript: URLs or malformed strings.
 */
export function isValidExternalUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Extracts 2-letter uppercase initials for a company name.
 */
export function getCompanyInitials(name?: string | null): string {
  if (!name || !name.trim()) return "CO";
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    const single = words[0];
    return single.slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}
