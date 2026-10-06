import { db } from "../db.ts";
import { JobDescriptionService } from "./jobDescriptionService.ts";
import { ResumeService } from "./resumeService.ts";
import type { InterviewBlueprintStage } from "../../types/index.ts";

export interface GapAnalysisResult {
  id?: string;
  userId: string;
  jobDescriptionId?: string;
  matchPercentage: number;
  coveredSkills: string[];
  missingSkills: string[];
  depthGaps: { skill: string; requiredLevel: string; currentLevel: string; reason: string }[];
  probeObjectives: string[];
}

export class GapAnalysisService {
  /**
   * Compares candidate profile and resume against a Job Description.
   * Produces a persistent GapAnalysis entity with actionable interview probe objectives.
   */
  public static async analyzeCandidateForJob(
    userId: string,
    jobDescriptionId: string
  ): Promise<GapAnalysisResult> {
    const jd = await db.jobDescription.findUnique({
      where: { id: jobDescriptionId },
    });

    if (!jd) {
      throw new Error("Job Description not found");
    }

    // Ingest candidate skills from Resume, Projects, and SkillAssessments
    const resumes = await db.resume.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 1,
    });

    const projects = await db.project.findMany({
      where: { userId },
    });

    const assessedSkills = await db.skillAssessment.findMany({
      where: { userId },
      include: { skill: true },
    });

    const candidateSkillSet = new Set<string>();

    // From latest resume
    if (resumes[0]?.parsedData) {
      try {
        const parsed = JSON.parse(resumes[0].parsedData);
        (parsed.technologies || []).forEach((t: string) => candidateSkillSet.add(t.toLowerCase().trim()));
        (parsed.skills || []).forEach((s: string) => candidateSkillSet.add(s.toLowerCase().trim()));
      } catch {}
    }

    // From projects
    for (const p of projects) {
      try {
        const stack = JSON.parse(p.techStack || "[]");
        stack.forEach((s: string) => candidateSkillSet.add(s.toLowerCase().trim()));
      } catch {}
    }

    // From verified assessments
    for (const a of assessedSkills) {
      candidateSkillSet.add(a.skill.name.toLowerCase().trim());
    }

    // Parse JD requirements
    let requiredSkills: string[] = [];
    let technicalCompetencies: string[] = [];
    try {
      requiredSkills = JSON.parse(jd.requiredSkills || "[]");
    } catch {}
    try {
      technicalCompetencies = JSON.parse(jd.technicalCompetencies || "[]");
    } catch {}

    // Fallback extraction if empty
    if (requiredSkills.length === 0 && jd.rawText) {
      const parsedJd = JobDescriptionService.parseJobDescription(jd.rawText, jd.title);
      requiredSkills = parsedJd.requiredSkills;
      technicalCompetencies = parsedJd.technicalCompetencies;
    }

    const coveredSkills: string[] = [];
    const missingSkills: string[] = [];
    const depthGaps: { skill: string; requiredLevel: string; currentLevel: string; reason: string }[] = [];
    const probeObjectives: string[] = [];

    // Analyze each required skill
    for (const req of requiredSkills) {
      const reqLower = req.toLowerCase().trim();
      let isCovered = false;

      for (const candSkill of candidateSkillSet) {
        if (candSkill.includes(reqLower) || reqLower.includes(candSkill)) {
          isCovered = true;
          break;
        }
      }

      if (isCovered) {
        coveredSkills.push(req);
        // Check depth
        const assessment = assessedSkills.find(
          (a) => a.skill.name.toLowerCase().includes(reqLower) || reqLower.includes(a.skill.name.toLowerCase())
        );
        if (assessment && assessment.proficiencyLevel === "BEGINNER" && jd.seniority !== "Junior") {
          depthGaps.push({
            skill: req,
            requiredLevel: jd.seniority === "Lead" || jd.seniority === "Staff" ? "EXPERT" : "ADVANCED",
            currentLevel: "BEGINNER",
            reason: `Role requires ${jd.seniority}-level mastery of ${req}, but candidate has beginner proficiency.`,
          });
          probeObjectives.push(`Investigate architectural trade-offs and edge-case handling in ${req}`);
        }
      } else {
        missingSkills.push(req);
        probeObjectives.push(`Probe foundational understanding and conceptual transferability for missing requirement: ${req}`);
      }
    }

    // Analyze core technical competencies
    for (const comp of technicalCompetencies) {
      probeObjectives.push(`Evaluate real-world experience against competency: ${comp}`);
    }

    // Calculate match percentage
    const totalRequirements = Math.max(1, requiredSkills.length);
    const coveredRatio = coveredSkills.length / totalRequirements;
    const matchPercentage = Math.round(Math.min(100, Math.max(15, coveredRatio * 100 - depthGaps.length * 5)));

    // Upsert into persistent GapAnalysis
    const existingGap = await db.gapAnalysis.findFirst({
      where: { userId, jobDescriptionId },
    });

    let savedGap;
    if (existingGap) {
      savedGap = await db.gapAnalysis.update({
        where: { id: existingGap.id },
        data: {
          matchPercentage,
          coveredSkills: JSON.stringify(coveredSkills),
          missingSkills: JSON.stringify(missingSkills),
          depthGaps: JSON.stringify(depthGaps),
          probeObjectives: JSON.stringify(probeObjectives),
        },
      });
    } else {
      savedGap = await db.gapAnalysis.create({
        data: {
          userId,
          jobDescriptionId,
          matchPercentage,
          coveredSkills: JSON.stringify(coveredSkills),
          missingSkills: JSON.stringify(missingSkills),
          depthGaps: JSON.stringify(depthGaps),
          probeObjectives: JSON.stringify(probeObjectives),
        },
      });
    }

    // Upsert JobTarget for the candidate
    const existingTarget = await db.jobTarget.findFirst({
      where: { userId, targetRole: jd.title },
    });

    if (existingTarget) {
      await db.jobTarget.update({
        where: { id: existingTarget.id },
        data: {
          matchPercentage,
          requiredSkills: JSON.stringify(requiredSkills),
          targetSeniority: jd.seniority,
          targetCompanies: JSON.stringify(jd.company ? [jd.company] : []),
        },
      });
    } else {
      await db.jobTarget.create({
        data: {
          userId,
          targetRole: jd.title,
          targetSeniority: jd.seniority,
          targetCompanies: JSON.stringify(jd.company ? [jd.company] : []),
          requiredSkills: JSON.stringify(requiredSkills),
          matchPercentage,
          readinessScore: matchPercentage,
          isActive: true,
        },
      });
    }

    return {
      id: savedGap.id,
      userId,
      jobDescriptionId,
      matchPercentage,
      coveredSkills,
      missingSkills,
      depthGaps,
      probeObjectives,
    };
  }

  /**
   * Generates dynamic interview blueprint stages specifically tailored to the candidate's gaps.
   */
  public static generateGapInformedStages(
    role: string,
    gapAnalysis?: GapAnalysisResult | null,
    durationMinutes: number = 30
  ): InterviewBlueprintStage[] {
    const totalMinutes = Math.max(15, durationMinutes);
    const introMinutes = Math.max(3, Math.round(totalMinutes * 0.15));
    const closingMinutes = Math.max(3, Math.round(totalMinutes * 0.15));
    const coreMinutes = totalMinutes - introMinutes - closingMinutes;

    const stages: InterviewBlueprintStage[] = [
      {
        name: "Background & Technical Trajectory",
        targetMinutes: introMinutes,
        objectives: [
          "Candidate background and project scope",
          "Ownership boundaries and primary technologies",
        ],
        focusAreas: ["Background", "Tech Stack", "Role Scope"],
      },
    ];

    if (gapAnalysis && gapAnalysis.probeObjectives.length > 0) {
      const topProbes = gapAnalysis.probeObjectives.slice(0, 4);
      const halfCore = Math.round(coreMinutes / 2);

      stages.push({
        name: "Targeted Competency & Gap Deep Dive",
        targetMinutes: halfCore,
        objectives: topProbes.slice(0, 2),
        focusAreas: gapAnalysis.missingSkills.slice(0, 3).concat(["Core Competency Validation"]),
      });

      stages.push({
        name: "System Architecture & Trade-Off Defense",
        targetMinutes: coreMinutes - halfCore,
        objectives: [
          ...topProbes.slice(2, 4),
          "High-throughput failure modes and partition tolerance",
        ],
        focusAreas: ["Architecture", "System Trade-offs", "Edge-case Handling"],
      });
    } else {
      const halfCore = Math.round(coreMinutes / 2);
      stages.push({
        name: "Core Technical Architecture",
        targetMinutes: halfCore,
        objectives: [
          `Architectural choices for ${role}`,
          "State management and concurrency patterns",
        ],
        focusAreas: ["System Design", "Architecture", "Design Patterns"],
      });
      stages.push({
        name: "Failure Modes & Production Readiness",
        targetMinutes: coreMinutes - halfCore,
        objectives: [
          "Resilience, observability, and latency optimization",
          "Trade-off decisions under production constraints",
        ],
        focusAreas: ["Reliability", "Scalability", "Production Resilience"],
      });
    }

    stages.push({
      name: "Debrief & Engineering Ownership",
      targetMinutes: closingMinutes,
      objectives: [
        "Candidate technical questions and reflections",
        "Verification of impact metrics and future outlook",
      ],
      focusAreas: ["Leadership", "Curiosity", "Impact"],
    });

    return stages;
  }
}
