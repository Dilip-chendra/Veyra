export type SectionContentType = "list" | "text" | "tags";

export interface JobSectionConfig {
  id: string;
  title: string;
  icon: string;
  order: number;
  isVisible: boolean;
  contentType: SectionContentType;
  items: string[];
  content?: string;
}

/**
 * Pure (UI-framework-free) parser for Job sections.
 * Used by both React job views and Cloudflare Edge SSR HTML/JSON-LD builders.
 */
export function parseJobSections(
  job: any,
  options: { includeEmpty?: boolean } = {}
): JobSectionConfig[] {
  if (!job) return [];

  let sections: JobSectionConfig[] = [];

  if (job.customSections && typeof job.customSections === "string" && job.customSections.trim() !== "") {
    try {
      const parsed = JSON.parse(job.customSections);
      if (Array.isArray(parsed) && parsed.length > 0) {
        sections = parsed.map((s: any, idx: number) => ({
          id: s.id || `section-${idx}`,
          title: s.title || "Section",
          icon: s.icon || "layers",
          order: typeof s.order === "number" ? s.order : idx,
          isVisible: s.isVisible !== false,
          contentType: s.contentType || (Array.isArray(s.items) ? "list" : "text"),
          items: Array.isArray(s.items)
            ? s.items.filter((item: any) => typeof item === "string" && item.trim().length > 0)
            : [],
          content: typeof s.content === "string" ? s.content : "",
        }));
      }
    } catch {
      // Fallback to standard structured columns
    }
  }

  if (sections.length === 0) {
    let resp: string[] = [];
    let quals: string[] = [];
    let pref: string[] = [];
    let skills: string[] = [];
    let tools: string[] = [];
    let benefits: string[] = [];

    try { resp = JSON.parse(job.responsibilities || "[]"); } catch {}
    try { quals = JSON.parse(job.requiredQualifications || "[]"); } catch {}
    try { pref = JSON.parse(job.preferredQualifications || "[]"); } catch {}
    try { skills = JSON.parse(job.requiredSkills || "[]"); } catch {}
    try { tools = JSON.parse(job.toolsAndTechnologies || "[]"); } catch {}
    try { benefits = JSON.parse(job.benefits || "[]"); } catch {}

    const allSkills = Array.from(new Set([...skills, ...tools])).filter(Boolean);

    sections = [
      {
        id: "responsibilities",
        title: "Key Responsibilities",
        icon: "check-circle",
        order: 0,
        isVisible: true,
        contentType: "list",
        items: resp,
      },
      {
        id: "requiredQualifications",
        title: "Eligibility & Required Qualifications",
        icon: "graduation-cap",
        order: 1,
        isVisible: true,
        contentType: "list",
        items: quals,
      },
      {
        id: "requiredSkills",
        title: "Required Technical Skills & Tools",
        icon: "layers",
        order: 2,
        isVisible: true,
        contentType: "tags",
        items: allSkills,
      },
      {
        id: "preferredQualifications",
        title: "Preferred Qualifications",
        icon: "award",
        order: 3,
        isVisible: true,
        contentType: "list",
        items: pref,
      },
      {
        id: "benefits",
        title: "Benefits & Perks",
        icon: "sparkles",
        order: 4,
        isVisible: true,
        contentType: "list",
        items: benefits,
      },
    ];
  }

  sections.sort((a, b) => a.order - b.order);

  if (!options.includeEmpty) {
    sections = sections.filter((s) => {
      if (!s.isVisible) return false;
      if (s.contentType === "text") {
        return Boolean(s.content && s.content.trim().length > 0);
      }
      return Array.isArray(s.items) && s.items.length > 0;
    });
  }

  return sections;
}
