import React from "react";
import {
  CheckCircle2,
  ListChecks,
  BadgeCheck,
  CheckSquare,
  GraduationCap,
  BookOpen,
  Award,
  Briefcase,
  Target,
  Users,
  Rocket,
  Code,
  Terminal,
  Layers,
  Database,
  Cpu,
  Cloud,
  Workflow,
  ClipboardCheck,
  FileText,
  Sparkles,
  Star,
  Heart,
  DollarSign,
  Zap,
  Lightbulb,
  Info,
  ShieldCheck,
  Clock,
  Calendar,
  MapPin,
  Globe,
  Compass,
  type LucideIcon,
} from "lucide-react";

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

export interface IconRegistryEntry {
  key: string;
  label: string;
  icon: LucideIcon;
  category: "Actions" | "Education" | "Career" | "Technical" | "Process" | "Benefits" | "General";
}

export const JOB_SECTION_ICONS: Record<string, IconRegistryEntry> = {
  "check-circle": { key: "check-circle", label: "Check Circle", icon: CheckCircle2, category: "Actions" },
  "list-checks": { key: "list-checks", label: "Checklist", icon: ListChecks, category: "Actions" },
  "badge-check": { key: "badge-check", label: "Verified Badge", icon: BadgeCheck, category: "Actions" },
  "check-square": { key: "check-square", label: "Check Box", icon: CheckSquare, category: "Actions" },
  "graduation-cap": { key: "graduation-cap", label: "Graduation Cap", icon: GraduationCap, category: "Education" },
  "book-open": { key: "book-open", label: "Book Open", icon: BookOpen, category: "Education" },
  "award": { key: "award", label: "Award / Trophy", icon: Award, category: "Education" },
  "briefcase": { key: "briefcase", label: "Briefcase", icon: Briefcase, category: "Career" },
  "target": { key: "target", label: "Target / Goal", icon: Target, category: "Career" },
  "users": { key: "users", label: "Team / People", icon: Users, category: "Career" },
  "rocket": { key: "rocket", label: "Rocket Launch", icon: Rocket, category: "Career" },
  "code": { key: "code", label: "Code Brackets", icon: Code, category: "Technical" },
  "terminal": { key: "terminal", label: "Terminal / CLI", icon: Terminal, category: "Technical" },
  "layers": { key: "layers", label: "Layers / Stack", icon: Layers, category: "Technical" },
  "database": { key: "database", label: "Database", icon: Database, category: "Technical" },
  "cpu": { key: "cpu", label: "CPU / Chip", icon: Cpu, category: "Technical" },
  "cloud": { key: "cloud", label: "Cloud Services", icon: Cloud, category: "Technical" },
  "workflow": { key: "workflow", label: "Workflow / Pipeline", icon: Workflow, category: "Technical" },
  "clipboard-check": { key: "clipboard-check", label: "Clipboard Check", icon: ClipboardCheck, category: "Process" },
  "file-text": { key: "file-text", label: "Document / Notes", icon: FileText, category: "General" },
  "sparkles": { key: "sparkles", label: "Sparkles / Perks", icon: Sparkles, category: "Benefits" },
  "star": { key: "star", label: "Star Highlight", icon: Star, category: "Benefits" },
  "heart": { key: "heart", label: "Culture & Heart", icon: Heart, category: "Benefits" },
  "dollar-sign": { key: "dollar-sign", label: "Compensation / Stipend", icon: DollarSign, category: "Benefits" },
  "zap": { key: "zap", label: "Fast-Track / Zap", icon: Zap, category: "General" },
  "lightbulb": { key: "lightbulb", label: "Innovation / Idea", icon: Lightbulb, category: "General" },
  "info": { key: "info", label: "Information", icon: Info, category: "General" },
  "shield": { key: "shield", label: "Shield / Security", icon: ShieldCheck, category: "General" },
  "clock": { key: "clock", label: "Schedule / Hours", icon: Clock, category: "General" },
  "calendar": { key: "calendar", label: "Timeline / Dates", icon: Calendar, category: "General" },
  "map-pin": { key: "map-pin", label: "Location / Onsite", icon: MapPin, category: "General" },
  "globe": { key: "globe", label: "Remote / Global", icon: Globe, category: "General" },
  "compass": { key: "compass", label: "Guidance / Roadmap", icon: Compass, category: "General" },
};

export const ICON_CATEGORIES = [
  "All",
  "Actions",
  "Education",
  "Career",
  "Technical",
  "Process",
  "Benefits",
  "General",
] as const;

/**
 * Returns the matching Lucide icon component, or a safe default.
 */
export function getJobSectionIcon(iconKey: string | undefined | null): LucideIcon {
  if (!iconKey) return Layers;
  const cleanKey = iconKey.trim().toLowerCase();
  return JOB_SECTION_ICONS[cleanKey]?.icon || Layers;
}

/**
 * Default empty sections when authoring a new job listing from scratch
 */
export function getDefaultEmptySections(): JobSectionConfig[] {
  return [
    {
      id: "responsibilities",
      title: "Key Responsibilities",
      icon: "check-circle",
      order: 0,
      isVisible: true,
      contentType: "list",
      items: [],
    },
    {
      id: "requiredQualifications",
      title: "Eligibility & Required Qualifications",
      icon: "graduation-cap",
      order: 1,
      isVisible: true,
      contentType: "list",
      items: [],
    },
    {
      id: "requiredSkills",
      title: "Required Technical Skills & Tools",
      icon: "layers",
      order: 2,
      isVisible: true,
      contentType: "tags",
      items: [],
    },
    {
      id: "preferredQualifications",
      title: "Preferred Qualifications",
      icon: "award",
      order: 3,
      isVisible: true,
      contentType: "list",
      items: [],
    },
    {
      id: "benefits",
      title: "Benefits & Perks",
      icon: "sparkles",
      order: 4,
      isVisible: true,
      contentType: "list",
      items: [],
    },
  ];
}

export const PRESET_CUSTOM_SECTIONS: {
  title: string;
  icon: string;
  contentType: SectionContentType;
  defaultItems?: string[];
  defaultContent?: string;
}[] = [
  {
    title: "What You Will Learn",
    icon: "book-open",
    contentType: "list",
    defaultItems: [
      "Real-world production engineering practices and code quality standards",
      "End-to-end deployment workflows and modern CI/CD pipelines",
      "Cross-functional collaboration with product and design teams",
    ],
  },
  {
    title: "Selection Process & Interview Rounds",
    icon: "clipboard-check",
    contentType: "list",
    defaultItems: [
      "Round 1: Online Technical Assessment & Coding Fundamentals",
      "Round 2: Technical Interview on Data Structures, Algorithms and System Design",
      "Round 3: Behavioral & Engineering Culture Fit Interview",
    ],
  },
  {
    title: "Application Instructions & Guidelines",
    icon: "info",
    contentType: "text",
    defaultContent:
      "Please submit your updated resume, GitHub profile link, and relevant project links. Candidates shortlisted in the first phase will receive email invitations for the coding assessment.",
  },
  {
    title: "Engineering Culture & Values",
    icon: "heart",
    contentType: "list",
    defaultItems: [
      "High ownership: You build it, you run it, you optimize it",
      "Transparent engineering discussions and blameless postmortems",
      "Continuous learning and active mentorship from senior staff",
    ],
  },
  {
    title: "Stipend, Compensation & Perks Details",
    icon: "dollar-sign",
    contentType: "list",
    defaultItems: [
      "Competitive monthly stipend / salary structure",
      "Flexible hybrid working model and modern workstation allowance",
      "Certificate of Internship and high-probability PPO (Pre-Placement Offer) upon performance",
    ],
  },
];

/**
 * Parses job sections from a Job record.
 * If customSections is populated, uses it.
 * Otherwise falls back to building sections from standard columns.
 */
export function parseJobSections(
  job: any,
  options: { includeEmpty?: boolean } = {}
): JobSectionConfig[] {
  if (!job) return [];

  let sections: JobSectionConfig[] = [];

  // 1. Try parsing customSections if present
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
      // JSON parse failed; fall through to legacy columns
    }
  }

  // 2. If no valid customSections, construct from legacy columns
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

  // Sort by order
  sections.sort((a, b) => a.order - b.order);

  // If includeEmpty is not true, filter out non-visible and empty sections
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

/**
 * Prepares database payload keeping customSections and standard columns in sync
 */
export function syncSectionsToJobData(sections: JobSectionConfig[]) {
  // Normalize order indices
  const normalizedSections = sections.map((sec, idx) => ({
    ...sec,
    order: idx,
    items: Array.isArray(sec.items)
      ? sec.items.map((i) => i.trim()).filter(Boolean)
      : [],
    content: sec.content ? sec.content.trim() : "",
  }));

  const responsibilitiesSec = normalizedSections.find((s) => s.id === "responsibilities");
  const requiredQualsSec = normalizedSections.find((s) => s.id === "requiredQualifications");
  const preferredQualsSec = normalizedSections.find((s) => s.id === "preferredQualifications");
  const skillsSec = normalizedSections.find((s) => s.id === "requiredSkills");
  const benefitsSec = normalizedSections.find((s) => s.id === "benefits");

  return {
    customSections: JSON.stringify(normalizedSections),
    responsibilities: JSON.stringify(responsibilitiesSec?.items || []),
    requiredQualifications: JSON.stringify(requiredQualsSec?.items || []),
    preferredQualifications: JSON.stringify(preferredQualsSec?.items || []),
    requiredSkills: JSON.stringify(skillsSec?.items || []),
    benefits: JSON.stringify(benefitsSec?.items || []),
  };
}
