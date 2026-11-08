import type { ExtractedProject, GitHubAnalysis, ProjectIntelligence } from "../../types/index.ts";
import { AIProviderRouter } from "./aiProviderRouter.ts";

export class ProjectIntelligenceService {
  /**
   * Synthesizes resume project data, GitHub repository evidence, and candidate statements
   * into a grounded ProjectIntelligence profile that clearly distinguishes:
   * (A) Explicitly stated in resume
   * (B) Found in GitHub repo
   * (C) Inferred from technical implementation
   * (D) Supplied by candidate during interview
   * (E) Information that cannot be verified
   */
  public static async synthesizeProjectIntelligence(params: {
    project: ExtractedProject;
    githubAnalysis?: GitHubAnalysis | null;
    candidateExplanations?: string[];
    jobRequirements?: string[];
  }): Promise<ProjectIntelligence> {
    const { project, githubAnalysis, candidateExplanations = [], jobRequirements = [] } = params;

    // 1. Establish Technologies & Algorithms Grounding
    const resumeTechs = project.technologies || [];
    const repoFrameworks = githubAnalysis?.detectedFrameworks || [];
    const allTechnologies = Array.from(new Set([...resumeTechs, ...repoFrameworks]));

    const resumeAlgos = project.algorithms || [];
    const repoAlgos = githubAnalysis?.mlEvidence?.models || [];
    const allAlgorithms = Array.from(new Set([...resumeAlgos, ...repoAlgos]));

    // 2. Build Evidence References
    const evidenceReferences: ProjectIntelligence["evidenceReferences"] = [];

    // Track Resume Evidence
    if (project.description) {
      evidenceReferences.push({
        source: "RESUME",
        claim: project.description.slice(0, 180),
        verificationStatus: "PLAUSIBLE",
        notes: "Extracted directly from candidate resume project section.",
      });
    }

    if (project.candidateContribution && project.candidateContribution.length > 0) {
      for (const contrib of project.candidateContribution.slice(0, 3)) {
        evidenceReferences.push({
          source: "RESUME",
          claim: contrib,
          verificationStatus: "PLAUSIBLE",
          notes: "Self-reported candidate contribution in resume.",
        });
      }
    }

    // Track GitHub Evidence
    if (githubAnalysis && !githubAnalysis.isUnavailableOrPrivate) {
      if (githubAnalysis.primaryLanguage && githubAnalysis.primaryLanguage !== "Unknown") {
        evidenceReferences.push({
          source: "GITHUB",
          claim: `Primary language: ${githubAnalysis.primaryLanguage} with ${githubAnalysis.tree.length} tracked files`,
          verificationStatus: "VERIFIED",
          notes: "Confirmed from live GitHub repository tree and language stats.",
        });
      }

      if (githubAnalysis.detectedFrameworks.length > 0) {
        evidenceReferences.push({
          source: "GITHUB",
          claim: `Frameworks detected: ${githubAnalysis.detectedFrameworks.join(", ")}`,
          verificationStatus: "VERIFIED",
          notes: "Extracted from package.json, requirements.txt, or manifest files.",
        });
      }

      if (githubAnalysis.testSuitesFound.length > 0) {
        evidenceReferences.push({
          source: "GITHUB",
          claim: `Automated test suites: ${githubAnalysis.testSuitesFound.join(", ")}`,
          verificationStatus: "VERIFIED",
          notes: "Found test directories or CI workflows in repository.",
        });
      }

      if (githubAnalysis.mlEvidence) {
        if (githubAnalysis.mlEvidence.models.length > 0) {
          evidenceReferences.push({
            source: "GITHUB",
            claim: `ML Model Implementations: ${githubAnalysis.mlEvidence.models.join(", ")}`,
            verificationStatus: "VERIFIED",
            notes: "Verified from inspected source code files.",
          });
        }
        if (githubAnalysis.mlEvidence.preprocessing.length > 0) {
          evidenceReferences.push({
            source: "GITHUB",
            claim: `Data Preprocessing: ${githubAnalysis.mlEvidence.preprocessing.join(", ")}`,
            verificationStatus: "VERIFIED",
            notes: "Verified sampling or scaling in source files.",
          });
        }
      }
    }

    // 3. Identify Missing Information deterministically (Never hallucinate!)
    const missingInformation: string[] = [...(project.missingInformation || [])];

    if (allAlgorithms.length === 0 && (allTechnologies.includes("Python") || /learning|model|prediction|fraud|ai/i.test(project.name))) {
      missingInformation.push("Specific machine learning models or algorithms have not been verified from code or resume.");
    }
    if (!githubAnalysis || githubAnalysis.isUnavailableOrPrivate) {
      missingInformation.push("Repository code was unavailable or private; technical claims remain candidate-asserted.");
    } else if (githubAnalysis.testSuitesFound.length === 0) {
      missingInformation.push("No automated tests or regression verification suites were detected in the repository.");
    }

    // 4. Initial Deterministic Innovation & Contribution Profiling
    let noveltyLevel: "INCREMENTAL" | "PRACTICAL_IMPROVEMENT" | "HIGH_INNOVATION" | "STANDARD_CRUD" = "PRACTICAL_IMPROVEMENT";
    const innovationEvidence: string[] = [];

    const isCRUD = /crud|todo|blog|e-commerce clone|portfolio|basic/i.test(project.name + " " + project.description);
    const hasComplexML = allAlgorithms.some((a) => /xgboost|neural|transformer|bert|smote/i.test(a));
    const hasDistributed = allTechnologies.some((t) => /kafka|kubernetes|terraform|raft|grpc|redis/i.test(t));
    const hasMeasurableMetrics = Boolean(project.metrics && (Array.isArray(project.metrics) ? project.metrics.length > 0 : String(project.metrics).length > 5));

    if (isCRUD && !hasComplexML && !hasDistributed) {
      noveltyLevel = "STANDARD_CRUD";
      innovationEvidence.push("Standard architectural patterns using off-the-shelf frameworks without novel algorithmic contributions.");
    } else if (hasComplexML || hasDistributed) {
      if (hasMeasurableMetrics) {
        noveltyLevel = "HIGH_INNOVATION";
        innovationEvidence.push("Demonstrated complex specialized engineering (distributed systems/ML) with measured performance impact.");
      } else {
        noveltyLevel = "PRACTICAL_IMPROVEMENT";
        innovationEvidence.push("Engineered specialized technical components; quantitative production impact needs verbal defense.");
      }
    }

    // Candidate Contribution Analysis
    const rawContrib = project.candidateContribution;
    const claimedContributions: string[] = Array.isArray(rawContrib)
      ? rawContrib
      : typeof rawContrib === "string" && rawContrib.trim()
      ? [rawContrib.trim()]
      : [`Author and primary developer of ${project.name}`];
    const verifiedContributions: string[] = [];
    const unverifiedContributions: string[] = [];

    if (githubAnalysis && !githubAnalysis.isUnavailableOrPrivate) {
      verifiedContributions.push(`Implemented repository architecture in ${githubAnalysis.primaryLanguage}`);
      if (githubAnalysis.detectedFrameworks.length > 0) {
        verifiedContributions.push(`Integrated ${githubAnalysis.detectedFrameworks.slice(0, 3).join(", ")}`);
      }
    } else {
      unverifiedContributions.push(...claimedContributions);
    }

    let teamVsIndividual: "INDIVIDUAL" | "LEAD" | "COLLABORATOR" | "UNCLEAR" = "UNCLEAR";
    const combinedDesc = (project.name + " " + project.description).toLowerCase();
    if (combinedDesc.includes("my project") || combinedDesc.includes("i built") || combinedDesc.includes("i designed") || combinedDesc.includes("solo")) {
      teamVsIndividual = "INDIVIDUAL";
    } else if (combinedDesc.includes("led a team") || combinedDesc.includes("tech lead") || combinedDesc.includes("spearheaded")) {
      teamVsIndividual = "LEAD";
    } else if (combinedDesc.includes("we built") || combinedDesc.includes("our team") || combinedDesc.includes("contributed to")) {
      teamVsIndividual = "COLLABORATOR";
    }

    // Base fallback intelligence object
    const baseIntelligence: ProjectIntelligence = {
      projectTitle: project.name,
      problemStatement: project.problemStatement || `Addressing engineering challenges in ${project.name}`,
      solutionApproach: project.solutionApproach || project.description.slice(0, 300),
      technicalArchitecture: project.architecture || githubAnalysis?.architectureSummary || "Modular software architecture",
      technologies: allTechnologies,
      algorithms: allAlgorithms,
      implementationDetails: [
        ...(project.description ? [project.description.slice(0, 250)] : []),
        ...(githubAnalysis?.architectureSummary ? [githubAnalysis.architectureSummary] : []),
      ],
      innovation: {
        isInnovative: noveltyLevel !== "STANDARD_CRUD",
        evidence: innovationEvidence,
        summary: `Project evaluated as ${noveltyLevel.replace(/_/g, " ")}. Grounded in evidence rather than title assumptions.`,
        noveltyLevel,
      },
      candidateContribution: {
        claimed: claimedContributions,
        verifiedFromRepo: verifiedContributions,
        unverified: unverifiedContributions,
        teamVsIndividual,
      },
      technicalChallenges: [
        "Handling edge cases and failure modes under production constraints",
        "Balancing architectural simplicity with system throughput and latency",
      ],
      engineeringTradeoffs: [
        "Framework abstractions versus bespoke operational overhead",
        "Performance optimization versus implementation velocity",
      ],
      performanceEvidence: Array.isArray(project.metrics) ? project.metrics : project.metrics ? [String(project.metrics)] : [],
      deploymentDetails: [project.deploymentInfo || (githubAnalysis?.detectedFrameworks.includes("Docker Containerized") ? "Docker Containerized" : "Unspecified deployment")],
      limitations: [
        "Boundary conditions under extreme scale require direct candidate defense",
        ...(missingInformation.length > 0 ? [missingInformation[0]] : []),
      ],
      missingInformation,
      evidenceReferences,
      analysisConfidence: githubAnalysis && !githubAnalysis.isUnavailableOrPrivate ? "HIGH" : "MEDIUM",
    };

    // 5. Enhance with Deep AI Synthesis if available
    try {
      const prompt = `You are a Principal Software Architect conducting deep project intelligence on a candidate's project.
PROJECT TITLE: ${project.name}
RESUME DESCRIPTION:
${project.description || "None provided"}
ALGORITHMS IN RESUME: ${resumeAlgos.join(", ") || "None"}
METRICS IN RESUME: ${Array.isArray(project.metrics) ? project.metrics.join("; ") : project.metrics || "None"}
GITHUB REPOSITORY: ${githubAnalysis?.owner ? `${githubAnalysis.owner}/${githubAnalysis.repoName}` : "Not provided or private"}
GITHUB PRIMARY LANGUAGE: ${githubAnalysis?.primaryLanguage || "Unknown"}
GITHUB FRAMEWORKS: ${githubAnalysis?.detectedFrameworks.join(", ") || "None"}
TEST SUITES FOUND: ${githubAnalysis?.testSuitesFound.join(", ") || "None"}

INSTRUCTIONS:
1. Distinguish strictly between:
   (A) Explicit facts in resume
   (B) Verified repo evidence
   (C) Inferred details (must be labeled as inference, never claimed as fact!)
   (D) Missing information
2. If this is an ML project called "Credit Card Fraud Detection" but no algorithm is proven, DO NOT invent Random Forest/XGBoost. Explicitly flag what is unverified!
3. Evaluate whether there is genuine innovation vs standard CRUD boilerplate.
Respond strictly in JSON matching this schema:
{
  "problemStatement": "concise problem statement",
  "solutionApproach": "actual solution approach",
  "technicalArchitecture": "high-level architecture",
  "innovationSummary": "objective innovation evaluation",
  "noveltyLevel": "INCREMENTAL | PRACTICAL_IMPROVEMENT | HIGH_INNOVATION | STANDARD_CRUD",
  "technicalChallenges": ["challenge 1", "challenge 2"],
  "engineeringTradeoffs": ["tradeoff 1", "tradeoff 2"]
}`;

      const aiRes = await AIProviderRouter.executeChat({
        task: "STANDARD_INTERVIEW_TURN",
        systemPrompt: "You are an elite, highly objective engineering reviewer. Never fabricate technical claims.",
        userPrompt: prompt,
        temperature: 0.2,
        maxTokens: 1000,
        jsonMode: true,
      });

      const parsed = JSON.parse(aiRes.content.replace(/```json|```/g, "").trim());
      if (parsed.problemStatement) baseIntelligence.problemStatement = parsed.problemStatement;
      if (parsed.solutionApproach) baseIntelligence.solutionApproach = parsed.solutionApproach;
      if (parsed.technicalArchitecture) baseIntelligence.technicalArchitecture = parsed.technicalArchitecture;
      if (parsed.innovationSummary) baseIntelligence.innovation.summary = parsed.innovationSummary;
      if (parsed.noveltyLevel) baseIntelligence.innovation.noveltyLevel = parsed.noveltyLevel;
      if (Array.isArray(parsed.technicalChallenges) && parsed.technicalChallenges.length > 0) {
        baseIntelligence.technicalChallenges = parsed.technicalChallenges;
      }
      if (Array.isArray(parsed.engineeringTradeoffs) && parsed.engineeringTradeoffs.length > 0) {
        baseIntelligence.engineeringTradeoffs = parsed.engineeringTradeoffs;
      }
    } catch (e: any) {
      console.warn("[ProjectIntelligenceService] AI synthesis fallback to deterministic analysis:", e.message);
    }

    return baseIntelligence;
  }
}
