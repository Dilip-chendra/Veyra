"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Building,
  CheckCircle2,
  Code2,
  FileText,
  HelpCircle,
  Layers,
  Link2,
  Loader2,
  Lock,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Upload,
  User,
  Workflow,
  AlertCircle,
  Video,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  Share2,
  Camera,
  Check,
  Copy,
  Image as ImageIcon,
} from "lucide-react";
import { CareerEligibilityResult } from "@/types/careers";

const PROGRAMMING_OPTIONS = ["Python", "JavaScript", "TypeScript", "Java", "C++", "Go", "SQL", "Rust"];
const AI_CONCEPTS_OPTIONS = [
  "Machine Learning",
  "Deep Learning",
  "NLP",
  "Generative AI",
  "LLMs",
  "Prompt Engineering",
  "Embeddings",
  "RAG",
  "AI Agents",
  "Tool Calling",
  "Speech AI",
  "AI Evaluation",
];
const AI_TOOLS_OPTIONS = [
  "ChatGPT",
  "Claude",
  "Gemini",
  "Google AI Studio",
  "GitHub Copilot",
  "Cursor",
  "VS Code AI tools",
  "Perplexity",
  "Ollama",
];

function normalizeAnyLink(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  let val = raw.trim();
  if (!val) return "";

  // If handle like @name
  if (val.startsWith("@")) {
    val = val.replace(/^@+/, "");
  }

  // If in/name
  if (val.startsWith("in/")) {
    return `https://www.linkedin.com/${val}`;
  }

  // Prepend https:// if it looks like a domain without scheme (e.g. lnkd.in/..., x.com/..., linkedin.com/...)
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(val) && !/^https?:\/\//i.test(val)) {
    return `https://${val}`;
  }

  return val;
}

const normalizeLinkedInUrl = normalizeAnyLink;
const normalizeUrl = normalizeAnyLink;

export default function CareerApplyPage() {
  const router = useRouter();

  // Current Step: 1 to 6
  const [step, setStep] = useState<number>(1);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Eligibility state (Profile creation and social proof required)
  const [eligibility, setEligibility] = useState<CareerEligibilityResult>({
    isAuthenticated: false,
    hasProfile: false,
    user: null,
    interviewCount: 0,
    completedInterviews: [],
    isEligible: false,
    requiredCount: 1,
  });

  // Step 1: Personal Info
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("India");
  const [city, setCity] = useState("");
  const [linkedInUrl, setLinkedInUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [otherProfileUrl, setOtherProfileUrl] = useState("");

  // Step 2: Education
  const [highestEducation, setHighestEducation] = useState("Bachelor's Degree");
  const [degree, setDegree] = useState("B.Tech / B.E.");
  const [branch, setBranch] = useState("Computer Science");
  const [college, setCollege] = useState("");
  const [graduationYear, setGraduationYear] = useState("2026");
  const [currentYear, setCurrentYear] = useState("3rd Year");
  const [educationStatus, setEducationStatus] = useState<"CURRENT_STUDENT" | "GRADUATE">("CURRENT_STUDENT");
  const [cgpa, setCgpa] = useState("");

  // Step 3: Skills
  const [programmingLanguages, setProgrammingLanguages] = useState<string[]>(["Python", "TypeScript"]);
  const [aiMlConcepts, setAiMlConcepts] = useState<string[]>(["LLMs", "AI Agents", "Prompt Engineering"]);
  const [aiTools, setAiTools] = useState<string[]>(["ChatGPT", "Cursor", "Claude"]);
  const [familiarityLevel, setFamiliarityLevel] = useState<"BEGINNER" | "INTERMEDIATE" | "ADVANCED">("INTERMEDIATE");

  // Step 4: Projects
  const [projects, setProjects] = useState<
    Array<{
      name: string;
      description: string;
      problemSolved: string;
      techStack: string;
      aiTechUsed: string;
      contribution: string;
      githubUrl: string;
      liveUrl: string;
    }>
  >([
    {
      name: "",
      description: "",
      problemSolved: "",
      techStack: "",
      aiTechUsed: "",
      contribution: "",
      githubUrl: "",
      liveUrl: "",
    },
  ]);

  // Step 5: Product Analysis (Core Assessment)
  const [mostImportantProblems, setMostImportantProblems] = useState("");
  const [bugsAndDefects, setBugsAndDefects] = useState("");
  const [userExperience, setUserExperience] = useState("");
  const [aiBehavior, setAiBehavior] = useState("");
  const [missingFeatures, setMissingFeatures] = useState("");
  const [agenticOpportunities, setAgenticOpportunities] = useState("");
  const [technicalImprovements, setTechnicalImprovements] = useState("");
  const [prioritizationTop3, setPrioritizationTop3] = useState("");
  const [evidenceLink, setEvidenceLink] = useState("");
  const [evidenceNotes, setEvidenceNotes] = useState("");

  // Step 6: Thought Questions, Resume & Consent
  const [whyAgenticAi, setWhyAgenticAi] = useState("");
  const [admiredAiProduct, setAdmiredAiProduct] = useState("");
  const [singleImmediateImprovement, setSingleImmediateImprovement] = useState("");
  const [difficultProblemSolved, setDifficultProblemSolved] = useState("");
  const [aiToolVerificationMethod, setAiToolVerificationMethod] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");
  const [resumeFileName, setResumeFileName] = useState("");
  const [consentAccurate, setConsentAccurate] = useState(false);
  const [consentProcess, setConsentProcess] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);

  // Dual Verification Pathway: Option A (Interview) vs Option B (Social Media Advocacy Proof)
  const [verificationPathway, setVerificationPathway] = useState<"INTERVIEW" | "SOCIAL_PROOF">("INTERVIEW");
  const [socialPlatform, setSocialPlatform] = useState<string>("LinkedIn");
  const [socialPostUrl, setSocialPostUrl] = useState<string>("");
  const [socialProofFileName, setSocialProofFileName] = useState<string>("");
  const [socialProofBase64, setSocialProofBase64] = useState<string>("");
  const [isCopiedPostTemplate, setIsCopiedPostTemplate] = useState<boolean>(false);

  // Auto-restore draft from localStorage on mount
  useEffect(() => {
    try {
      const rawDraft = localStorage.getItem("veyrai_career_apply_draft_v1");
      if (rawDraft) {
        const draft = JSON.parse(rawDraft);
        if (draft.fullName) setFullName(draft.fullName);
        if (draft.email) setEmail(draft.email);
        if (draft.phone) setPhone(draft.phone);
        if (draft.country) setCountry(draft.country);
        if (draft.city) setCity(draft.city);
        if (draft.linkedInUrl) setLinkedInUrl(draft.linkedInUrl);
        if (draft.githubUrl) setGithubUrl(draft.githubUrl);
        if (draft.portfolioUrl) setPortfolioUrl(draft.portfolioUrl);
        if (draft.otherProfileUrl) setOtherProfileUrl(draft.otherProfileUrl);
        if (draft.highestEducation) setHighestEducation(draft.highestEducation);
        if (draft.degree) setDegree(draft.degree);
        if (draft.branch) setBranch(draft.branch);
        if (draft.college) setCollege(draft.college);
        if (draft.graduationYear) setGraduationYear(draft.graduationYear);
        if (draft.currentYear) setCurrentYear(draft.currentYear);
        if (draft.educationStatus) setEducationStatus(draft.educationStatus);
        if (draft.cgpa) setCgpa(draft.cgpa);
        if (draft.programmingLanguages?.length) setProgrammingLanguages(draft.programmingLanguages);
        if (draft.aiMlConcepts?.length) setAiMlConcepts(draft.aiMlConcepts);
        if (draft.aiTools?.length) setAiTools(draft.aiTools);
        if (draft.familiarityLevel) setFamiliarityLevel(draft.familiarityLevel);
        if (draft.projects?.length) setProjects(draft.projects);
        if (draft.mostImportantProblems) setMostImportantProblems(draft.mostImportantProblems);
        if (draft.bugsAndDefects) setBugsAndDefects(draft.bugsAndDefects);
        if (draft.userExperience) setUserExperience(draft.userExperience);
        if (draft.aiBehavior) setAiBehavior(draft.aiBehavior);
        if (draft.missingFeatures) setMissingFeatures(draft.missingFeatures);
        if (draft.agenticOpportunities) setAgenticOpportunities(draft.agenticOpportunities);
        if (draft.technicalImprovements) setTechnicalImprovements(draft.technicalImprovements);
        if (draft.prioritizationTop3) setPrioritizationTop3(draft.prioritizationTop3);
        if (draft.evidenceLink) setEvidenceLink(draft.evidenceLink);
        if (draft.evidenceNotes) setEvidenceNotes(draft.evidenceNotes);
        if (draft.whyAgenticAi) setWhyAgenticAi(draft.whyAgenticAi);
        if (draft.admiredAiProduct) setAdmiredAiProduct(draft.admiredAiProduct);
        if (draft.singleImmediateImprovement) setSingleImmediateImprovement(draft.singleImmediateImprovement);
        if (draft.difficultProblemSolved) setDifficultProblemSolved(draft.difficultProblemSolved);
        if (draft.aiToolVerificationMethod) setAiToolVerificationMethod(draft.aiToolVerificationMethod);
        if (draft.resumeUrl) setResumeUrl(draft.resumeUrl);
        if (draft.verificationPathway) setVerificationPathway(draft.verificationPathway);
        if (draft.socialPlatform) setSocialPlatform(draft.socialPlatform);
        if (draft.socialPostUrl) setSocialPostUrl(draft.socialPostUrl);
        if (draft.socialProofFileName) setSocialProofFileName(draft.socialProofFileName);
        if (draft.socialProofBase64) setSocialProofBase64(draft.socialProofBase64);
        setDraftRestored(true);
      }
    } catch (e) {
      // Non-fatal localStorage error
    }
  }, []);

  // Auto-save draft changes to localStorage
  useEffect(() => {
    try {
      const draft = {
        fullName,
        email,
        phone,
        country,
        city,
        linkedInUrl,
        githubUrl,
        portfolioUrl,
        otherProfileUrl,
        highestEducation,
        degree,
        branch,
        college,
        graduationYear,
        currentYear,
        educationStatus,
        cgpa,
        programmingLanguages,
        aiMlConcepts,
        aiTools,
        familiarityLevel,
        projects,
        mostImportantProblems,
        bugsAndDefects,
        userExperience,
        aiBehavior,
        missingFeatures,
        agenticOpportunities,
        technicalImprovements,
        prioritizationTop3,
        evidenceLink,
        evidenceNotes,
        whyAgenticAi,
        admiredAiProduct,
        singleImmediateImprovement,
        difficultProblemSolved,
        aiToolVerificationMethod,
        resumeUrl,
        verificationPathway,
        socialPlatform,
        socialPostUrl,
        socialProofFileName,
        socialProofBase64,
      };
      localStorage.setItem("veyrai_career_apply_draft_v1", JSON.stringify(draft));
    } catch (e) {
      // Non-fatal
    }
  }, [
    fullName,
    email,
    phone,
    country,
    city,
    linkedInUrl,
    githubUrl,
    portfolioUrl,
    otherProfileUrl,
    highestEducation,
    degree,
    branch,
    college,
    graduationYear,
    currentYear,
    educationStatus,
    cgpa,
    programmingLanguages,
    aiMlConcepts,
    aiTools,
    familiarityLevel,
    projects,
    mostImportantProblems,
    bugsAndDefects,
    userExperience,
    aiBehavior,
    missingFeatures,
    agenticOpportunities,
    technicalImprovements,
    prioritizationTop3,
    evidenceLink,
    evidenceNotes,
    whyAgenticAi,
    admiredAiProduct,
    singleImmediateImprovement,
    difficultProblemSolved,
    aiToolVerificationMethod,
    resumeUrl,
    verificationPathway,
    socialPlatform,
    socialPostUrl,
    socialProofFileName,
    socialProofBase64,
  ]);

  const [isCheckingEligibility, setIsCheckingEligibility] = useState<boolean>(false);

  const refreshEligibility = useCallback((emailToCheck?: string) => {
    setIsCheckingEligibility(true);
    const targetEmail = (emailToCheck || email || "").trim();
    const query = targetEmail ? `?email=${encodeURIComponent(targetEmail)}` : "";
    fetch(`/api/careers/eligibility${query}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CareerEligibilityResult | null) => {
        if (data) {
          setEligibility(data);
          if (data.user?.name && !fullName) setFullName(data.user.name);
          if (data.user?.email && !email) setEmail(data.user.email);
        }
      })
      .catch(() => {})
      .finally(() => {
        setIsCheckingEligibility(false);
      });
  }, [email, fullName]);

  // Fetch candidate eligibility and auto-fill profile on mount
  useEffect(() => {
    refreshEligibility();
  }, [refreshEligibility]);

  const handleToggleArray = (arr: string[], item: string, setter: (val: string[]) => void) => {
    if (arr.includes(item)) {
      setter(arr.filter((i) => i !== item));
    } else {
      setter([...arr, item]);
    }
  };

  const handleAddProject = () => {
    if (projects.length >= 5) return;
    setProjects([
      ...projects,
      {
        name: "",
        description: "",
        problemSolved: "",
        techStack: "",
        aiTechUsed: "",
        contribution: "",
        githubUrl: "",
        liveUrl: "",
      },
    ]);
  };

  const handleRemoveProject = (index: number) => {
    setProjects(projects.filter((_, i) => i !== index));
  };

  const handleProjectChange = (index: number, field: string, value: string) => {
    const updated = [...projects];
    (updated[index] as any)[field] = value;
    setProjects(updated);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage("Resume file exceeds 5MB limit. Please upload a smaller file or provide a link.");
        return;
      }
      setResumeFileName(file.name);
      setErrorMessage("");
    }
  };

  const handlePhotoProofUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setErrorMessage("Proof photo exceeds 5MB limit. Please upload a smaller image.");
        return;
      }
      setSocialProofFileName(file.name);
      setErrorMessage("");
      const reader = new FileReader();
      reader.onload = () => {
        setSocialProofBase64(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveProofPhoto = () => {
    setSocialProofFileName("");
    setSocialProofBase64("");
  };

  const copyPostTemplate = () => {
    const template = `I just tested Veyrai (https://veyrai.world), an interactive voice AI interview platform with real-time verbal technical questions and adaptive feedback!

Check it out if you're preparing for tech interviews: https://veyrai.world
#Veyrai #AI #TechInterviews #SoftwareEngineering #CareerGrowth`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(template);
      setIsCopiedPostTemplate(true);
      setTimeout(() => setIsCopiedPostTemplate(false), 2500);
    }
  };

  // Step Validation
  const validateCurrentStep = (): boolean => {
    setErrorMessage("");
    if (step === 1) {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setErrorMessage("Please enter your full name.");
        return false;
      }
      if (!email.trim() || !email.includes("@")) {
        setErrorMessage("Please enter a valid email address.");
        return false;
      }
      if (!phone.trim() || phone.trim().length < 7) {
        setErrorMessage("Please enter a valid phone number.");
        return false;
      }
      if (!city.trim()) {
        setErrorMessage("Please specify your current city.");
        return false;
      }
    } else if (step === 2) {
      if (!college.trim()) {
        setErrorMessage("Please enter your college or university name.");
        return false;
      }
      if (!branch.trim()) {
        setErrorMessage("Please specify your branch or specialization.");
        return false;
      }
    } else if (step === 4) {
      for (let i = 0; i < projects.length; i++) {
        const p = projects[i];
        const hasAnyContent =
          p.name.trim() ||
          p.description.trim() ||
          p.problemSolved.trim() ||
          p.techStack.trim() ||
          p.aiTechUsed.trim() ||
          p.contribution.trim() ||
          p.githubUrl.trim() ||
          p.liveUrl.trim();

        if (hasAnyContent) {
          if (!p.name.trim()) {
            setErrorMessage(`Project 0${i + 1}: Please enter the project name.`);
            return false;
          }
          if (!p.problemSolved.trim()) {
            setErrorMessage(`Project 0${i + 1}: Please specify the problem solved.`);
            return false;
          }
          if (!p.description.trim()) {
            setErrorMessage(`Project 0${i + 1}: Please enter the project description.`);
            return false;
          }
          if (!p.techStack.trim()) {
            setErrorMessage(`Project 0${i + 1}: Please specify the technologies used.`);
            return false;
          }
          if (!p.contribution.trim()) {
            setErrorMessage(`Project 0${i + 1}: Your personal contribution is required. Please explain what you personally built or engineered.`);
            return false;
          }
        }
      }
    } else if (step === 5) {
      if (!mostImportantProblems.trim() || mostImportantProblems.trim().length < 15) {
        setErrorMessage("Please describe the most important problems you found in detail (Section A).");
        return false;
      }
      if (!bugsAndDefects.trim()) {
        setErrorMessage("Please document bugs or unexpected behavior encountered (Section B).");
        return false;
      }
      if (!userExperience.trim()) {
        setErrorMessage("Please detail user experience observations (Section C).");
        return false;
      }
      if (!aiBehavior.trim()) {
        setErrorMessage("Please detail your observations regarding the AI interviewer (Section D).");
        return false;
      }
      if (!missingFeatures.trim()) {
        setErrorMessage("Please specify missing functionality or platform gaps (Section E).");
        return false;
      }
      if (!agenticOpportunities.trim()) {
        setErrorMessage("Please describe opportunities for autonomous agentic AI (Section F).");
        return false;
      }
      if (!technicalImprovements.trim()) {
        setErrorMessage("Please propose technical and architectural improvements (Section G).");
        return false;
      }
      if (!prioritizationTop3.trim()) {
        setErrorMessage("Please summarize your top 3 prioritized changes and rationale (Section H).");
        return false;
      }
    } else if (step === 6) {
      if (!eligibility.hasProfile) {
        setErrorMessage(
          "Mandatory requirement: Candidate profile required. Please create an account on Veyrai with your application email before submitting."
        );
        return false;
      }
      const hasProof = Boolean(socialPostUrl.trim() || socialProofBase64 || socialProofFileName);
      if (!hasProof) {
        setErrorMessage(
          "Social media post or proof required. Please share a post about Veyrai (LinkedIn, Twitter / X, Instagram, etc.) and provide the post link or proof screenshot."
        );
        return false;
      }
      if (!whyAgenticAi.trim() || !admiredAiProduct.trim() || !singleImmediateImprovement.trim()) {
        setErrorMessage("Please answer all thought questions before submitting.");
        return false;
      }
      if (!difficultProblemSolved.trim() || !aiToolVerificationMethod.trim()) {
        setErrorMessage("Please share a difficult problem solved and how you verify AI outputs.");
        return false;
      }
      if (!resumeUrl && !resumeFileName) {
        setErrorMessage("Please provide a resume document or a public resume link.");
        return false;
      }
      if (!consentAccurate || !consentProcess) {
        setErrorMessage("Please acknowledge the consent checkboxes to proceed.");
        return false;
      }
    }
    return true;
  };

  const handleNext = () => {
    if (validateCurrentStep()) {
      if (step === 1 || step === 5) {
        refreshEligibility(email);
      }
      setStep((prev) => Math.min(prev + 1, 6));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handlePrev = () => {
    setErrorMessage("");
    setStep((prev) => Math.max(prev - 1, 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async () => {
    if (!validateCurrentStep()) return;

    if (!eligibility.hasProfile) {
      setErrorMessage(
        "Mandatory requirement: Candidate profile required. Please create an account on Veyrai with your application email before submitting."
      );
      return;
    }

    const hasProof = Boolean(socialPostUrl.trim() || socialProofBase64 || socialProofFileName);
    if (!hasProof) {
      setErrorMessage(
        "Social media post or proof required. Please provide a post link or upload a proof screenshot."
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMessage("");

    const activeProjects = projects.filter((p) => p.name.trim() !== "");

    // Verify each active project has personal contribution filled
    for (let i = 0; i < activeProjects.length; i++) {
      const p = activeProjects[i];
      if (!p.contribution || !p.contribution.trim()) {
        setStep(4);
        setErrorMessage(
          `Project 0${i + 1}: Your personal contribution is required (Step 4). Please explain what you personally built or engineered.`
        );
        setIsSubmitting(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    const cleanLinkedIn = normalizeLinkedInUrl(linkedInUrl);
    const cleanGithub = normalizeUrl(githubUrl);
    const cleanPortfolio = normalizeUrl(portfolioUrl);
    const cleanOther = normalizeUrl(otherProfileUrl);
    const cleanSocialPost = normalizeUrl(socialPostUrl);

    const socialProofPayload = {
      platform: socialPlatform,
      postUrl: cleanSocialPost,
      proofPhotoFileName: socialProofFileName || undefined,
      proofPhotoBase64: socialProofBase64 || undefined,
    };

    const payload = {
      personalInfo: {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        country: country.trim(),
        city: city.trim(),
        linkedInUrl: cleanLinkedIn || undefined,
        githubUrl: cleanGithub || undefined,
        portfolioUrl: cleanPortfolio || undefined,
        otherProfileUrl: cleanOther || undefined,
      },
      education: {
        highestEducation,
        degree,
        branch,
        college,
        graduationYear,
        currentYear,
        status: educationStatus,
        cgpa: cgpa.trim() || undefined,
      },
      skills: {
        programmingLanguages,
        aiMlConcepts,
        aiTools,
        familiarityLevel,
      },
      projects: activeProjects.map((p) => ({
        ...p,
        githubUrl: normalizeUrl(p.githubUrl) || undefined,
        liveUrl: normalizeUrl(p.liveUrl) || undefined,
      })),
      productAnalysis: {
        mostImportantProblems: mostImportantProblems.trim(),
        bugsAndDefects: bugsAndDefects.trim(),
        userExperience: userExperience.trim(),
        aiBehavior: aiBehavior.trim(),
        missingFeatures: missingFeatures.trim(),
        agenticOpportunities: agenticOpportunities.trim(),
        technicalImprovements: technicalImprovements.trim(),
        prioritizationTop3: prioritizationTop3.trim(),
        evidenceLink: normalizeUrl(evidenceLink) || undefined,
        evidenceNotes: evidenceNotes.trim() || undefined,
      },
      thoughtQuestions: {
        whyAgenticAi: whyAgenticAi.trim(),
        admiredAiProduct: admiredAiProduct.trim(),
        singleImmediateImprovement: singleImmediateImprovement.trim(),
        difficultProblemSolved: difficultProblemSolved.trim(),
        aiToolVerificationMethod: aiToolVerificationMethod.trim(),
      },
      socialProof: socialProofPayload,
      resumeUrl: normalizeUrl(resumeUrl) || undefined,
      resumeFileName: resumeFileName || undefined,
      consentAccurate,
      consentProcess,
    };

    try {
      const res = await fetch("/api/careers/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.step && typeof data.step === "number") {
          setStep(data.step);
        }
        throw new Error(data.error || "Submission failed. Please review your responses.");
      }

      // Clear draft on confirmed successful persistence
      try {
        localStorage.removeItem("veyrai_career_apply_draft_v1");
      } catch (e) {}

      // Success redirect to confirmation page
      router.push(
        `/careers/application-submitted?id=${data.applicationId}&verified=${data.interviewVerification}&count=${data.interviewCount}&method=${data.verificationMethod || ""}`
      );
    } catch (err: any) {
      const msg = err.message || "An unexpected error occurred. Please try again.";
      setErrorMessage(msg);
      if (msg.includes("Step 1") || msg.includes("LinkedIn") || msg.includes("GitHub") || msg.includes("personalInfo")) {
        setStep(1);
      } else if (msg.includes("Step 2")) {
        setStep(2);
      } else if (msg.includes("Step 3")) {
        setStep(3);
      } else if (msg.includes("Step 4") || msg.includes("contribution") || msg.includes("Project")) {
        setStep(4);
      } else if (msg.includes("Step 5")) {
        setStep(5);
      }
      setIsSubmitting(false);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const getWordCount = (text: string) => {
    const trimmed = text.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  };

  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-24">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between gap-4 mb-8">
          <Link
            href="/careers/agentic-ai-engineer-intern"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Role Details</span>
          </Link>
          <div className="text-xs font-mono text-rose-400 font-semibold">
            STATUS: PERMANENTLY CLOSED
          </div>
        </div>

        {/* Permanent Closure Notice Card */}
        <div className="p-8 sm:p-12 rounded-3xl bg-slate-900/80 border border-white/10 text-center space-y-6 shadow-2xl backdrop-blur-md mb-8">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-lg shadow-amber-500/10">
            <Lock className="w-8 h-8" />
          </div>

          <div className="space-y-3 max-w-xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-300 border border-rose-500/20">
              <span className="w-2 h-2 rounded-full bg-rose-400" />
              <span>APPLICATIONS PERMANENTLY CLOSED</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Applications for this Role are Permanently Closed
            </h1>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              The application window for the Agentic AI Engineer Intern position has officially concluded. We are not accepting further applications or inquiries for this role.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/60 border border-white/5 max-w-lg mx-auto text-xs text-slate-400 leading-relaxed text-left space-y-2">
            <div className="font-semibold text-slate-200">What does this mean?</div>
            <p>• The application gateway has been locked and incoming submissions are rejected.</p>
            <p>• Candidate submissions are no longer received via email or database queues.</p>
            <p>• You can discover active opportunities on the Veyrai Jobs &amp; Internships portal.</p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/jobs"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-all shadow-lg shadow-indigo-600/25"
            >
              <span>Explore Tech Jobs &amp; Internships</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-white/10 font-semibold text-sm transition-all"
            >
              <span>Return Home</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );

  // Unreachable fallback for unused variables below
  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100 selection:bg-indigo-500/30 selection:text-indigo-200">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-24">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center justify-between gap-4 mb-8">
          <Link
            href="/careers/agentic-ai-engineer-intern"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Role Details</span>
          </Link>
          <div className="text-xs font-mono text-indigo-400 font-semibold">
            STAGE 01 • APPLICATION &amp; INVESTIGATION
          </div>
        </div>

        {/* Step Progress Tracker */}
        <div className="mb-10 p-4 sm:p-6 rounded-2xl bg-slate-900/60 border border-white/5 backdrop-blur-sm space-y-4">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-white font-semibold">STEP {step} OF 6</span>
            <span className="text-slate-400">
              {step === 1 && "Personal Profile"}
              {step === 2 && "Education Background"}
              {step === 3 && "AI & Technical Skills"}
              {step === 4 && "Projects (Optional)"}
              {step === 5 && "Veyrai Product Investigation"}
              {step === 6 && "Thought Questions & Submission"}
            </span>
          </div>

          <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-indigo-500 h-full transition-all duration-300 ease-out"
              style={{ width: `${(step / 6) * 100}%` }}
            />
          </div>

          <div className="hidden sm:grid grid-cols-6 gap-2 text-[11px] font-mono text-slate-500 pt-1">
            <span className={step >= 1 ? "text-indigo-300 font-semibold" : ""}>01 Profile</span>
            <span className={step >= 2 ? "text-indigo-300 font-semibold" : ""}>02 Background</span>
            <span className={step >= 3 ? "text-indigo-300 font-semibold" : ""}>03 AI Skills</span>
            <span className={step >= 4 ? "text-indigo-300 font-semibold" : ""}>04 Projects</span>
            <span className={step >= 5 ? "text-indigo-300 font-semibold" : ""}>05 Investigation</span>
            <span className={step >= 6 ? "text-indigo-300 font-semibold" : ""}>06 Submit</span>
          </div>
        </div>

        {/* Form Container */}
        <div className="p-6 sm:p-10 rounded-2xl bg-slate-900/40 border border-white/5 space-y-8">
          {/* Draft Restored Banner */}
          {draftRestored && !errorMessage && (
            <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/20 flex items-center justify-between text-indigo-300 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
                <span>Restored your saved application draft from this device.</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.removeItem("veyrai_career_apply_draft_v1");
                    setDraftRestored(false);
                  } catch (e) {}
                }}
                className="text-[11px] text-slate-400 hover:text-slate-200 underline"
              >
                Clear draft
              </button>
            </div>
          )}

          {/* Error Banner */}
          {errorMessage && (
            <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/30 space-y-2 text-rose-200 text-xs sm:text-sm">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMessage}</span>
              </div>
              <div className="flex flex-wrap items-center gap-4 pl-7 text-xs">
                {(errorMessage.includes("Step 4") || errorMessage.includes("contribution") || errorMessage.includes("Project")) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStep(4);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="text-indigo-400 hover:text-indigo-300 font-semibold underline underline-offset-4"
                  >
                    Go to Step 04: Projects to edit &rarr;
                  </button>
                )}
                <Link
                  href="/contact"
                  className="text-slate-400 hover:text-white transition-colors"
                >
                  Need help? Contact support
                </Link>
              </div>
            </div>
          )}

          {/* STEP 1: Personal Profile */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-bold text-white">Candidate Information</h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Provide your contact details so our recruitment team can reach you.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Full Name *</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Alex Mercer"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Email Address *</label>
                    {email && email.includes("@") && (
                      <span className="text-[10px] font-mono">
                        {isCheckingEligibility ? (
                          <span className="text-slate-400">Verifying account...</span>
                        ) : eligibility.hasProfile ? (
                          <span className="text-emerald-400 font-semibold">✓ Veyrai Profile Found</span>
                        ) : (
                          <span className="text-amber-400 font-semibold">⚠️ Profile Not Found</span>
                        )}
                      </span>
                    )}
                  </div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => {
                      if (email && email.includes("@")) {
                        refreshEligibility(email);
                      }
                    }}
                    placeholder="alex@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                  {email && email.includes("@") && !isCheckingEligibility && !eligibility.hasProfile && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 space-y-1.5">
                      <p>
                        ⚠️ <strong>Profile creation is mandatory:</strong> No Veyrai account was found for <span className="text-white font-mono">{email}</span>. You must create an account on Veyrai before submitting your internship application.
                      </p>
                      <div className="flex items-center gap-3 pt-0.5">
                        <a
                          href={`/signup?email=${encodeURIComponent(email)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
                        >
                          <span>Sign Up / Create Profile on Veyrai (1 min)</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => refreshEligibility(email)}
                          className="text-xs text-slate-400 hover:text-white underline"
                        >
                          I Signed Up — Recheck
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Phone Number *</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">City &amp; Country *</label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="Country"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">LinkedIn URL</label>
                    <span className="text-[10px] text-slate-400 font-mono">e.g. linkedin.com/in/username</span>
                  </div>
                  <input
                    type="text"
                    value={linkedInUrl}
                    onChange={(e) => setLinkedInUrl(e.target.value)}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val) setLinkedInUrl(normalizeLinkedInUrl(val));
                    }}
                    placeholder="https://linkedin.com/in/username"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">GitHub URL</label>
                    <span className="text-[10px] text-slate-400 font-mono">e.g. github.com/username</span>
                  </div>
                  <input
                    type="text"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val) setGithubUrl(normalizeUrl(val));
                    }}
                    placeholder="https://github.com/username"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-300">Portfolio or Personal Website (Optional)</label>
                    <span className="text-[10px] text-slate-400 font-mono">e.g. yourname.dev</span>
                  </div>
                  <input
                    type="text"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    onBlur={(e) => {
                      const val = e.target.value.trim();
                      if (val) setPortfolioUrl(normalizeUrl(val));
                    }}
                    placeholder="https://yourportfolio.dev"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: Education */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-bold text-white">Education &amp; Academic Background</h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Open to students, fresh graduates, and self-taught developers. Degrees are not mandatory.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Highest Education *</label>
                  <select
                    value={highestEducation}
                    onChange={(e) => setHighestEducation(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="Bachelor's Degree">Bachelor&apos;s Degree (B.Tech, B.E., B.Sc, BCA)</option>
                    <option value="Master's Degree">Master&apos;s Degree (M.Tech, M.Sc, MCA)</option>
                    <option value="Diploma">Diploma / Polytechnic</option>
                    <option value="High School">High School (12th Grade)</option>
                    <option value="Self-Taught">Self-Taught / Non-Traditional</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Degree / Program Title *</label>
                  <input
                    type="text"
                    value={degree}
                    onChange={(e) => setDegree(e.target.value)}
                    placeholder="e.g. B.Tech in CSE"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Branch / Specialization *</label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="e.g. Artificial Intelligence, Computer Science"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">College / University Name *</label>
                  <input
                    type="text"
                    value={college}
                    onChange={(e) => setCollege(e.target.value)}
                    placeholder="e.g. National Institute of Technology"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Current Status *</label>
                  <select
                    value={educationStatus}
                    onChange={(e) => setEducationStatus(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="CURRENT_STUDENT">Currently Enrolled Student</option>
                    <option value="GRADUATE">Recent Graduate</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Graduation Year *</label>
                  <input
                    type="text"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    placeholder="e.g. 2025, 2026, 2027"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-medium text-slate-300">CGPA or Percentage (Optional)</label>
                  <input
                    type="text"
                    value={cgpa}
                    onChange={(e) => setCgpa(e.target.value)}
                    placeholder="e.g. 8.5 / 10 or 85%"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Skills */}
          {step === 3 && (
            <div className="space-y-8">
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-bold text-white">AI &amp; Technical Capabilities</h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Select the technologies you have experimented with. We evaluate your awareness and intellectual curiosity.
                </p>
              </div>

              {/* Programming Languages */}
              <div className="space-y-3">
                <label className="text-xs font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                  Programming Languages
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {PROGRAMMING_OPTIONS.map((lang) => {
                    const isChecked = programmingLanguages.includes(lang);
                    return (
                      <button
                        type="button"
                        key={lang}
                        onClick={() => handleToggleArray(programmingLanguages, lang, setProgrammingLanguages)}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border text-left transition-all ${
                          isChecked
                            ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-200"
                            : "bg-slate-950/60 border-white/5 text-slate-400 hover:text-white"
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* AI & ML Concepts */}
              <div className="space-y-3">
                <label className="text-xs font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                  AI / Machine Learning Concepts
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {AI_CONCEPTS_OPTIONS.map((concept) => {
                    const isChecked = aiMlConcepts.includes(concept);
                    return (
                      <button
                        type="button"
                        key={concept}
                        onClick={() => handleToggleArray(aiMlConcepts, concept, setAiMlConcepts)}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border text-left transition-all ${
                          isChecked
                            ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-200"
                            : "bg-slate-950/60 border-white/5 text-slate-400 hover:text-white"
                        }`}
                      >
                        {concept}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* AI Tools */}
              <div className="space-y-3">
                <label className="text-xs font-mono uppercase tracking-wider text-indigo-400 font-semibold">
                  AI Tools &amp; LLM Sandboxes
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {AI_TOOLS_OPTIONS.map((tool) => {
                    const isChecked = aiTools.includes(tool);
                    return (
                      <button
                        type="button"
                        key={tool}
                        onClick={() => handleToggleArray(aiTools, tool, setAiTools)}
                        className={`px-3 py-2 rounded-xl text-xs font-medium border text-left transition-all ${
                          isChecked
                            ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-200"
                            : "bg-slate-950/60 border-white/5 text-slate-400 hover:text-white"
                        }`}
                      >
                        {tool}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Self-Rating */}
              <div className="space-y-3 pt-2">
                <label className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
                  Self-Rated Familiarity with AI &amp; Software Engineering
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                  {(["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const).map((lvl) => (
                    <button
                      type="button"
                      key={lvl}
                      onClick={() => setFamiliarityLevel(lvl)}
                      className={`px-4 py-3 rounded-xl text-xs font-semibold border text-center transition-all ${
                        familiarityLevel === lvl
                          ? "bg-indigo-600 text-white border-indigo-500 shadow-md"
                          : "bg-slate-950/60 border-white/5 text-slate-400 hover:text-white"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: Projects (Optional) */}
          {step === 4 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-xl sm:text-2xl font-bold text-white">Projects (Optional)</h2>
                  <p className="text-xs sm:text-sm text-slate-400">
                    Add projects you have built or contributed to. You may leave this blank if you have none yet.
                  </p>
                </div>
                {projects.length < 5 && (
                  <button
                    type="button"
                    onClick={handleAddProject}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white border border-white/10 transition-all self-start"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Project</span>
                  </button>
                )}
              </div>

              <div className="space-y-6">
                {projects.map((proj, idx) => (
                  <div
                    key={idx}
                    className="p-5 sm:p-6 rounded-xl bg-slate-950/60 border border-white/5 space-y-4 relative"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-semibold text-indigo-400">PROJECT 0{idx + 1}</span>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveProject(idx)}
                          className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300">Project Name</label>
                        <input
                          type="text"
                          value={proj.name}
                          onChange={(e) => handleProjectChange(idx, "name", e.target.value)}
                          placeholder="e.g. AI Documentation Assistant"
                          className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300">Problem Solved</label>
                        <input
                          type="text"
                          value={proj.problemSolved}
                          onChange={(e) => handleProjectChange(idx, "problemSolved", e.target.value)}
                          placeholder="e.g. Semantic search across legacy manuals"
                          className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <label className="text-xs font-medium text-slate-300">Description</label>
                        <textarea
                          rows={2}
                          value={proj.description}
                          onChange={(e) => handleProjectChange(idx, "description", e.target.value)}
                          placeholder="Brief architectural overview and key capabilities..."
                          className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300">Tech Stack</label>
                        <input
                          type="text"
                          value={proj.techStack}
                          onChange={(e) => handleProjectChange(idx, "techStack", e.target.value)}
                          placeholder="e.g. Next.js, Node.js, PostgreSQL"
                          className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300">AI Technologies Used</label>
                        <input
                          type="text"
                          value={proj.aiTechUsed}
                          onChange={(e) => handleProjectChange(idx, "aiTechUsed", e.target.value)}
                          placeholder="e.g. OpenAI API, LangChain, ChromaDB"
                          className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-medium text-slate-300">
                            Your Personal Contribution &amp; Ownership <span className="text-indigo-400">*</span>
                          </label>
                          <span className="text-[11px] font-mono text-slate-500">
                            What did you personally engineer?
                          </span>
                        </div>
                        <textarea
                          rows={3}
                          value={proj.contribution}
                          onChange={(e) => handleProjectChange(idx, "contribution", e.target.value)}
                          placeholder="Describe what you specifically built or contributed (e.g. engineered the real-time audio pipeline, designed the RAG chunking layer, built the evaluation test harness)..."
                          className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none placeholder:text-slate-600"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300">GitHub URL</label>
                        <input
                          type="url"
                          value={proj.githubUrl}
                          onChange={(e) => handleProjectChange(idx, "githubUrl", e.target.value)}
                          placeholder="https://github.com/..."
                          className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-slate-300">Live Demo URL</label>
                        <input
                          type="url"
                          value={proj.liveUrl}
                          onChange={(e) => handleProjectChange(idx, "liveUrl", e.target.value)}
                          placeholder="https://..."
                          className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 5: Veyrai Product Investigation (Core Section) */}
          {step === 5 && (
            <div className="space-y-8">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>CORE EVALUATION • HIGHEST WEIGHT</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-white">Your Veyrai Product Investigation</h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  You have used Veyrai and completed your AI interview session. Tell us what you discovered. We evaluate your depth of observation, root-cause analysis, and practical solutions.
                </p>
              </div>

              {/* Section A */}
              <div className="space-y-2 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">A. Most Important Problems *</label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getWordCount(mostImportantProblems)} words
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  What are the single most critical architectural, conversational, or product problems you uncovered?
                </p>
                <textarea
                  rows={4}
                  value={mostImportantProblems}
                  onChange={(e) => setMostImportantProblems(e.target.value)}
                  placeholder="Describe the high-impact problems, who they affect, and their severity..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Section B */}
              <div className="space-y-2 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">B. Bugs &amp; Defects *</label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getWordCount(bugsAndDefects)} words
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  What defects, unexpected behavior, or console/network anomalies did you encounter during interviews?
                </p>
                <textarea
                  rows={4}
                  value={bugsAndDefects}
                  onChange={(e) => setBugsAndDefects(e.target.value)}
                  placeholder="Document specific bugs with steps to reproduce and observed behavior..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Section C */}
              <div className="space-y-2 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">C. User Experience &amp; Interaction *</label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getWordCount(userExperience)} words
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  What made the interview confusing, stressful, or unnatural? What feedback or state indicators were missing?
                </p>
                <textarea
                  rows={4}
                  value={userExperience}
                  onChange={(e) => setUserExperience(e.target.value)}
                  placeholder="Analyze cognitive load, state feedback, audio cues, and candidate UX..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Section D */}
              <div className="space-y-2 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">D. AI Interviewer Behavior *</label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getWordCount(aiBehavior)} words
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  How realistic was the persona? Did the AI follow up on your actual claims, repeat questions, or hallucinate?
                </p>
                <textarea
                  rows={4}
                  value={aiBehavior}
                  onChange={(e) => setAiBehavior(e.target.value)}
                  placeholder="Evaluate conversational turn-taking, adaptivity, probing depth, and memory..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Section E */}
              <div className="space-y-2 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">E. Missing Features *</label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getWordCount(missingFeatures)} words
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  What functionality do you believe Veyrai currently lacks that would make it dramatically more effective?
                </p>
                <textarea
                  rows={4}
                  value={missingFeatures}
                  onChange={(e) => setMissingFeatures(e.target.value)}
                  placeholder="Identify missing capabilities across coding, whiteboarding, analytics, or feedback..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Section F */}
              <div className="space-y-2 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">F. Agentic AI Opportunities *</label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getWordCount(agenticOpportunities)} words
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Where could autonomous AI agents (with tools, planning, memory, and reflection) make Veyrai far more intelligent?
                </p>
                <textarea
                  rows={4}
                  value={agenticOpportunities}
                  onChange={(e) => setAgenticOpportunities(e.target.value)}
                  placeholder="Outline opportunities for tool execution, dynamic rubric scoring, or multi-agent debate..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Section G */}
              <div className="space-y-2 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">G. Technical &amp; Architectural Improvements *</label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getWordCount(technicalImprovements)} words
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  If you were an engineer on the Veyrai team, what would you architect, refactor, or optimize first?
                </p>
                <textarea
                  rows={4}
                  value={technicalImprovements}
                  onChange={(e) => setTechnicalImprovements(e.target.value)}
                  placeholder="Discuss latency optimizations, WebSocket pipelines, caching, or data schema enhancements..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Section H */}
              <div className="space-y-2 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-white">H. Top 3 Prioritized Changes *</label>
                  <span className="text-[11px] font-mono text-slate-500">
                    {getWordCount(prioritizationTop3)} words
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  What are the TOP 3 changes you would make first, and what is your rationale for prioritizing them?
                </p>
                <textarea
                  rows={4}
                  value={prioritizationTop3}
                  onChange={(e) => setPrioritizationTop3(e.target.value)}
                  placeholder="List 1, 2, 3 with explicit impact vs effort trade-offs..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none leading-relaxed"
                />
              </div>

              {/* Evidence (Optional) */}
              <div className="space-y-3 p-5 rounded-xl bg-slate-950/40 border border-white/5">
                <label className="text-xs font-semibold text-slate-300">Supporting Evidence (Optional)</label>
                <p className="text-xs text-slate-500">
                  Provide links to screenshots, recordings (Loom/Drive), or public issue references if helpful.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="url"
                    value={evidenceLink}
                    onChange={(e) => setEvidenceLink(e.target.value)}
                    placeholder="https://drive.google.com/... or loom.com/..."
                    className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={evidenceNotes}
                    onChange={(e) => setEvidenceNotes(e.target.value)}
                    placeholder="Brief notes explaining the evidence attachment"
                    className="w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 6: Final Thought Questions, Verification & Submit */}
          {step === 6 && (
            <div className="space-y-8">
              <div className="space-y-1">
                <h2 className="text-xl sm:text-2xl font-bold text-white">Final Questions &amp; Verification</h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Answer the philosophical questions below and confirm your candidate interview verification.
                </p>
              </div>

              {/* Verification & Requirements Checklist */}
              <div className="space-y-4">
                {/* Gate 1: Mandatory Veyrai Profile */}
                <div
                  className={`p-5 rounded-2xl border transition-all ${
                    eligibility.hasProfile
                      ? "bg-emerald-950/20 border-emerald-500/30"
                      : "bg-amber-950/25 border-amber-500/30"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          eligibility.hasProfile
                            ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                            : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                        }`}
                      >
                        {eligibility.hasProfile ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <AlertTriangle className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded font-bold bg-white/5 border border-white/10 text-slate-300">
                            Gate 01 • Mandatory
                          </span>
                          <h3 className="text-sm font-bold text-white">Veyrai Candidate Profile</h3>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {eligibility.hasProfile
                            ? `Registered account confirmed for ${email}. Profile verified.`
                            : `No registered account found for ${email}. You must sign up to submit.`}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {eligibility.hasProfile ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Profile Verified</span>
                        </span>
                      ) : (
                        <div className="flex items-center gap-2">
                          <a
                            href={`/signup?email=${encodeURIComponent(email)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-all shadow-md"
                          >
                            <span>Create Profile Now</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => refreshEligibility(email)}
                            disabled={isCheckingEligibility}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 text-xs font-medium transition-all"
                            title="Re-check registration"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isCheckingEligibility ? "animate-spin text-amber-400" : ""}`} />
                            <span className="hidden sm:inline">Refresh</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Gate 2: Mandatory Social Media Advocacy Post & Proof */}
                <div
                  className={`p-5 rounded-2xl border transition-all ${
                    socialPostUrl.trim().length >= 5
                      ? "bg-emerald-950/20 border-emerald-500/30"
                      : "bg-slate-900/60 border-white/10"
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            socialPostUrl.trim().length >= 5
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : "bg-indigo-500/10 text-indigo-400 border border-indigo-500/20"
                          }`}
                        >
                          <Share2 className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded font-bold bg-white/5 border border-white/10 text-slate-300">
                              Gate 02 • Mandatory
                            </span>
                            <h3 className="text-sm font-bold text-white">Social Media Post &amp; Proof Screenshot</h3>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5">
                            Post about Veyrai (https://veyrai.world) on LinkedIn, X, Instagram, or YouTube and submit your post URL.
                          </p>
                        </div>
                      </div>

                      {socialPostUrl.trim().length >= 5 ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Post Link Attached</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20 shrink-0">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Post Link Required</span>
                        </span>
                      )}
                    </div>

                    {/* Copy Post Template Helper */}
                    <div className="p-3.5 rounded-xl bg-slate-950/70 border border-white/10 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono uppercase text-indigo-300 font-semibold">
                          1-Click Post Template Idea:
                        </span>
                        <button
                          type="button"
                          onClick={copyPostTemplate}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600/30 hover:bg-indigo-600 text-indigo-200 hover:text-white text-[11px] font-medium transition-all border border-indigo-500/30"
                        >
                          {isCopiedPostTemplate ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span className="text-emerald-300">Copied to Clipboard!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Post Template</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-300 font-mono italic bg-slate-900/60 p-2.5 rounded-lg border border-white/5">
                        &quot;I just explored Veyrai (https://veyrai.world), an interactive voice AI interview platform with real-time verbal technical questions and adaptive feedback! Check it out if you&apos;re preparing for tech interviews: https://veyrai.world #Veyrai #AI #TechInterviews&quot;
                      </p>
                    </div>

                    {/* Inputs: Platform, Link, and Photo Screenshot */}
                    <div className="space-y-3 pt-1">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-mono text-slate-400 uppercase mb-1">
                            Platform *
                          </label>
                          <select
                            value={socialPlatform}
                            onChange={(e) => setSocialPlatform(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                          >
                            <option value="LinkedIn">LinkedIn</option>
                            <option value="Twitter / X">Twitter / X</option>
                            <option value="Instagram">Instagram</option>
                            <option value="YouTube">YouTube</option>
                            <option value="Reddit">Reddit</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-mono text-slate-400 uppercase mb-1">
                            Public Post URL *
                          </label>
                          <input
                            type="text"
                            value={socialPostUrl}
                            onChange={(e) => setSocialPostUrl(e.target.value)}
                            onBlur={(e) => {
                              const val = e.target.value.trim();
                              if (val) setSocialPostUrl(normalizeUrl(val));
                            }}
                            placeholder="https://www.linkedin.com/posts/... or https://x.com/..."
                            className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-mono text-slate-400 uppercase mb-1">
                          Upload Proof Photo / Screenshot (Optional PNG, JPG, WebP max 5MB)
                        </label>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/jpg"
                          onChange={handlePhotoProofUpload}
                          className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-white hover:file:bg-slate-700 cursor-pointer"
                        />

                        {socialProofBase64 && (
                          <div className="mt-2.5 p-2 rounded-xl bg-slate-950/80 border border-emerald-500/30 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 overflow-hidden">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={socialProofBase64}
                                alt="Proof Preview"
                                className="w-10 h-10 object-cover rounded-lg border border-white/10 shrink-0"
                              />
                              <div className="truncate">
                                <span className="text-xs text-emerald-400 font-semibold block truncate">
                                  ✓ Screenshot Attached
                                </span>
                                <span className="text-[11px] text-slate-400 font-mono truncate block">
                                  {socialProofFileName || "proof_screenshot.png"}
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={handleRemoveProofPhoto}
                              className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 text-xs shrink-0 transition-colors"
                              title="Remove proof photo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 3: Optional Free AI Interview Practice */}
                <div className="p-5 rounded-2xl bg-slate-900/40 border border-white/5 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-800 text-slate-300 border border-white/10 flex items-center justify-center shrink-0">
                        <Video className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded font-bold bg-white/5 border border-white/10 text-indigo-300">
                            Section 03 • Optional Bonus
                          </span>
                          <h3 className="text-sm font-bold text-white">AI Mock Interview Practice</h3>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Taking an interview is 100% optional! You do NOT need to take an interview to apply or be accepted.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {eligibility.interviewCount > 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{eligibility.interviewCount} Session(s) Completed</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono text-slate-400 bg-slate-800 border border-white/10">
                          <span>Optional (0 completed)</span>
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => refreshEligibility(email)}
                        disabled={isCheckingEligibility}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-white/10 text-xs font-medium transition-all"
                        title="Re-check interview count"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isCheckingEligibility ? "animate-spin text-indigo-400" : ""}`} />
                        <span className="hidden sm:inline">Refresh</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    If you wish to test your verbal technical abilities or get firsthand experience with our AI interviewer, you can start a free 10-minute session. Any completed session will automatically be credited to your application profile.
                  </p>

                  <div className="pt-1">
                    <a
                      href="/interviews/new?role=Agentic+AI+Engineer+Intern"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-medium text-xs transition-all border border-white/10"
                    >
                      <Video className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Start Optional Free AI Interview (10–15 Mins)</span>
                      <ExternalLink className="w-3 h-3 text-slate-400" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Thought Questions */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    1. Why do you want to work on Agentic AI? *
                  </label>
                  <textarea
                    rows={3}
                    value={whyAgenticAi}
                    onChange={(e) => setWhyAgenticAi(e.target.value)}
                    placeholder="Share what excites you about autonomous workflows, reasoning, or tool usage..."
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    2. What is one AI product you admire and why? *
                  </label>
                  <textarea
                    rows={3}
                    value={admiredAiProduct}
                    onChange={(e) => setAdmiredAiProduct(e.target.value)}
                    placeholder="Discuss the product, its UX, or what makes its AI integration impressive..."
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    3. If you could improve one thing in Veyrai immediately, what would it be? *
                  </label>
                  <textarea
                    rows={3}
                    value={singleImmediateImprovement}
                    onChange={(e) => setSingleImmediateImprovement(e.target.value)}
                    placeholder="Your top priority improvement..."
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    4. Tell us about a difficult technical or analytical problem you solved. *
                  </label>
                  <textarea
                    rows={3}
                    value={difficultProblemSolved}
                    onChange={(e) => setDifficultProblemSolved(e.target.value)}
                    placeholder="Explain the problem, your hypothesis, and how you verified your solution..."
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">
                    5. How do you use AI tools while ensuring their output is accurate? *
                  </label>
                  <textarea
                    rows={3}
                    value={aiToolVerificationMethod}
                    onChange={(e) => setAiToolVerificationMethod(e.target.value)}
                    placeholder="Explain your verification process, testing, and debugging strategy..."
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950/80 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Resume Section */}
              <div className="space-y-3 p-5 rounded-xl bg-slate-950/60 border border-white/5">
                <label className="text-xs font-semibold text-white">Resume Document *</label>
                <p className="text-xs text-slate-400">
                  Upload a PDF or Word document, or provide a public link (Google Drive, Dropbox, LinkedIn).
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-mono text-slate-500 uppercase mb-1">
                      Option A: File Upload (PDF / DOCX, max 5MB)
                    </label>
                    <input
                      type="file"
                      accept=".pdf,.docx,.doc"
                      onChange={handleFileUpload}
                      className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-white hover:file:bg-slate-700 cursor-pointer"
                    />
                    {resumeFileName && (
                      <span className="text-[11px] text-emerald-400 mt-1 block">Selected: {resumeFileName}</span>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono text-slate-500 uppercase mb-1">
                      Option B: Public Link
                    </label>
                    <input
                      type="url"
                      value={resumeUrl}
                      onChange={(e) => setResumeUrl(e.target.value)}
                      placeholder="https://drive.google.com/..."
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/10 text-white text-xs sm:text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Consent & Agreements */}
              <div className="space-y-3 pt-2">
                <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentAccurate}
                    onChange={(e) => setConsentAccurate(e.target.checked)}
                    className="mt-0.5 rounded border-white/20 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>I confirm that the information provided in this application is accurate to the best of my knowledge.</span>
                </label>

                <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentProcess}
                    onChange={(e) => setConsentProcess(e.target.checked)}
                    className="mt-0.5 rounded border-white/20 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    I understand that completing the Veyrai interview and submitting my product observations are part of the internship selection process.
                  </span>
                </label>

                <p className="text-[11px] text-slate-500 pt-1 leading-relaxed">
                  Your application information will be used solely for recruitment and evaluation purposes. By submitting, you agree to Veyrai&apos;s{" "}
                  <Link href="/privacy" className="text-indigo-400 hover:underline">
                    Privacy Policy
                  </Link>{" "}
                  and{" "}
                  <Link href="/terms" className="text-indigo-400 hover:underline">
                    Terms of Service
                  </Link>
                  .
                </p>
              </div>
            </div>
          )}

          {/* Form Actions Footer */}
          <div className="flex items-center justify-between gap-4 pt-6 border-t border-white/5">
            {step > 1 ? (
              <button
                type="button"
                onClick={handlePrev}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-300 border border-white/10 transition-all"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Previous Step</span>
              </button>
            ) : (
              <div />
            )}

            {step < 6 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition-all shadow-md shadow-indigo-600/20"
              >
                <span>Continue to Step 0{step + 1}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="flex flex-col items-end gap-1.5">
                {(() => {
                  const hasProfile = eligibility.hasProfile;
                  const hasSocialPost = socialPostUrl.trim().length >= 5;
                  const canSubmit = hasProfile && hasSocialPost;

                  return (
                    <>
                      <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={isSubmitting || !canSubmit}
                        className={`inline-flex items-center gap-2 px-7 py-3 rounded-xl text-xs sm:text-sm font-semibold text-white transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed ${
                          canSubmit
                            ? "bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 shadow-emerald-600/30"
                            : "bg-slate-800 text-slate-400 border border-white/10"
                        }`}
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Submitting Application...</span>
                          </>
                        ) : !hasProfile ? (
                          <>
                            <AlertTriangle className="w-4 h-4 text-amber-400" />
                            <span>Candidate Profile Required to Submit</span>
                          </>
                        ) : !hasSocialPost ? (
                          <>
                            <AlertTriangle className="w-4 h-4 text-amber-400" />
                            <span>Social Media Post Required to Submit</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                            <span>Submit Application (Profile + Social Proof Verified)</span>
                          </>
                        )}
                      </button>

                      {!hasProfile ? (
                        <span className="text-[11px] text-amber-400 font-mono">
                          ⚠️ Profile required: Please create a Veyrai account at /signup with your application email to enable submission
                        </span>
                      ) : !hasSocialPost ? (
                        <span className="text-[11px] text-amber-400 font-mono">
                          ⚠️ Social media post required: Please share a post about Veyrai and paste the URL above to enable submission
                        </span>
                      ) : eligibility.interviewCount > 0 ? (
                        <span className="text-[11px] text-emerald-400/90 font-mono">
                          ✓ Profile, social media post, and {eligibility.interviewCount} completed interview(s) verified!
                        </span>
                      ) : (
                        <span className="text-[11px] text-emerald-400/90 font-mono">
                          ✓ Profile and social media post verified! (AI interview is optional)
                        </span>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
