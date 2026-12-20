/**
 * Veyrai DELTA — Deterministic Selection & Set-Cover Assessment Planner
 *
 * Implements:
 * - Policy-driven comparison of RoleSkillRequirement vs authorized SkillEvidence[]
 * - Exact 7-state competency classification with explicit explanations
 * - Strict guards: resumes/GitHub remain SELF_REPORTED (never sufficient),
 *   AI-assisted evidence cannot satisfy INDEPENDENT-only policies,
 *   LLMs NEVER override employer-defined mandatory policies
 * - Deterministic Greedy Set-Cover heuristic minimizing time & delivery cost
 *   while honoring mandatory constraints (no unverified claims of global optimality)
 */

import {
  DIFFICULTY_RANK,
  PROFICIENCY_RANK,
  type AssessmentMethod,
  type DifficultyLevel,
  type ProficiencyLevel,
} from "./taxonomy.ts";

export type DeltaClassificationStatus =
  | "EVIDENCE_ACCEPTED"
  | "ADDITIONAL_EVIDENCE_REQUIRED"
  | "EVIDENCE_OUTDATED"
  | "EVIDENCE_INSUFFICIENT"
  | "EVIDENCE_INCOMPATIBLE"
  | "NOT_YET_ASSESSED"
  | "HUMAN_REVIEW_REQUIRED";

export interface RoleSkillPolicyItem {
  skillId: string;
  skillSlug: string;
  displayName: string;
  minProficiency: Exclude<ProficiencyLevel, "NONE">;
  minDifficulty?: DifficultyLevel;
  requiredMethods?: AssessmentMethod[];
  mandatory?: boolean;
}

export interface RolePolicyConfig {
  id: string;
  jobTitle: string;
  requireFullReassessment: boolean;
  allowEvidenceReuse: boolean;
  maxEvidenceAgeDays: number;
  allowAiAssistedEvidence: boolean;
  mandatoryIndependentSkills: string[]; // slugs or skillIds
  rubricPolicyVersion: string;
  isApproved: boolean;
  requirements: RoleSkillPolicyItem[];
}

export interface CandidateEvidenceRecord {
  id: string;
  skillId: string;
  skillSlug?: string;
  sourceType: string;
  taskTitle: string;
  collaborationMode: "INDEPENDENT" | "AI_ASSISTED" | "SELF_REPORTED";
  difficulty: DifficultyLevel;
  evaluationMethod: AssessmentMethod;
  observedScore: number | null;
  proficiencyAwarded: ProficiencyLevel;
  isSelfReported: boolean;
  isVerified: boolean;
  humanReviewStatus: "NONE" | "PENDING" | "APPROVED" | "CHALLENGED" | "REJECTED";
  capturedAt: string | Date;
  expiresAt?: string | Date | null;
  limitations?: string;
}

export interface AssessmentModuleCandidate {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  coveredSkills: string[]; // slugs
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  estimatedCostUsd: number;
  assessmentMethod: AssessmentMethod;
  collaborationMode: "INDEPENDENT" | "AI_ASSISTED";
  isReviewed: boolean;
  transferVariantOfId?: string | null;
  transferType?: string | null;
  version: number;
}

export interface SkillDecisionExplanation {
  skillId: string;
  skillSlug: string;
  displayName: string;
  requiredProficiency: Exclude<ProficiencyLevel, "NONE">;
  classification: DeltaClassificationStatus;
  reassessmentRequired: boolean;
  acceptedEvidenceId: string | null;
  bestCandidateEvidenceId: string | null;
  observedProficiency: ProficiencyLevel;
  evidenceAgeDays: number | null;
  reason: string;
  checksEvaluated: {
    relevance: boolean;
    proficiencyMet: boolean;
    methodologyCompatible: boolean;
    difficultyMet: boolean;
    recencyMet: boolean;
    provenanceVerified: boolean;
    policyAllowsReuse: boolean;
  };
}

export interface PlannedModuleSelection {
  moduleId: string;
  moduleSlug: string;
  title: string;
  category: string;
  coveredOutstandingSkills: string[];
  allCoveredSkills: string[];
  difficulty: DifficultyLevel;
  assessmentMethod: AssessmentMethod;
  collaborationMode: "INDEPENDENT" | "AI_ASSISTED";
  estimatedMinutes: number;
  estimatedCostUsd: number;
  transferType: string | null;
  selectionReason: string;
}

export interface DeltaPlanOutput {
  roleRequirementId: string;
  jobTitle: string;
  rubricPolicyVersion: string;
  employerApprovalRequired: boolean;
  planningAlgorithm: "DETERMINISTIC_GREEDY_SET_COVER_V1";
  isPilotFullControl: boolean;
  policyDecisions: SkillDecisionExplanation[];
  acceptedEvidenceIds: string[];
  acceptedSkills: string[];
  outstandingSkills: string[];
  uncoveredSkills: string[]; // When no reviewed module exists yet for a custom skill
  selectedModules: PlannedModuleSelection[];
  reasonsForReassessment: Array<{ skillSlug: string; classification: DeltaClassificationStatus; reason: string }>;
  estimatedMinutes: number;
  estimatedFullMinutes: number;
  estimatedTimeSavedMinutes: number;
  estimatedCostUsd: number;
  estimatesNotice: string;
}

/**
 * Evaluates a candidate's authorized SkillEvidence[] against a RolePolicyConfig
 * using deterministic, auditable eligibility rules.
 */
export function evaluateEvidenceAgainstPolicy(
  policy: RolePolicyConfig,
  evidences: CandidateEvidenceRecord[],
  now = new Date()
): SkillDecisionExplanation[] {
  const nowMs = now.getTime();
  const mandatoryIndSet = new Set(
    (policy.mandatoryIndependentSkills || []).map((s) => s.trim().toLowerCase())
  );

  return policy.requirements.map((req) => {
    const reqSlug = req.skillSlug.trim().toLowerCase();
    const minDifficulty: DifficultyLevel = req.minDifficulty || "INTERMEDIATE";
    const mustBeIndependent =
      !policy.allowAiAssistedEvidence ||
      mandatoryIndSet.has(reqSlug) ||
      mandatoryIndSet.has(req.skillId.toLowerCase());

    const relevant = evidences.filter(
      (ev) =>
        ev.skillId === req.skillId ||
        String(ev.skillSlug || "").trim().toLowerCase() === reqSlug
    );

    if (policy.requireFullReassessment || !policy.allowEvidenceReuse) {
      return {
        skillId: req.skillId,
        skillSlug: req.skillSlug,
        displayName: req.displayName,
        requiredProficiency: req.minProficiency,
        classification: relevant.length === 0 ? "NOT_YET_ASSESSED" : "ADDITIONAL_EVIDENCE_REQUIRED",
        reassessmentRequired: true,
        acceptedEvidenceId: null,
        bestCandidateEvidenceId: relevant[0]?.id || null,
        observedProficiency: relevant[0]?.proficiencyAwarded || "NONE",
        evidenceAgeDays: null,
        reason: policy.requireFullReassessment
          ? "Employer policy requires full reassessment across all role competencies regardless of prior evidence."
          : "Employer policy disables prior evidence reuse for this role.",
        checksEvaluated: {
          relevance: relevant.length > 0,
          proficiencyMet: false,
          methodologyCompatible: false,
          difficultyMet: false,
          recencyMet: false,
          provenanceVerified: false,
          policyAllowsReuse: false,
        },
      };
    }

    if (relevant.length === 0) {
      return {
        skillId: req.skillId,
        skillSlug: req.skillSlug,
        displayName: req.displayName,
        requiredProficiency: req.minProficiency,
        classification: "NOT_YET_ASSESSED",
        reassessmentRequired: true,
        acceptedEvidenceId: null,
        bestCandidateEvidenceId: null,
        observedProficiency: "NONE",
        evidenceAgeDays: null,
        reason: `No verified or self-reported assessment evidence found for ${req.displayName}.`,
        checksEvaluated: {
          relevance: false,
          proficiencyMet: false,
          methodologyCompatible: false,
          difficultyMet: false,
          recencyMet: false,
          provenanceVerified: false,
          policyAllowsReuse: true,
        },
      };
    }

    // Separate disputed/pending-human-review evidence from verified evidence
    const challenged = relevant.find(
      (ev) => ev.humanReviewStatus === "CHALLENGED" || ev.humanReviewStatus === "PENDING"
    );
    const rejectedOnly = relevant.every((ev) => ev.humanReviewStatus === "REJECTED");
    if (rejectedOnly) {
      return {
        skillId: req.skillId,
        skillSlug: req.skillSlug,
        displayName: req.displayName,
        requiredProficiency: req.minProficiency,
        classification: "HUMAN_REVIEW_REQUIRED",
        reassessmentRequired: true,
        acceptedEvidenceId: null,
        bestCandidateEvidenceId: relevant[0].id,
        observedProficiency: relevant[0].proficiencyAwarded,
        evidenceAgeDays: null,
        reason: "Prior skill evidence was rejected during human verification; fresh assessment is required.",
        checksEvaluated: {
          relevance: true,
          proficiencyMet: false,
          methodologyCompatible: false,
          difficultyMet: false,
          recencyMet: false,
          provenanceVerified: false,
          policyAllowsReuse: true,
        },
      };
    }

    // Non-self-reported, non-rejected verified observations
    const verifiedObs = relevant
      .filter((ev) => !ev.isSelfReported && ev.isVerified && ev.humanReviewStatus !== "REJECTED")
      .sort((a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime());

    // Detect conflicting scores (>35 point swing across recent verified attempts at same difficulty)
    if (verifiedObs.length >= 2) {
      const scores = verifiedObs
        .slice(0, 3)
        .map((v) => v.observedScore)
        .filter((x): x is number => typeof x === "number");
      if (scores.length >= 2 && Math.max(...scores) - Math.min(...scores) >= 35) {
        return {
          skillId: req.skillId,
          skillSlug: req.skillSlug,
          displayName: req.displayName,
          requiredProficiency: req.minProficiency,
          classification: "HUMAN_REVIEW_REQUIRED",
          reassessmentRequired: true,
          acceptedEvidenceId: null,
          bestCandidateEvidenceId: verifiedObs[0].id,
          observedProficiency: verifiedObs[0].proficiencyAwarded,
          evidenceAgeDays: Math.max(0, Math.round((nowMs - new Date(verifiedObs[0].capturedAt).getTime()) / 86400_000)),
          reason: "Conflicting verified performance across recent attempts (>=35-point spread). Human review or transfer verification recommended.",
          checksEvaluated: {
            relevance: true,
            proficiencyMet: true,
            methodologyCompatible: true,
            difficultyMet: true,
            recencyMet: true,
            provenanceVerified: false,
            policyAllowsReuse: true,
          },
        };
      }
    }

    if (challenged && verifiedObs.every((v) => v.humanReviewStatus !== "APPROVED")) {
      return {
        skillId: req.skillId,
        skillSlug: req.skillSlug,
        displayName: req.displayName,
        requiredProficiency: req.minProficiency,
        classification: "HUMAN_REVIEW_REQUIRED",
        reassessmentRequired: true,
        acceptedEvidenceId: null,
        bestCandidateEvidenceId: challenged.id,
        observedProficiency: challenged.proficiencyAwarded,
        evidenceAgeDays: Math.max(0, Math.round((nowMs - new Date(challenged.capturedAt).getTime()) / 86400_000)),
        reason: "Evidence is currently flagged for human verification review before reuse.",
        checksEvaluated: {
          relevance: true,
          proficiencyMet: false,
          methodologyCompatible: true,
          difficultyMet: true,
          recencyMet: true,
          provenanceVerified: false,
          policyAllowsReuse: true,
        },
      };
    }

    // Resume / GitHub claims alone remain strictly SELF_REPORTED -> EVIDENCE_INSUFFICIENT
    if (verifiedObs.length === 0) {
      return {
        skillId: req.skillId,
        skillSlug: req.skillSlug,
        displayName: req.displayName,
        requiredProficiency: req.minProficiency,
        classification: "EVIDENCE_INSUFFICIENT",
        reassessmentRequired: true,
        acceptedEvidenceId: null,
        bestCandidateEvidenceId: relevant[0].id,
        observedProficiency: "NONE",
        evidenceAgeDays: Math.max(0, Math.round((nowMs - new Date(relevant[0].capturedAt).getTime()) / 86400_000)),
        reason: `Only unverified self-reported claims (${relevant[0].sourceType}) exist for ${req.displayName}; independent performance evidence is required.`,
        checksEvaluated: {
          relevance: true,
          proficiencyMet: false,
          methodologyCompatible: false,
          difficultyMet: false,
          recencyMet: true,
          provenanceVerified: false,
          policyAllowsReuse: true,
        },
      };
    }

    // Evaluate every verified observation cleanly to see if any passes all checks,
    // or pick the closest failure classification cleanly.
    let bestFailure: SkillDecisionExplanation | null = null;

    for (const ev of verifiedObs) {
      const capMs = new Date(ev.capturedAt).getTime();
      const ageDays = Math.max(0, Math.round((nowMs - capMs) / 86400_000));
      const isExpired =
        ageDays > policy.maxEvidenceAgeDays ||
        Boolean(ev.expiresAt && new Date(ev.expiresAt).getTime() <= nowMs);
      const colOk = !mustBeIndependent || ev.collaborationMode === "INDEPENDENT";
      const methodOk =
        !req.requiredMethods ||
        req.requiredMethods.length === 0 ||
        req.requiredMethods.includes(ev.evaluationMethod) ||
        ev.evaluationMethod === "EXECUTABLE_TEST" ||
        ev.evaluationMethod === "HUMAN_REVIEW";
      const diffOk = DIFFICULTY_RANK[ev.difficulty] >= DIFFICULTY_RANK[minDifficulty];
      const profOk = PROFICIENCY_RANK[ev.proficiencyAwarded] >= PROFICIENCY_RANK[req.minProficiency];

      if (!isExpired && colOk && methodOk && diffOk && profOk) {
        return {
          skillId: req.skillId,
          skillSlug: req.skillSlug,
          displayName: req.displayName,
          requiredProficiency: req.minProficiency,
          classification: "EVIDENCE_ACCEPTED",
          reassessmentRequired: false,
          acceptedEvidenceId: ev.id,
          bestCandidateEvidenceId: ev.id,
          observedProficiency: ev.proficiencyAwarded,
          evidenceAgeDays: ageDays,
          reason: `Accepted verified ${ev.collaborationMode.toLowerCase()} evidence (${ev.sourceType}, ${ev.proficiencyAwarded}, ${ageDays}d old) meeting policy (${policy.rubricPolicyVersion}).`,
          checksEvaluated: {
            relevance: true,
            proficiencyMet: true,
            methodologyCompatible: true,
            difficultyMet: true,
            recencyMet: true,
            provenanceVerified: true,
            policyAllowsReuse: true,
          },
        };
      }

      if (!bestFailure) {
        let classification: DeltaClassificationStatus = "ADDITIONAL_EVIDENCE_REQUIRED";
        let reason = `Observed evidence does not yet satisfy full ${req.displayName} policy.`;
        if (!colOk) {
          classification = "EVIDENCE_INCOMPATIBLE";
          reason = `Existing evidence is ${ev.collaborationMode}, whereas employer policy requires INDEPENDENT verification for ${req.displayName}.`;
        } else if (isExpired) {
          classification = "EVIDENCE_OUTDATED";
          reason = `Most recent verified evidence is ${ageDays} days old, exceeding employer max age of ${policy.maxEvidenceAgeDays} days.`;
        } else if (!methodOk) {
          classification = "EVIDENCE_INCOMPATIBLE";
          reason = `Prior assessment method (${ev.evaluationMethod}) does not match employer's required method (${req.requiredMethods?.join(", ")}).`;
        } else if (!diffOk) {
          classification = "ADDITIONAL_EVIDENCE_REQUIRED";
          reason = `Prior task difficulty (${ev.difficulty}) is below role expectation (${minDifficulty}); a higher-difficulty transfer check is required.`;
        } else if (!profOk) {
          classification = "EVIDENCE_INSUFFICIENT";
          reason = `Demonstrated proficiency (${ev.proficiencyAwarded}) is below required ${req.minProficiency}; targeted verification is required.`;
        }
        bestFailure = {
          skillId: req.skillId,
          skillSlug: req.skillSlug,
          displayName: req.displayName,
          requiredProficiency: req.minProficiency,
          classification,
          reassessmentRequired: true,
          acceptedEvidenceId: null,
          bestCandidateEvidenceId: ev.id,
          observedProficiency: ev.proficiencyAwarded,
          evidenceAgeDays: ageDays,
          reason,
          checksEvaluated: {
            relevance: true,
            proficiencyMet: profOk,
            methodologyCompatible: colOk && methodOk,
            difficultyMet: diffOk,
            recencyMet: !isExpired,
            provenanceVerified: true,
            policyAllowsReuse: true,
          },
        };
      }
    }

    return bestFailure!;
  });
}

/**
 * Deterministic Greedy Set-Cover Assessment Planner.
 * Covers all outstanding skills using reviewed assessment modules while respecting
 * collaboration mode restrictions and prioritizing lower time/cost per newly covered skill.
 */
export function buildDeltaAssessmentPlan(params: {
  policy: RolePolicyConfig;
  evidences: CandidateEvidenceRecord[];
  availableModules: AssessmentModuleCandidate[];
  pilotGroup?: "CONTROL_FULL" | "DELTA_REUSE";
  now?: Date;
}): DeltaPlanOutput {
  const { policy, evidences, availableModules, pilotGroup, now = new Date() } = params;
  const effectivePolicy: RolePolicyConfig =
    pilotGroup === "CONTROL_FULL" ? { ...policy, requireFullReassessment: true } : policy;

  const decisions = evaluateEvidenceAgainstPolicy(effectivePolicy, evidences, now);
  const accepted = decisions.filter((d) => d.classification === "EVIDENCE_ACCEPTED");
  const outstanding = decisions.filter((d) => d.reassessmentRequired);
  const mandatoryIndSet = new Set(
    (effectivePolicy.mandatoryIndependentSkills || []).map((s) => s.toLowerCase())
  );

  // Full baseline minutes if assessing all competencies via standard modules
  const allReqSlugs = new Set(effectivePolicy.requirements.map((r) => r.skillSlug));
  const reviewedModules = availableModules.filter((m) => m.isReviewed);

  const runGreedyCover = (targetSlugs: Set<string>): { selected: PlannedModuleSelection[]; uncovered: string[] } => {
    const remaining = new Set(targetSlugs);
    const selected: PlannedModuleSelection[] = [];
    const usedIds = new Set<string>();

    while (remaining.size > 0) {
      let bestMod: AssessmentModuleCandidate | null = null;
      let bestCover: string[] = [];
      let bestScore = -1;

      for (const mod of reviewedModules) {
        if (usedIds.has(mod.id)) continue;

        // Enforce employer collaboration constraint for every skill covered by this module
        const eligibleCovered = mod.coveredSkills.filter((slug) => {
          if (!remaining.has(slug)) return false;
          const mustBeInd = !effectivePolicy.allowAiAssistedEvidence || mandatoryIndSet.has(slug.toLowerCase());
          if (mustBeInd && mod.collaborationMode !== "INDEPENDENT") return false;
          return true;
        });

        if (eligibleCovered.length === 0) continue;

        const denom = Math.max(1, mod.estimatedMinutes) * (1 + Math.max(0, mod.estimatedCostUsd));
        const efficiency = eligibleCovered.length / denom;
        if (
          efficiency > bestScore ||
          (efficiency === bestScore && eligibleCovered.length > bestCover.length)
        ) {
          bestScore = efficiency;
          bestMod = mod;
          bestCover = eligibleCovered;
        }
      }

      if (!bestMod) break;

      usedIds.add(bestMod.id);
      for (const s of bestCover) remaining.delete(s);

      selected.push({
        moduleId: bestMod.id,
        moduleSlug: bestMod.slug,
        title: bestMod.title,
        category: bestMod.category,
        coveredOutstandingSkills: bestCover,
        allCoveredSkills: bestMod.coveredSkills,
        difficulty: bestMod.difficulty,
        assessmentMethod: bestMod.assessmentMethod,
        collaborationMode: bestMod.collaborationMode,
        estimatedMinutes: bestMod.estimatedMinutes,
        estimatedCostUsd: bestMod.estimatedCostUsd,
        transferType: bestMod.transferType || null,
        selectionReason: `Selected by deterministic set-cover heuristic to verify ${bestCover.length} outstanding competency(ies): ${bestCover.join(", ")}.`,
      });
    }

    return { selected, uncovered: Array.from(remaining) };
  };

  const fullCover = runGreedyCover(allReqSlugs);
  const targetOutstandingSet = new Set(outstanding.map((o) => o.skillSlug));
  const deltaCover = runGreedyCover(targetOutstandingSet);

  const estimatedMinutes = deltaCover.selected.reduce((s, m) => s + m.estimatedMinutes, 0);
  const estimatedFullMinutes = Math.max(
    estimatedMinutes,
    fullCover.selected.reduce((s, m) => s + m.estimatedMinutes, 0)
  );
  const estimatedCostUsd = Number(
    deltaCover.selected.reduce((s, m) => s + m.estimatedCostUsd, 0).toFixed(4)
  );

  return {
    roleRequirementId: effectivePolicy.id,
    jobTitle: effectivePolicy.jobTitle,
    rubricPolicyVersion: effectivePolicy.rubricPolicyVersion,
    employerApprovalRequired: !effectivePolicy.isApproved,
    planningAlgorithm: "DETERMINISTIC_GREEDY_SET_COVER_V1",
    isPilotFullControl: pilotGroup === "CONTROL_FULL",
    policyDecisions: decisions,
    acceptedEvidenceIds: accepted
      .map((a) => a.acceptedEvidenceId)
      .filter((x): x is string => Boolean(x)),
    acceptedSkills: accepted.map((a) => a.skillSlug),
    outstandingSkills: outstanding.map((o) => o.skillSlug),
    uncoveredSkills: deltaCover.uncovered,
    selectedModules: deltaCover.selected,
    reasonsForReassessment: outstanding.map((o) => ({
      skillSlug: o.skillSlug,
      classification: o.classification,
      reason: o.reason,
    })),
    estimatedMinutes,
    estimatedFullMinutes,
    estimatedTimeSavedMinutes: Math.max(0, estimatedFullMinutes - estimatedMinutes),
    estimatedCostUsd,
    estimatesNotice:
      "Durations and delivery costs are deterministic module estimates until actual assessment timing and provider traces complete.",
  };
}
