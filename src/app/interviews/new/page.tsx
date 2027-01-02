"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  ArrowRight,
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  Briefcase,
  Clock,
  Gauge,
  User,
  ShieldCheck,
  FolderPlus,
  ExternalLink,
  ChevronRight,
  Code2,
  Layers,
  Sparkle,
  RefreshCw,
  CreditCard,
  Edit3,
  Eye,
  Camera,
  Maximize2,
  AlertTriangle,
  Plus,
  X,
  Check,
  Trash2,
} from "lucide-react";
import { GithubIcon } from "@/components/ui/GithubIcon";
import { InterviewPaywallModal } from "@/components/billing/InterviewPaywallModal";
import { LoadingButton, StageProgressIndicator } from "@/components/ui/loading";
import { AIModelToolbar } from "@/components/ai/AIModelToolbar";
import type { AssessmentIntegrityMode, ExtractedProject } from "@/types";
import { resolveCanonicalRole, STANDARD_ROLES as CANONICAL_STANDARD_ROLES } from "@/lib/knowledge-bank/roleCatalog";
import { INTEGRITY_MODE_DEFINITIONS } from "@/lib/integrity/assessmentIntegrityModes";

const STANDARD_ROLES = CANONICAL_STANDARD_ROLES;
const DRAFT_STORAGE_KEY = "veyrai_interview_session_draft_v2";

interface ResumeConfirmedSummary {
  resumeId: string;
  filename: string;
  skills: string[];
  experience: string[];
  education: string[];
  projectsCount: number;
  claimsCount: number;
  extractionMethod?: string | null;
  ocrUsed?: boolean;
}

export default function NewInterviewPage() {
  const router = useRouter();

  // 1. Role Selection
  const [selectedRole, setSelectedRole] = useState("Software Engineer");
  const [isCustomRole, setIsCustomRole] = useState(false);
  const [customRoleText, setCustomRoleText] = useState("");

  // 2. Interview Configuration
  const [interviewType, setInterviewType] = useState("TECHNICAL");
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [difficulty, setDifficulty] = useState("ADAPTIVE");

  // 3. Interviewer Gender & Persona
  const [interviewerGender, setInterviewerGender] = useState<"female" | "male">("female");
  const [interviewerStyle, setInterviewerStyle] = useState("PROFESSIONAL");

  // 4. Resume Management
  const [resumeMode, setResumeMode] = useState<"attach" | "paste" | "saved">("attach");
  const [uploadedResumeFile, setUploadedResumeFile] = useState<File | null>(null);
  const [pastedResumeText, setPastedResumeText] = useState("");
  const [savedResumes, setSavedResumes] = useState<any[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [resumeProcessing, setResumeProcessing] = useState(false);
  const [resumeProcessingStage, setResumeProcessingStage] = useState<string | null>(null);
  const [resumeSuccessMsg, setResumeSuccessMsg] = useState<string | null>(null);
  const [resumeErrorMsg, setResumeErrorMsg] = useState<string | null>(null);
  const [confirmedResumeSummary, setConfirmedResumeSummary] = useState<ResumeConfirmedSummary | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 5. GitHub & Projects
  const [projectMode, setProjectMode] = useState<"extracted" | "url" | "username" | "manual">("url");
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [githubUsername, setGithubUsername] = useState("");
  const [githubOptionalToken, setGithubOptionalToken] = useState("");
  const [showGithubTokenInput, setShowGithubTokenInput] = useState(false);
  const [githubUserRepos, setGithubUserRepos] = useState<any[]>([]);
  const [selectedGithubRepoUrls, setSelectedGithubRepoUrls] = useState<string[]>([]);
  const [loadingGithubUserRepos, setLoadingGithubUserRepos] = useState(false);
  const [manualProjectDesc, setManualProjectDesc] = useState("");
  const [githubAnalyzing, setGithubAnalyzing] = useState(false);
  const [githubAnalysisData, setGithubAnalysisData] = useState<any | null>(null);
  const [githubError, setGithubError] = useState<string | null>(null);

  // 5b. Multi-Project Extraction & Editing State
  const [extractedProjects, setExtractedProjects] = useState<ExtractedProject[]>([]);
  const [hasParsedResume, setHasParsedResume] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [editingProject, setEditingProject] = useState<ExtractedProject | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // 5c. Explicit Assessment Integrity Mode & Proctoring
  const [integrityMode, setIntegrityMode] = useState<AssessmentIntegrityMode>("VERIFIED_ASSESSMENT");
  const [secureAssessmentMode, setSecureAssessmentMode] = useState<boolean>(true);
  const [proctoringConsent, setProctoringConsent] = useState<boolean>(true);
  const [draftHydrated, setDraftHydrated] = useState<boolean>(false);

  // 6. Job Description
  const [jdMode, setJdMode] = useState<"paste" | "saved">("paste");
  const [jobDescriptionText, setJobDescriptionText] = useState("");
  const [savedJds, setSavedJds] = useState<any[]>([]);
  const [selectedJdId, setSelectedJdId] = useState<string>("");
  const [calibratedJob, setCalibratedJob] = useState<{ title: string; company: string; slug: string } | null>(null);

  // Submission & Entitlement State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingStageIndex, setSubmittingStageIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorRefId, setErrorRefId] = useState<string | null>(null);
  const [entitlements, setEntitlements] = useState<any>(null);
  const [accessLoading, setAccessLoading] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [isPaywallOpen, setIsPaywallOpen] = useState(false);
  const [isDeviceLimit, setIsDeviceLimit] = useState(false);

  const fetchEntitlements = async () => {
    setAccessLoading(true);
    setAccessError(null);
    try {
      const res = await fetch("/api/billing/entitlements");
      if (res.ok) {
        const data = await res.json();
        setEntitlements(data);
        if (
          !data.canStartInterview &&
          data.statusCode !== "FOUNDER_UNLIMITED" &&
          data.accessType !== "FOUNDER_UNLIMITED" &&
          (data.isDeviceLimit || data.deviceTrialAlreadyUsed || data.statusCode === "DEVICE_TRIAL_ALREADY_USED")
        ) {
          setIsDeviceLimit(true);
        } else {
          setIsDeviceLimit(false);
        }
        return data;
      } else {
        setAccessError("We couldn't verify your interview access. Please try again.");
      }
    } catch (e) {
      console.error("Failed to load entitlements:", e);
      setAccessError("We couldn't verify your interview access. Please try again.");
    } finally {
      setAccessLoading(false);
    }
    return null;
  };

  // Restore draft state on client before async profile sync
  useEffect(() => {
    if (typeof window === "undefined") return;
    let hasDraft = false;
    try {
      const rawDraft = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (rawDraft) {
        const d = JSON.parse(rawDraft);
        hasDraft = true;
        if (typeof d.selectedRole === "string" && d.selectedRole) setSelectedRole(d.selectedRole);
        if (typeof d.isCustomRole === "boolean") setIsCustomRole(d.isCustomRole);
        if (typeof d.customRoleText === "string") setCustomRoleText(d.customRoleText);
        if (typeof d.interviewType === "string") setInterviewType(d.interviewType);
        if (typeof d.durationMinutes === "number") setDurationMinutes(d.durationMinutes);
        if (typeof d.difficulty === "string") setDifficulty(d.difficulty);
        if (d.interviewerGender === "male" || d.interviewerGender === "female") setInterviewerGender(d.interviewerGender);
        if (d.resumeMode) setResumeMode(d.resumeMode);
        if (typeof d.selectedResumeId === "string") setSelectedResumeId(d.selectedResumeId);
        if (typeof d.pastedResumeText === "string") setPastedResumeText(d.pastedResumeText);
        if (d.projectMode) setProjectMode(d.projectMode);
        if (typeof d.githubRepoUrl === "string") setGithubRepoUrl(d.githubRepoUrl);
        if (typeof d.githubUsername === "string") setGithubUsername(d.githubUsername);
        if (typeof d.manualProjectDesc === "string") setManualProjectDesc(d.manualProjectDesc);
        if (typeof d.jobDescriptionText === "string") setJobDescriptionText(d.jobDescriptionText);
        if (d.integrityMode) setIntegrityMode(d.integrityMode);
        if (typeof d.selectedProjectId === "string") setSelectedProjectId(d.selectedProjectId);
        if (Array.isArray(d.extractedProjects) && d.extractedProjects.length > 0) setExtractedProjects(d.extractedProjects);
        if (d.githubAnalysisData) setGithubAnalysisData(d.githubAnalysisData);
        if (d.confirmedResumeSummary) setConfirmedResumeSummary(d.confirmedResumeSummary);
      }
    } catch {}
    setDraftHydrated(true);

    fetchEntitlements();

    fetch("/api/profile", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data) {
          // Pre-populate saved resumes
          if (data.resumes && data.resumes.length > 0) {
            setSavedResumes(data.resumes);
            const firstResume = data.resumes[0];
            if (!hasDraft) {
              setSelectedResumeId(firstResume.id);
              setResumeMode("saved");
              if (firstResume.parsedSummary) {
                setConfirmedResumeSummary({
                  resumeId: firstResume.id,
                  filename: firstResume.filename,
                  skills: firstResume.parsedSummary.skills || [],
                  experience: firstResume.parsedSummary.experience || [],
                  education: firstResume.parsedSummary.education || [],
                  projectsCount: (firstResume.parsedSummary.projects || []).length,
                  claimsCount: (firstResume.parsedSummary.claims || []).length,
                  extractionMethod: firstResume.parsedSummary.extractionMethod || "SAVED",
                  ocrUsed: Boolean(firstResume.parsedSummary.ocrUsed),
                });
              }
            }
          }
          // Pre-populate target role only if no unsaved draft
          if (!hasDraft && data.profile?.targetRole) {
            if (STANDARD_ROLES.includes(data.profile.targetRole)) {
              setSelectedRole(data.profile.targetRole);
            } else {
              setIsCustomRole(true);
              setCustomRoleText(data.profile.targetRole);
            }
          }
          if (!hasDraft && data.profile?.githubHandle) {
            setGithubUsername(data.profile.githubHandle);
          }
          if (!hasDraft && data.profile?.preferredInterviewer) {
            setInterviewerGender(data.profile.preferredInterviewer.toLowerCase().includes("marcus") ? "male" : "female");
          }
          if (!hasDraft && data.profile?.defaultDuration) {
            setDurationMinutes(Number(data.profile.defaultDuration));
          }
          if (!hasDraft && data.profile?.defaultDifficulty) {
            setDifficulty(data.profile.defaultDifficulty);
          }
          // Pre-populate saved projects if draft didn't already hydrate projects
          if (data.projects && data.projects.length > 0 && !hasDraft) {
            const mapped: ExtractedProject[] = data.projects.map((p: any) => {
              let details: any = null;
              try {
                if (p.extractedDetails) details = JSON.parse(p.extractedDetails);
              } catch {}
              return {
                id: p.id,
                name: p.name,
                description: p.description || "",
                problem: details?.problem,
                solution: details?.solution,
                technologies: details?.technologies || (p.techStack ? JSON.parse(p.techStack) : []),
                algorithms: details?.algorithms,
                datasets: details?.datasets,
                architecture: p.architectureSummary || details?.architecture,
                candidateContribution: details?.candidateContribution,
                metrics: details?.metrics || (p.claims ? JSON.parse(p.claims) : []),
                githubUrl: p.repoUrl || details?.githubUrl,
                missingInformation: details?.missingInformation,
              };
            });
            setExtractedProjects(mapped);
            setSelectedProjectId(data.projects[0].id);
            setProjectMode("extracted");
            if (data.projects[0].repoUrl) {
              setGithubRepoUrl(data.projects[0].repoUrl);
            }
          } else if (!hasDraft) {
            setExtractedProjects([]);
            setSelectedProjectId(null);
            if (data.resumes && data.resumes.length > 0) {
              setHasParsedResume(true);
            }
          }
        }
      })
      .catch(() => {});

    // Job calibration query params take precedence
    try {
      const params = new URLSearchParams(window.location.search);
      const roleParam = params.get("role");
      const companyParam = params.get("company");
      const jobSlugParam = params.get("jobSlug");

      if (roleParam) {
        if (STANDARD_ROLES.includes(roleParam)) {
          setSelectedRole(roleParam);
          setIsCustomRole(false);
        } else {
          setIsCustomRole(true);
          setCustomRoleText(roleParam);
        }
      }

      if (companyParam) {
        setCalibratedJob({
          title: roleParam || "Software Engineer",
          company: companyParam,
          slug: jobSlugParam || "",
        });
      }

      if (jobSlugParam) {
        fetch(`/api/jobs/${jobSlugParam}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data?.job) {
              const j = data.job;
              const fullText = `Role: ${j.title}\nCompany: ${j.company.name}\nLocation: ${j.location} (${j.workMode})\nExperience: ${j.experienceLevel}\n\nAbout Role:\n${j.aboutRole}\n\nKey Responsibilities:\n${(j.responsibilities || []).map((r: string) => `- ${r}`).join("\n")}\n\nRequired Qualifications:\n${(j.requiredQualifications || []).map((q: string) => `- ${q}`).join("\n")}\n\nSkills:\n${(j.requiredSkills || []).join(", ")}`;
              setJobDescriptionText(fullText);
              setJdMode("paste");
            }
          })
          .catch(() => {});
      }
    } catch {}
  }, []);

  // Continuous draft persistence across reloads and retries
  useEffect(() => {
    if (!draftHydrated || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          selectedRole,
          isCustomRole,
          customRoleText,
          interviewType,
          durationMinutes,
          difficulty,
          interviewerGender,
          resumeMode,
          selectedResumeId,
          pastedResumeText,
          projectMode,
          githubRepoUrl,
          githubUsername,
          manualProjectDesc,
          jobDescriptionText,
          integrityMode,
          selectedProjectId,
          extractedProjects,
          githubAnalysisData,
          confirmedResumeSummary,
        })
      );
    } catch {}
  }, [
    draftHydrated,
    selectedRole,
    isCustomRole,
    customRoleText,
    interviewType,
    durationMinutes,
    difficulty,
    interviewerGender,
    resumeMode,
    selectedResumeId,
    pastedResumeText,
    projectMode,
    githubRepoUrl,
    githubUsername,
    manualProjectDesc,
    jobDescriptionText,
    integrityMode,
    selectedProjectId,
    extractedProjects,
    githubAnalysisData,
    confirmedResumeSummary,
  ]);

  const applyUploadedResumeData = (data: any, fallbackFilename: string) => {
    const newResumeId = data.resumeId || data.resume?.id || "";
    setSelectedResumeId(newResumeId);

    const projectsToSet: ExtractedProject[] = [];
    if (data.savedProjects && data.savedProjects.length > 0) {
      data.savedProjects.forEach((p: any) => {
        let details: any = null;
        try {
          if (p.extractedDetails) details = JSON.parse(p.extractedDetails);
        } catch {}
        projectsToSet.push({
          id: p.id,
          name: p.name,
          description: p.description || "",
          problem: details?.problem,
          solution: details?.solution,
          technologies: details?.technologies || (p.techStack ? JSON.parse(p.techStack) : []),
          algorithms: details?.algorithms,
          datasets: details?.datasets,
          architecture: p.architectureSummary || details?.architecture,
          candidateContribution: details?.candidateContribution,
          metrics: details?.metrics || (p.claims ? JSON.parse(p.claims) : []),
          githubUrl: p.repoUrl || details?.githubUrl,
          missingInformation: details?.missingInformation,
        });
      });
    } else if (data.parsed?.projects && data.parsed.projects.length > 0) {
      projectsToSet.push(...data.parsed.projects);
    }

    setExtractedProjects(projectsToSet);
    setHasParsedResume(true);
    if (projectsToSet.length > 0) {
      setSelectedProjectId(projectsToSet[0].id || projectsToSet[0].name || null);
      setProjectMode("extracted");
      if (projectsToSet[0].githubUrl) setGithubRepoUrl(projectsToSet[0].githubUrl);
    } else {
      setSelectedProjectId(null);
    }

    const ps = data.parsedSummary || data.parsed || {};
    const summaryObj: ResumeConfirmedSummary = {
      resumeId: newResumeId,
      filename: data.filename || fallbackFilename,
      skills: Array.isArray(ps.skills) ? ps.skills : Array.isArray(ps.technologies) ? ps.technologies : [],
      experience: Array.isArray(ps.experience)
        ? ps.experience.map((e: any) => (typeof e === "string" ? e : e?.summary || e?.title || "")).filter(Boolean)
        : [],
      education: Array.isArray(ps.education)
        ? ps.education.map((e: any) => (typeof e === "string" ? e : e?.degree || e?.school || "")).filter(Boolean)
        : [],
      projectsCount: projectsToSet.length,
      claimsCount: Array.isArray(ps.claims) ? ps.claims.length : data.claimsCount || 0,
      extractionMethod: ps.extractionMethod || null,
      ocrUsed: Boolean(ps.ocrUsed),
    };
    setConfirmedResumeSummary(summaryObj);

    if (newResumeId) {
      setSavedResumes((prev) => {
        const entry = {
          id: newResumeId,
          filename: summaryObj.filename,
          createdAt: new Date().toISOString(),
          parsedSummary: summaryObj,
        };
        return [entry, ...prev.filter((r) => r.id !== newResumeId)].slice(0, 20);
      });
    }
    return projectsToSet;
  };

  // Handle File Upload for Resume (with PDF.js + Lazy Tesseract OCR fallback for scanned PDFs)
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      setResumeErrorMsg("Selected file is empty (0 bytes). Upload a non-empty PDF, DOCX, or TXT file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setResumeErrorMsg("File exceeds 10 MB limit. Upload a smaller resume or paste resume text.");
      return;
    }

    setUploadedResumeFile(file);
    setResumeProcessing(true);
    setResumeProcessingStage("Reading document...");
    setResumeSuccessMsg(null);
    setResumeErrorMsg(null);
    setErrorMsg(null);

    try {
      let extractedText = "";
      let clientOcrUsed = false;

      if (file.name.toLowerCase().endsWith(".pdf") || file.type.toLowerCase().includes("pdf")) {
        try {
          setResumeProcessingStage("Extracting PDF text (with OCR backup if scanned)...");
          const { extractDocumentInBrowser } = await import("@/lib/browser/browserDocumentExtractor");
          const browserExtract = await extractDocumentInBrowser(file, {
            ocrLanguage: "eng",
            onProgress: (p) => {
              if (p.stage === "OCR_FALLBACK") {
                setResumeProcessingStage(`Running local OCR (${p.percent || 50}%) on scanned document...`);
              } else if (p.message) {
                setResumeProcessingStage(p.message);
              }
            },
          });
          if (browserExtract?.isEncrypted) {
            throw new Error(
              browserExtract.errorMessage || "This PDF is password-protected. Please upload an unlocked copy or paste text."
            );
          }
          if (browserExtract?.text && browserExtract.text.trim().length >= 30) {
            extractedText = browserExtract.text;
            clientOcrUsed = Boolean(browserExtract.ocrUsed);
          }
        } catch (pdfErr: any) {
          if (String(pdfErr?.message || "").toLowerCase().includes("password")) {
            throw pdfErr;
          }
        }
      }

      setResumeProcessingStage("Parsing verified skills, experience, education & projects...");
      const formData = new FormData();
      formData.append("file", file);
      if (extractedText) formData.append("extractedText", extractedText);
      if (clientOcrUsed) formData.append("clientOcrUsed", "true");

      const res = await fetch("/api/resumes/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to parse resume document");
      }

      const projectsToSet = applyUploadedResumeData(data, file.name);
      setResumeSuccessMsg(
        `Resume verified (${clientOcrUsed ? "OCR recovered" : "Text parsed"}): ${file.name} (${projectsToSet.length} project(s), ${data.parsed?.claims?.length || 0} claims)`
      );
    } catch (err: any) {
      let msg = err?.message || "Resume upload failed. Please try pasting the text instead.";
      if (msg.includes("0x00") || msg.includes("22021") || msg.includes("encoding")) {
        msg = "We couldn't process your resume because of an encoding issue. Please retry or paste your resume text.";
      }
      setResumeErrorMsg(msg);
      setErrorMsg(msg);
      setUploadedResumeFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } finally {
      setResumeProcessing(false);
      setResumeProcessingStage(null);
    }
  };

  // Switch between saved resumes and refresh confirmed summary + projects
  const handleSelectSavedResume = async (r: any) => {
    setSelectedResumeId(r.id);
    setResumeSuccessMsg(null);
    setResumeErrorMsg(null);
    if (r.parsedSummary) {
      setConfirmedResumeSummary({
        resumeId: r.id,
        filename: r.filename,
        skills: r.parsedSummary.skills || [],
        experience: r.parsedSummary.experience || [],
        education: r.parsedSummary.education || [],
        projectsCount: (r.parsedSummary.projects || []).length,
        claimsCount: (r.parsedSummary.claims || []).length,
        extractionMethod: r.parsedSummary.extractionMethod || "SAVED",
        ocrUsed: Boolean(r.parsedSummary.ocrUsed),
      });
      if (Array.isArray(r.parsedSummary.projects) && r.parsedSummary.projects.length > 0) {
        setExtractedProjects(r.parsedSummary.projects);
        setSelectedProjectId(r.parsedSummary.projects[0].id || r.parsedSummary.projects[0].name || null);
      }
      return;
    }
    try {
      const res = await fetch(`/api/resumes/${encodeURIComponent(r.id)}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        const ps = json.resume?.parsedSummary;
        if (ps) {
          setConfirmedResumeSummary({
            resumeId: r.id,
            filename: r.filename,
            skills: ps.skills || [],
            experience: ps.experience || [],
            education: ps.education || [],
            projectsCount: (ps.projects || []).length,
            claimsCount: (ps.claims || []).length,
            extractionMethod: ps.extractionMethod || "SAVED",
            ocrUsed: Boolean(ps.ocrUsed),
          });
        }
      }
    } catch {}
  };

  const handleDeleteSavedResume = async (resumeId: string) => {
    try {
      const res = await fetch(`/api/resumes/${encodeURIComponent(resumeId)}`, { method: "DELETE" });
      if (!res.ok) return;
      const next = savedResumes.filter((r) => r.id !== resumeId);
      setSavedResumes(next);
      if (selectedResumeId === resumeId) {
        if (next[0]) {
          await handleSelectSavedResume(next[0]);
        } else {
          setSelectedResumeId("");
          setConfirmedResumeSummary(null);
        }
      }
    } catch {}
  };

  const handleClearActiveResume = () => {
    setSelectedResumeId("");
    setUploadedResumeFile(null);
    setConfirmedResumeSummary(null);
    setResumeSuccessMsg(null);
    setResumeErrorMsg(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Handle Pasted Resume Ingestion
  const handleIngestPastedResume = async () => {
    if (!pastedResumeText.trim()) return;
    setResumeProcessing(true);
    setResumeProcessingStage("Analyzing pasted resume text...");
    setResumeSuccessMsg(null);
    setResumeErrorMsg(null);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/resumes/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: pastedResumeText,
          filename: "Pasted_Resume.txt",
          extractionMethod: "MANUAL_PASTE",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to process pasted resume");
      }

      const projectsToSet = applyUploadedResumeData(data, "Pasted_Resume.txt");
      setResumeSuccessMsg(
        `Resume text ingested cleanly (${projectsToSet.length} project(s) identified, ${data.parsed?.claims?.length || 0} claims extracted)`
      );
    } catch (err: any) {
      let msg = err?.message || "Could not process resume text.";
      if (msg.includes("0x00") || msg.includes("22021") || msg.includes("encoding")) {
        msg = "We couldn't process your resume because of an encoding issue. Please adjust the text and retry.";
      }
      setResumeErrorMsg(msg);
      setErrorMsg(msg);
    } finally {
      setResumeProcessing(false);
      setResumeProcessingStage(null);
    }
  };

  // List accessible public repositories for a GitHub username or profile URL
  const handleFetchGithubRepos = async (inputOverride?: string) => {
    const target = (inputOverride ?? githubUsername).trim();
    if (!target) return;
    setLoadingGithubUserRepos(true);
    setGithubError(null);
    try {
      const res = await fetch(`/api/github/repos?input=${encodeURIComponent(target)}`, {
        headers: githubOptionalToken.trim() ? { "x-github-token": githubOptionalToken.trim() } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `GitHub lookup failed (${res.status}).`);
      }
      setGithubUsername(data.username || target);
      setGithubUserRepos(data.repositories || []);
      if ((data.repositories || []).length === 0) {
        setGithubError(`No accessible public repositories found under @${data.username || target}. You can switch to Describe Project.`);
      }
    } catch (err: any) {
      setGithubError(err?.message || "Failed to retrieve GitHub repositories.");
    } finally {
      setLoadingGithubUserRepos(false);
    }
  };

  // Handle GitHub Repo Analysis (supports repo URL, owner/repo, profile URL normalization, or multi-repo list)
  const handleAnalyzeGithub = async (explicitRepoUrls?: string[]) => {
    const repoUrlsList = explicitRepoUrls && explicitRepoUrls.length > 0 ? explicitRepoUrls : undefined;
    if (!repoUrlsList && !githubRepoUrl.trim()) return;

    setGithubAnalyzing(true);
    setGithubError(null);
    setShowGithubTokenInput(false);

    try {
      const payload: Record<string, any> = {};
      if (repoUrlsList) {
        payload.repoUrls = repoUrlsList;
      } else {
        payload.repoUrl = githubRepoUrl.trim();
      }
      if (githubOptionalToken.trim()) {
        payload.token = githubOptionalToken.trim();
      }

      const res = await fetch("/api/github/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);
      if (!data) {
        throw new Error(`Unexpected response from repository inspection service (${res.status}). Please retry.`);
      }
      if (!res.ok) {
        if (data.code === "GITHUB_RATE_LIMITED" || data.code === "REPO_PRIVATE_OR_NOT_FOUND") {
          setShowGithubTokenInput(true);
        }
        throw new Error(data.error || "Could not analyze repository.");
      }

      if (data.kind === "USER_PROFILE_LISTING") {
        setGithubUsername(data.username || "");
        setGithubUserRepos(data.repositories || []);
        setProjectMode("username");
        return data;
      }

      const analysis = data.analysis;
      if (analysis?.isUnavailableOrPrivate) {
        setShowGithubTokenInput(true);
        setGithubError(
          analysis.statusMessage || "Repository appears private or unavailable. Enter a read-only token or use Describe Project."
        );
      }

      setGithubAnalysisData({ ...analysis, projectId: data.projectId });
      if (analysis?.owner && analysis?.repoName) {
        const importedEntries: ExtractedProject[] = (data.analyses || [{ projectId: data.projectId, analysis, repoUrl: `https://github.com/${analysis.owner}/${analysis.repoName}` }]).map((item: any) => ({
          id: item.projectId,
          name: `${item.analysis.owner}/${item.analysis.repoName}`,
          description: item.analysis.description || "",
          technologies: item.analysis.detectedFrameworks || [],
          architecture: item.analysis.architectureSummary || "",
          githubUrl: item.repoUrl,
          confidence: "high",
        }));
        setExtractedProjects((prev) => {
          const filtered = prev.filter((p) => !importedEntries.some((n) => n.name === p.name));
          return [...importedEntries, ...filtered];
        });
        setSelectedProjectId(data.projectId);
      }
      return data;
    } catch (err: any) {
      const msg =
        err?.message === "Failed to fetch"
          ? "Network connection interrupted before GitHub inspection completed. Please retry now."
          : err?.message || "GitHub repository analysis failed.";
      setGithubError(msg);
    } finally {
      setGithubAnalyzing(false);
    }
  };

  // Launch Live Interview
  const handleStartInterview = async () => {
    if (isSubmitting) return;

    // 0. Pre-flight entitlement check (Founder unlimited access never gated)
    if (
      entitlements &&
      !entitlements.canStartInterview &&
      entitlements.statusCode !== "FOUNDER_UNLIMITED" &&
      entitlements.accessType !== "FOUNDER_UNLIMITED"
    ) {
      if (entitlements.deviceTrialAlreadyUsed || isDeviceLimit) {
        setIsDeviceLimit(true);
      }
      setIsPaywallOpen(true);
      return;
    }

    setIsSubmitting(true);
    setSubmittingStageIndex(0);
    setErrorMsg(null);

    const finalRole = isCustomRole ? (customRoleText.trim() || "Software Engineer") : selectedRole;
    const finalInterviewerName = interviewerGender === "male" ? "Marcus Vance" : "Elena Rostova";
    const finalInterviewerTitle = interviewerGender === "male" ? "Senior Engineering Director" : "Principal Technical Architect";

    try {
      // 1. Seamless auto-ingestion of pasted resume text if user did not click intermediate button
      let activeResumeId = selectedResumeId;
      if (resumeMode === "paste" && pastedResumeText.trim() && !activeResumeId) {
        try {
          const rRes = await fetch("/api/resumes/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: pastedResumeText,
              filename: "Pasted_Resume.txt",
            }),
          });
          if (rRes.ok) {
            const rData = await rRes.json();
            activeResumeId = rData.resumeId || rData.resume?.id || "";
            setSelectedResumeId(activeResumeId);
          }
        } catch (e) {
          console.warn("[StartInterview] Auto-ingesting pasted resume failed:", e);
        }
      }

      // Auto-upload attached file if user selected one but it hasn't processed
      if (resumeMode === "attach" && uploadedResumeFile && !activeResumeId) {
        try {
          const formData = new FormData();
          formData.append("file", uploadedResumeFile);
          const fRes = await fetch("/api/resumes/upload", {
            method: "POST",
            body: formData,
          });
          if (fRes.ok) {
            const fData = await fRes.json();
            activeResumeId = fData.resumeId || fData.resume?.id || "";
            setSelectedResumeId(activeResumeId);
          }
        } catch (e) {
          console.warn("[StartInterview] Auto-uploading resume file failed:", e);
        }
      }

      // 2. Seamless auto-analysis of GitHub repo if user typed URL without clicking intermediate button
      setSubmittingStageIndex(1);
      let activeProjectId = githubAnalysisData?.projectId;
      const selectedExtractedProj = extractedProjects.find(
        (p) => p.id === selectedProjectId || p.name === selectedProjectId
      );
      const targetGithubUrl =
        (projectMode === "url" ? githubRepoUrl : selectedExtractedProj?.githubUrl) || "";

      if (!activeProjectId && targetGithubUrl.trim() && /github\.com\/[^\/]+\/[^\/\?#]+/.test(targetGithubUrl)) {
        try {
          const ghRes = await fetch("/api/github/analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              repoUrl: targetGithubUrl.trim(),
              token: githubOptionalToken.trim() || undefined,
            }),
          });
          if (ghRes.ok) {
            const ghData = await ghRes.json();
            if (ghData.projectId) {
              activeProjectId = ghData.projectId;
              setGithubAnalysisData({ ...ghData.analysis, projectId: ghData.projectId });
            }
          }
        } catch (e) {
          console.warn("[StartInterview] Auto-analyzing GitHub repo failed:", e);
        }
      }

      // 3. If Job Description text provided, analyze and create JD record
      let activeJdId = selectedJdId;
      if (jdMode === "paste" && jobDescriptionText.trim()) {
        const jdRes = await fetch("/api/jobs/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawText: jobDescriptionText,
            title: `${finalRole} Role`,
            style: interviewerStyle,
            difficulty,
            durationMinutes,
          }),
        });
        if (jdRes.ok) {
          const jdData = await jdRes.json();
          activeJdId = jdData.jobDescription?.id || jdData.jobDescriptionId;
        }
      }

      // 4. Create Interview Session with comprehensive candidate intelligence
      setSubmittingStageIndex(2);
      const effectiveModeCfg = INTEGRITY_MODE_DEFINITIONS[integrityMode];
      const res = await fetch("/api/interviews/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: finalRole,
          interviewType,
          durationMinutes,
          difficulty,
          interviewerStyle,
          interviewerName: finalInterviewerName,
          interviewerTitle: finalInterviewerTitle,
          gender: interviewerGender,
          resumeId: activeResumeId || undefined,
          jobDescriptionId: activeJdId || undefined,
          projectId: activeProjectId || selectedProjectId || undefined,
          selectedProjectId: selectedProjectId || activeProjectId || undefined,
          integrityMode,
          mode: integrityMode,
          secureAssessmentMode: effectiveModeCfg.requireFullscreenIfSupported,
          proctoringConsent: effectiveModeCfg.supportCameraControl ? proctoringConsent : false,
          pastedResumeText: pastedResumeText.trim() || undefined,
          manualProjectDescription:
            projectMode === "manual"
              ? manualProjectDesc.trim()
              : selectedExtractedProj?.description || undefined,
          manualProjectName: selectedExtractedProj?.name || `${finalRole} System Architecture`,
          githubUsername: projectMode === "username" ? githubUsername.trim() : undefined,
        }),
      });

      const data = await res.json();

      // Handle genuine Device Trial Limit Reached (do NOT misclassify unrelated 403 policy errors as device trial exhaustion)
      if (
        data.code === "DEVICE_TRIAL_ALREADY_USED" ||
        data.statusCode === "DEVICE_TRIAL_ALREADY_USED" ||
        data.deviceTrialAlreadyUsed === true
      ) {
        setIsSubmitting(false);
        setIsDeviceLimit(true);
        setIsPaywallOpen(true);
        return;
      }

      if (res.status === 403) {
        setIsSubmitting(false);
        if (data.refId) setErrorRefId(data.refId);
        throw new Error(data.error || "Permission or organization policy prevented starting this interview.");
      }

      // Handle 402 Free Trial Exhausted or Payment Required
      if (res.status === 402 || data.code === "FREE_TRIAL_EXHAUSTED" || data.statusCode === "FREE_TRIAL_EXHAUSTED" || data.code === "PAYMENT_REQUIRED") {
        setIsSubmitting(false);
        setIsDeviceLimit(false);
        setIsPaywallOpen(true);
        return;
      }

      if (!res.ok) {
        if (data.refId) setErrorRefId(data.refId);
        throw new Error(data.error || "Failed to initialize interview room");
      }

      // 5. Forward to Live Room
      setSubmittingStageIndex(3);
      router.push(`/interviews/${data.interviewId}/live`);
    } catch (err: any) {
      setErrorMsg(err.message || "Could not launch interview session. Please verify inputs.");
      setIsSubmitting(false);
    }
  };

  const handlePaywallSuccess = async () => {
    setIsPaywallOpen(false);
    await fetchEntitlements();
    // After credit is granted, restart interview creation
    setTimeout(() => {
      handleStartInterview();
    }, 300);
  };

  const finalRoleDisplay = isCustomRole ? (customRoleText || "Custom Role") : selectedRole;

  return (
    <div className="flex-1 max-w-5xl mx-auto w-full px-4 pt-24 pb-12 space-y-8">
      {/* Header Banner */}
      <div className="space-y-3 text-center sm:text-left">
        <div className="flex flex-wrap items-center gap-3 justify-center sm:justify-start">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950/80 border border-indigo-800 text-xs font-semibold text-indigo-300">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            <span>Professional Autonomous Interview Session</span>
          </div>

          {accessLoading ? (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-slate-800/80 border border-slate-700 text-slate-300">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-slate-400" />
              <span>Verifying interview access...</span>
            </div>
          ) : accessError ? (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-rose-950/60 border border-rose-800 text-rose-300">
              <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
              <span>{accessError}</span>
              <button
                type="button"
                onClick={fetchEntitlements}
                className="underline hover:text-white cursor-pointer ml-1 font-bold"
              >
                Retry
              </button>
            </div>
          ) : entitlements ? (
            <div
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border ${
                entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED"
                  ? "bg-purple-950/60 border-purple-700/80 text-purple-200"
                  : entitlements.canStartInterview
                  ? "bg-emerald-950/50 border-emerald-800/80 text-emerald-300"
                  : "bg-amber-950/50 border-amber-800/80 text-amber-300"
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED"
                    ? "bg-purple-400 animate-pulse"
                    : entitlements.canStartInterview
                    ? "bg-emerald-400 animate-pulse"
                    : "bg-amber-400"
                }`}
              />
              <span>
                {entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED"
                  ? "Founder Unlimited Demonstration Access Active • 100% Free • Unlimited Sessions"
                  : entitlements.isDemoAccount && (entitlements.demoRemaining ?? entitlements.paidRemaining) > 0
                  ? `Lifetime Demo Account • ${entitlements.demoRemaining ?? entitlements.paidRemaining} of 3 Demo Sessions Left • All Modes Unlocked`
                  : entitlements.isDemoAccount && (entitlements.demoRemaining ?? entitlements.paidRemaining) === 0
                  ? "Demo allowance used (0 of 3 left) • Choose a plan or credit pack"
                  : entitlements.freeRemaining > 0 && entitlements.canStartInterview
                  ? "1 free interview available (1 Free Lifetime Calibration Session Available • 100% Free • No Credit Card Required)"
                  : entitlements.activeSubscription && entitlements.activeSubscription.interviewsRemaining > 0
                  ? `Subscription Allowance: ${entitlements.activeSubscription.interviewsRemaining} of ${entitlements.activeSubscription.interviewsIncluded} left (${entitlements.activeSubscription.plan})`
                  : entitlements.paidRemaining > 0
                  ? `Paid Credits: ${entitlements.paidRemaining} available`
                  : isDeviceLimit || entitlements.deviceTrialAlreadyUsed || entitlements.statusCode === "DEVICE_TRIAL_ALREADY_USED"
                  ? "Free interview limit reached • Choose a plan or credit pack"
                  : "Free interview limit reached • Choose a plan or credit pack"}
              </span>
              {!entitlements.canStartInterview && (
                <button
                  type="button"
                  onClick={() => setIsPaywallOpen(true)}
                  className="underline font-bold text-amber-200 hover:text-white ml-1 cursor-pointer"
                >
                  Unlock
                </button>
              )}
            </div>
          ) : null}
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Configure Your Interview Session</h1>
        <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
          Provide your resume, projects, and target role. The AI interviewer synthesizes an adaptive conversational blueprint with zero pre-scripted decision trees.
        </p>
        <AIModelToolbar
          context="interview_config"
          title="Voice & Adaptive Reasoning Models"
          showCaption={true}
        />
      </div>

      {errorMsg && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-rose-950/70 border border-rose-800 rounded-2xl text-xs text-rose-200 shadow-xl">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span>
                {errorMsg.includes("prisma") || errorMsg.includes("Postgres") || errorMsg.includes("ConnectorError") || errorMsg.includes("0x00")
                  ? "We couldn't process your resume because of an encoding issue. Your file has not been added. Please retry or upload another PDF, or paste your resume text."
                  : errorMsg}
              </span>
              {errorRefId && (
                <div className="text-[11px] text-rose-300/80 font-mono">
                  Support Reference ID: <strong>{errorRefId}</strong>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {errorMsg.toLowerCase().includes("resume") || errorMsg.toLowerCase().includes("encoding") || errorMsg.includes("0x00") || errorMsg.includes("prisma") ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setResumeMode("paste");
                    setErrorMsg(null);
                    setResumeErrorMsg(null);
                  }}
                  className="px-3 py-1.5 bg-indigo-700 hover:bg-indigo-600 text-white rounded-xl font-semibold text-xs transition-colors shadow-sm cursor-pointer"
                >
                  Paste Resume
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setResumeErrorMsg(null);
                    fileInputRef.current?.click();
                  }}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-semibold text-xs transition-colors shadow-sm cursor-pointer"
                >
                  Attach File
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleStartInterview}
                disabled={isSubmitting}
                className="px-4 py-2 bg-rose-800 hover:bg-rose-700 text-white rounded-xl font-semibold text-xs transition-colors shrink-0 shadow-sm cursor-pointer"
              >
                Retry Start
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setResumeErrorMsg(null);
              }}
              className="px-2 py-1.5 text-rose-400 hover:text-white text-xs transition-colors"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {calibratedJob && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/80 via-slate-900 to-indigo-950/80 border border-emerald-700/80 flex items-center justify-between gap-3 text-xs shadow-xl">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-900/80 text-emerald-300">
              <Briefcase className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <div className="font-bold text-white flex items-center gap-2">
                <span>Job-Specific Interview Calibrated:</span>
                <span className="text-emerald-300 font-mono">{calibratedJob.company} — {calibratedJob.title}</span>
              </div>
              <div className="text-[11px] text-slate-300">
                Target competencies, system architecture scope, and verbal interview persona have been aligned to this job description.
              </div>
            </div>
          </div>
          {calibratedJob.slug && (
            <a
              href={`/jobs/${calibratedJob.slug}`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold shrink-0 transition"
            >
              View Job
            </a>
          )}
        </div>
      )}

      {/* Main Configuration Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-10">
        {/* Section 1: Target Role Selection */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-indigo-400" />
              <span>1. Target Engineering Role</span>
            </label>
            <button
              type="button"
              onClick={() => setIsCustomRole(!isCustomRole)}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold"
            >
              {isCustomRole ? "Choose from standard roles" : "+ Enter custom role"}
            </button>
          </div>

          {!isCustomRole ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {STANDARD_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRole(r)}
                  className={`p-3 rounded-xl border text-left text-xs font-semibold transition-all ${
                    selectedRole === r
                      ? "bg-indigo-950 border-indigo-500 text-white shadow-md ring-1 ring-indigo-500/40"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-1">
              <input
                type="text"
                value={customRoleText}
                onChange={(e) => setCustomRoleText(e.target.value)}
                placeholder="e.g. Staff Distributed Systems Engineer, Principal RAG Architect"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <p className="text-[11px] text-slate-500">The interviewer will dynamically customize technical questions to this exact specialty.</p>
            </div>
          )}

          {(() => {
            const roleMeta = resolveCanonicalRole(finalRoleDisplay);
            return (
              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800/80 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                <span className="font-semibold text-indigo-300">Calibrated Core Focus:</span>
                {roleMeta.primaryDomains.slice(0, 5).map((d) => (
                  <span key={d} className="px-2 py-0.5 rounded-md bg-indigo-950/70 border border-indigo-800/60 text-indigo-200 font-mono text-[10px]">
                    {d}
                  </span>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Section 2: Resume Ingestion (Attach, Paste, or Saved) */}
        <div className="space-y-4 pt-6 border-t border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-400" />
              <span>2. Candidate Resume (Optional · Recommended for Claim Verification)</span>
            </label>
            {confirmedResumeSummary && (
              <button
                type="button"
                onClick={handleClearActiveResume}
                className="text-[11px] text-slate-400 hover:text-rose-300 underline cursor-pointer self-start sm:self-auto"
              >
                Clear / Replace Selected Resume
              </button>
            )}
          </div>

          {/* Tab Selector */}
          <div className="flex items-center gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 max-w-md">
            <button
              type="button"
              onClick={() => setResumeMode("attach")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                resumeMode === "attach" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Attach Resume</span>
            </button>
            <button
              type="button"
              onClick={() => setResumeMode("paste")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                resumeMode === "paste" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Paste Resume</span>
            </button>
            <button
              type="button"
              onClick={() => setResumeMode("saved")}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 ${
                resumeMode === "saved" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Saved ({savedResumes.length})</span>
            </button>
          </div>

          {/* Option A: Attach Resume File */}
          {resumeMode === "attach" && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt"
                onChange={handleFileSelect}
                className="hidden"
              />
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-700 hover:border-indigo-500/80 bg-slate-950/60 rounded-2xl p-6 text-center cursor-pointer transition-all hover:bg-slate-950 flex flex-col items-center justify-center gap-3 group"
              >
                <div className="w-12 h-12 rounded-2xl bg-indigo-950/60 border border-indigo-800/80 flex items-center justify-center text-indigo-400 group-hover:scale-110 transition-transform">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-200">
                    {uploadedResumeFile ? uploadedResumeFile.name : "Click or drag & drop to attach your resume"}
                  </p>
                  <p className="text-[11px] text-slate-500">Supported formats: PDF, DOCX, TXT (Max 10MB)</p>
                </div>
              </div>

              {resumeProcessing && (
                <div className="flex items-center gap-2 p-3 bg-indigo-950/50 border border-indigo-800 rounded-xl text-xs text-indigo-300 animate-pulse">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{resumeProcessingStage || "Extracting technical claims and competencies from resume..."}</span>
                </div>
              )}

              {resumeSuccessMsg && (
                <div className="flex items-center gap-2 p-3 bg-emerald-950/50 border border-emerald-800 rounded-xl text-xs text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{resumeSuccessMsg}</span>
                </div>
              )}

              {resumeErrorMsg && (
                <div className="flex items-start gap-2 p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-300">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-2">
                    <p>{resumeErrorMsg}</p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1 bg-rose-800 hover:bg-rose-700 text-white rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        Upload Another File
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResumeMode("paste");
                          setResumeErrorMsg(null);
                          setErrorMsg(null);
                        }}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        Paste Resume Instead
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Option B: Paste Resume Text */}
          {resumeMode === "paste" && (
            <div className="space-y-3">
              <textarea
                rows={6}
                value={pastedResumeText}
                onChange={(e) => setPastedResumeText(e.target.value)}
                placeholder="Paste your resume text, work experience, or key technical bullet points here..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-4 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <div className="flex items-center justify-between">
                <p className="text-[11px] text-slate-500">Pasting text extracts claims directly into the Knowledge Model.</p>
                <button
                  type="button"
                  onClick={handleIngestPastedResume}
                  disabled={!pastedResumeText.trim() || resumeProcessing}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold transition-all shadow-md"
                >
                  {resumeProcessing ? "Ingesting Claims..." : "Save & Analyze Resume Text"}
                </button>
              </div>

              {resumeSuccessMsg && (
                <div className="flex items-center gap-2 p-3 bg-emerald-950/50 border border-emerald-800 rounded-xl text-xs text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{resumeSuccessMsg}</span>
                </div>
              )}

              {resumeErrorMsg && (
                <div className="flex items-start gap-2 p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-300">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-2">
                    <p>{resumeErrorMsg}</p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setResumeMode("attach");
                          setResumeErrorMsg(null);
                          setErrorMsg(null);
                        }}
                        className="px-2.5 py-1 bg-indigo-800 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        Attach Resume File Instead
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPastedResumeText("");
                          setResumeErrorMsg(null);
                          setErrorMsg(null);
                        }}
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        Clear Text
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Option C: Use Saved Resume */}
          {resumeMode === "saved" && (
            <div className="space-y-3">
              {savedResumes.length === 0 ? (
                <div className="p-6 bg-slate-950 rounded-2xl border border-slate-800 text-center space-y-3">
                  <p className="text-xs text-slate-400">No saved resumes found in your profile yet.</p>
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setResumeMode("attach")}
                      className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl"
                    >
                      Attach Resume
                    </button>
                    <button
                      type="button"
                      onClick={() => setResumeMode("paste")}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl"
                    >
                      Paste Resume
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {savedResumes.map((r) => (
                    <div
                      key={r.id}
                      onClick={() => handleSelectSavedResume(r)}
                      className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                        selectedResumeId === r.id
                          ? "bg-indigo-950/60 border-indigo-500 ring-1 ring-indigo-500 text-white"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-200 truncate">{r.filename}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {selectedResumeId === r.id && <CheckCircle2 className="w-4 h-4 text-indigo-400" />}
                          <button
                            type="button"
                            title="Delete saved resume"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteSavedResume(r.id);
                            }}
                            className="p-1 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Uploaded on {r.createdAt || r.uploadedAt ? new Date(r.createdAt || r.uploadedAt).toLocaleDateString() : "Saved Document"}
                        {r.parsedSummary?.skills?.length ? ` • ${r.parsedSummary.skills.length} skills` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Extracted Resume Confirmation Card */}
          {confirmedResumeSummary && (
            <div className="p-4 rounded-2xl bg-slate-950/80 border border-emerald-800/40 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-bold text-white">Confirmed Resume Context: {confirmedResumeSummary.filename}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-slate-900 border border-slate-700 text-slate-300 font-mono">
                    {confirmedResumeSummary.ocrUsed ? "OCR Recovered" : confirmedResumeSummary.extractionMethod || "Verified"}
                  </span>
                </div>
                <span className="text-[11px] text-slate-400">
                  {confirmedResumeSummary.projectsCount} project(s) · {confirmedResumeSummary.claimsCount} claim(s)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1">
                  <p className="font-semibold text-indigo-300">Extracted Skills</p>
                  {confirmedResumeSummary.skills.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {confirmedResumeSummary.skills.slice(0, 10).map((s) => (
                        <span key={s} className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300 font-mono text-[10px]">
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-500">None explicitly parsed (not fabricated)</p>
                  )}
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1">
                  <p className="font-semibold text-indigo-300">Experience Highlights</p>
                  {confirmedResumeSummary.experience.length > 0 ? (
                    <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                      {confirmedResumeSummary.experience.slice(0, 2).map((exp, idx) => (
                        <li key={idx} className="truncate">{exp}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-500">None explicitly parsed (not fabricated)</p>
                  )}
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-1">
                  <p className="font-semibold text-indigo-300">Education</p>
                  {confirmedResumeSummary.education.length > 0 ? (
                    <ul className="list-disc list-inside text-slate-300 space-y-0.5">
                      {confirmedResumeSummary.education.slice(0, 2).map((edu, idx) => (
                        <li key={idx} className="truncate">{edu}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-slate-500">None explicitly parsed (not fabricated)</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: GitHub & Projects */}
        <div className="space-y-4 pt-6 border-t border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <GithubIcon className="w-4 h-4 text-indigo-400" />
              <span>3. Project Intelligence & Repository Defense</span>
            </label>
            {extractedProjects.length > 0 ? (
              <span className="text-[11px] text-indigo-300 bg-indigo-950/70 border border-indigo-800/80 px-2.5 py-0.5 rounded-full font-mono">
                {extractedProjects.length} project(s) available
              </span>
            ) : hasParsedResume ? (
              <span className="text-[11px] text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-0.5 rounded-full">
                No projects extracted
              </span>
            ) : null}
          </div>

          {hasParsedResume && extractedProjects.length === 0 && projectMode !== "extracted" && (
            <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                No projects extracted. Upload or reprocess your résumé to extract your projects.
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingProject({ id: `manual_${Date.now()}`, name: "", description: "", technologies: [], missingInformation: [] });
                  setIsEditModalOpen(true);
                }}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-300 text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Project Manually</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800 max-w-xl overflow-x-auto">
            {(extractedProjects.length > 0 || hasParsedResume) && (
              <button
                type="button"
                onClick={() => setProjectMode("extracted")}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                  projectMode === "extracted" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Extracted Projects ({extractedProjects.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setProjectMode("url")}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                projectMode === "url" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Paste Repo URL
            </button>
            <button
              type="button"
              onClick={() => setProjectMode("username")}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                projectMode === "username" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              GitHub Username
            </button>
            <button
              type="button"
              onClick={() => setProjectMode("manual")}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                projectMode === "manual" ? "bg-indigo-600 text-white" : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Describe Project
            </button>
          </div>

          {/* Mode A: Extracted Project Selection Cards (or Honest Empty State) */}
          {projectMode === "extracted" && extractedProjects.length === 0 && (
            <div className="p-6 rounded-2xl bg-slate-950/80 border border-slate-800 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-200">
                No projects extracted. Upload or reprocess your résumé to extract your projects.
              </p>
              <p className="text-xs text-slate-400 max-w-lg mx-auto">
                Veyrai only includes evidence-supported projects so isolated words or broken document fragments never appear as fake projects.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProject({ id: `manual_${Date.now()}`, name: "", description: "", technologies: [], missingInformation: [] });
                    setIsEditModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Project Manually</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProjectMode("manual")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors"
                >
                  <span>Describe Project Instead</span>
                </button>
              </div>
            </div>
          )}
          {projectMode === "extracted" && extractedProjects.length > 0 && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {extractedProjects.map((p, idx) => {
                  const isSelected =
                    selectedProjectId === p.id ||
                    selectedProjectId === p.name ||
                    (!selectedProjectId && idx === 0);
                  const hasMissing = p.missingInformation && p.missingInformation.length > 0;

                  return (
                    <div
                      key={p.id || p.name || idx}
                      onClick={() => {
                        setSelectedProjectId(p.id || p.name);
                        if (p.githubUrl) setGithubRepoUrl(p.githubUrl);
                      }}
                      className={`p-4 rounded-2xl border text-left cursor-pointer transition-all flex flex-col justify-between space-y-3 relative ${
                        isSelected
                          ? "bg-indigo-950/60 border-indigo-500 ring-2 ring-indigo-500/50 shadow-xl"
                          : "bg-slate-950 border-slate-800 hover:border-slate-700"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-xs font-bold text-white flex items-center gap-2">
                            <span>{p.name}</span>
                          </h4>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {p.githubUrl ? (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-indigo-950/60 border-indigo-700/70 text-indigo-300">
                                Repository
                              </span>
                            ) : p.confidence ? (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border bg-slate-900 border-slate-700 text-slate-300">
                                {p.confidence === "high" ? "From Résumé" : "Extracted"}
                              </span>
                            ) : null}
                            {isSelected && (
                              <span className="flex items-center gap-1 text-[10px] font-bold text-indigo-300 bg-indigo-900/60 px-2 py-0.5 rounded-full border border-indigo-700">
                                <Check className="w-3 h-3 text-indigo-400" />
                                Selected
                              </span>
                            )}
                          </div>
                        </div>

                        {p.problem ? (
                          <p className="text-[11px] text-slate-300 line-clamp-2 leading-relaxed">
                            <strong className="text-slate-200">Problem:</strong> {p.problem}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                            {p.description}
                          </p>
                        )}

                        {p.technologies && p.technologies.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {p.technologies.slice(0, 5).map((tech, tIdx) => (
                              <span
                                key={tIdx}
                                className="text-[10px] px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-300 font-mono"
                              >
                                {tech}
                              </span>
                            ))}
                            {p.technologies.length > 5 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-900 text-slate-500">
                                +{p.technologies.length - 5}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {hasMissing && (
                        <div className="p-2 rounded-xl bg-amber-950/40 border border-amber-900/50 text-[10px] text-amber-300 flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold">Missing from resume:</span>{" "}
                            {p.missingInformation?.slice(0, 3).join(", ")}
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                        {p.githubUrl ? (
                          <span className="text-slate-400 font-mono text-[10px] truncate max-w-[180px] flex items-center gap-1">
                            <GithubIcon className="w-3 h-3 text-slate-400 shrink-0" />
                            {p.githubUrl.replace("https://github.com/", "")}
                          </span>
                        ) : (
                          <span className="text-slate-600 text-[10px] italic">No GitHub URL</span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingProject({ ...p });
                            setIsEditModalOpen(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-indigo-300 hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                        >
                          <Edit3 className="w-3 h-3 text-indigo-400" />
                          <span>Edit / Supplement</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                <span>The interviewer will probe architecture and individual contribution for the selected project.</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProject({
                      name: "New Technical Project",
                      description: "",
                      technologies: [],
                      problem: "",
                      solution: "",
                      candidateContribution: "",
                      metrics: [],
                      githubUrl: "",
                    });
                    setIsEditModalOpen(true);
                  }}
                  className="text-indigo-400 hover:text-indigo-300 font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Another Project</span>
                </button>
              </div>
            </div>
          )}

          {projectMode === "url" && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={githubRepoUrl}
                  onChange={(e) => setGithubRepoUrl(e.target.value)}
                  placeholder="https://github.com/username/project-repository (or GitHub profile URL / owner/repo)"
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
                <button
                  type="button"
                  onClick={() => handleAnalyzeGithub()}
                  disabled={!githubRepoUrl.trim() || githubAnalyzing}
                  className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${githubAnalyzing ? "animate-spin" : ""}`} />
                  <span>{githubAnalyzing ? "Inspecting..." : "Inspect Repo"}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Optional — if you do not have a GitHub repository, switch to Describe Project or leave empty.
              </p>

              {(showGithubTokenInput || githubOptionalToken) && (
                <div className="p-3 bg-slate-950 border border-amber-800/50 rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-amber-300 font-semibold">
                    <span>Private Repository or Rate-Limit Access (Optional Read-Only Token)</span>
                    <button
                      type="button"
                      onClick={() => setProjectMode("manual")}
                      className="text-indigo-400 underline cursor-pointer"
                    >
                      Use Manual Description Instead
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={githubOptionalToken}
                      onChange={(e) => setGithubOptionalToken(e.target.value)}
                      placeholder="Optional fine-grained read-only GitHub PAT (never logged or stored)"
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => handleAnalyzeGithub()}
                      className="px-3 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-lg text-xs font-bold"
                    >
                      Retry Inspect
                    </button>
                  </div>
                </div>
              )}

              {githubError && (
                <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2">
                  <span>{githubError}</span>
                  <button
                    type="button"
                    onClick={() => setShowGithubTokenInput((v) => !v)}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-indigo-300 text-[11px] font-semibold"
                  >
                    Authorize Private Repo / Retry
                  </button>
                </div>
              )}

              {githubAnalysisData && (
                <div className="p-4 bg-slate-950 border border-indigo-500/30 rounded-2xl space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      {githubAnalysisData.owner ? `${githubAnalysisData.owner}/${githubAnalysisData.repoName}` : githubAnalysisData.repoName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {githubAnalysisData.fromCache && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-400">
                          Cached
                        </span>
                      )}
                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-indigo-950 border border-indigo-800 text-indigo-300 font-mono">
                        {githubAnalysisData.primaryLanguage || "Multi-language"}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-300">{githubAnalysisData.architectureSummary}</p>
                  {Array.isArray(githubAnalysisData.detectedFrameworks) && githubAnalysisData.detectedFrameworks.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {githubAnalysisData.detectedFrameworks.map((fw: string) => (
                        <span key={fw} className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-indigo-300 font-mono">
                          {fw}
                        </span>
                      ))}
                    </div>
                  )}
                  {Array.isArray(githubAnalysisData.databaseConfigs) && githubAnalysisData.databaseConfigs.length > 0 && (
                    <p className="text-[10px] text-slate-400">
                      <strong className="text-slate-300">Persistence (secrets excluded):</strong>{" "}
                      {githubAnalysisData.databaseConfigs.join(" · ")}
                    </p>
                  )}
                  {githubAnalysisData.structuredProfile?.authorshipCaveat && (
                    <p className="text-[10px] text-slate-500 italic">
                      {githubAnalysisData.structuredProfile.authorshipCaveat}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {projectMode === "username" && (
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={githubUsername}
                  onChange={(e) => setGithubUsername(e.target.value)}
                  placeholder="Enter GitHub username or profile URL (e.g. Dilip-chendra or https://github.com/Dilip-chendra)"
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono"
                />
                <button
                  type="button"
                  onClick={() => handleFetchGithubRepos()}
                  disabled={!githubUsername.trim() || loadingGithubUserRepos}
                  className="px-5 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5 shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingGithubUserRepos ? "animate-spin" : ""}`} />
                  <span>{loadingGithubUserRepos ? "Fetching Repos..." : "Fetch Public Repos"}</span>
                </button>
              </div>
              {githubError && (
                <div className="p-3 bg-rose-950/60 border border-rose-800 rounded-xl text-xs text-rose-200">
                  {githubError}
                </div>
              )}
              {githubUserRepos.length > 0 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                    {githubUserRepos.map((repo) => {
                      const checked = selectedGithubRepoUrls.includes(repo.htmlUrl);
                      return (
                        <div
                          key={repo.id}
                          onClick={() =>
                            setSelectedGithubRepoUrls((prev) =>
                              checked ? prev.filter((u) => u !== repo.htmlUrl) : [...prev, repo.htmlUrl].slice(0, 4)
                            )
                          }
                          className={`p-3 rounded-xl border cursor-pointer transition-all text-left space-y-1 ${
                            checked
                              ? "bg-indigo-950/60 border-indigo-500 ring-1 ring-indigo-500/50"
                              : "bg-slate-950 border-slate-800 hover:border-slate-700"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white truncate">{repo.fullName}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-indigo-300 font-mono">
                              {repo.language} · ★ {repo.stars}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-2">{repo.description}</p>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">
                      Select up to 4 repositories ({selectedGithubRepoUrls.length} selected)
                    </span>
                    <button
                      type="button"
                      disabled={selectedGithubRepoUrls.length === 0 || githubAnalyzing}
                      onClick={() => handleAnalyzeGithub(selectedGithubRepoUrls)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{githubAnalyzing ? "Importing Selected..." : "Inspect & Import Selected"}</span>
                    </button>
                  </div>
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                Retrieves public repositories via GitHub REST API for project defense & SHIFT scenarios.
              </p>
            </div>
          )}

          {projectMode === "manual" && (
            <div className="space-y-2">
              <textarea
                rows={3}
                value={manualProjectDesc}
                onChange={(e) => setManualProjectDesc(e.target.value)}
                placeholder="Describe your primary architectural project: what did it do, what stack did you use, and what scale did it reach?"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          )}
        </div>

        {/* Section 4: Target Job Description */}
        <div className="space-y-4 pt-6 border-t border-slate-800">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-indigo-400" />
            <span>4. Target Job Description (Optional)</span>
          </label>
          <textarea
            rows={4}
            value={jobDescriptionText}
            onChange={(e) => setJobDescriptionText(e.target.value)}
            placeholder="Paste the job description or role requirements here. The interviewer will align the interview stages with the hiring team's rubric."
            className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {/* Section 5: Interviewer Persona Selection (Male vs Female Executive) */}
        <div className="space-y-4 pt-6 border-t border-slate-800">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <User className="w-4 h-4 text-indigo-400" />
            <span>5. Select Photorealistic Interviewer Persona</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Female Persona: Elena Rostova */}
            <button
              type="button"
              data-testid="persona-elena"
              onClick={() => setInterviewerGender("female")}
              className={`p-4 rounded-2xl border cursor-pointer text-left transition-all flex items-center gap-4 ${
                interviewerGender === "female"
                  ? "bg-indigo-950/60 border-indigo-500 ring-2 ring-indigo-500/50 shadow-xl"
                  : "bg-slate-950 border-slate-800 hover:border-slate-700"
              }`}
            >
              <div className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                <img
                  src="/avatars/interviewer_female.jpg"
                  alt="Elena Rostova"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">Elena Rostova</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-900/60 text-indigo-300 border border-indigo-700">Female</span>
                </div>
                <p className="text-[11px] text-slate-400">VP of Engineering & Principal Technical Architect</p>
                <p className="text-[10px] text-slate-500 leading-snug">Rigorous, balanced, architecture & edge-case inquiry.</p>
              </div>
            </button>

            {/* Male Persona: Marcus Vance */}
            <button
              type="button"
              data-testid="persona-marcus"
              onClick={() => setInterviewerGender("male")}
              className={`p-4 rounded-2xl border cursor-pointer text-left transition-all flex items-center gap-4 ${
                interviewerGender === "male"
                  ? "bg-indigo-950/60 border-indigo-500 ring-2 ring-indigo-500/50 shadow-xl"
                  : "bg-slate-950 border-slate-800 hover:border-slate-700"
              }`}
            >
              <div className="w-16 h-16 rounded-2xl overflow-hidden border border-slate-700 bg-slate-900 shrink-0">
                <img
                  src="/avatars/interviewer_male.jpg"
                  alt="Marcus Vance"
                  className="w-full h-full object-cover object-top"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">Marcus Vance</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-900/60 text-indigo-300 border border-indigo-700">Male</span>
                </div>
                <p className="text-[11px] text-slate-400">Senior Engineering Director</p>
                <p className="text-[10px] text-slate-500 leading-snug">Direct, metric-driven, system resilience & delivery depth.</p>
              </div>
            </button>
          </div>
        </div>

        {/* Section 6: Duration, Difficulty & Mode */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 pt-6 border-t border-slate-800">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-indigo-400" />
              <span>Duration</span>
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {[15, 30, 45].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDurationMinutes(m)}
                  className={`py-2 rounded-xl text-xs font-bold transition-all border ${
                    durationMinutes === m
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 lg:col-span-1">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-indigo-400" />
              <span>Difficulty</span>
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {["MEDIUM", "HARD", "ADAPTIVE"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold transition-all border whitespace-nowrap ${
                    difficulty === d
                      ? "bg-indigo-600 border-indigo-500 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700"
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 md:col-span-2">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Interview Mode</span>
            </label>
            <select
              value={interviewType}
              onChange={(e) => setInterviewType(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="TECHNICAL">Technical Core (Architecture & Fundamentals)</option>
              <option value="CODING">Live Coding (Algorithms & Execution)</option>
              <option value="SYSTEM_DESIGN">System Design (10x Traffic & Outage)</option>
              <option value="PROJECT_DEFENSE">Project Defense (GitHub Deep Probe)</option>
              <option value="PANEL">Panel (Multi-Perspective Inquiry)</option>
              <option value="BEHAVIORAL">Behavioral (STAR Framework)</option>
            </select>
          </div>
        </div>

        {/* Section 7: Assessment Integrity Mode & Controlled Examination Environment */}
        <div className="space-y-4 pt-6 border-t border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>7. Assessment Integrity Policy</span>
            </label>
            <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-600/60 text-emerald-400 font-semibold">
              {INTEGRITY_MODE_DEFINITIONS[integrityMode].label}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(["VERIFIED_ASSESSMENT", "PRACTICE", "HUMAN_AI_COLLABORATION"] as AssessmentIntegrityMode[]).map((m) => {
              const cfg = INTEGRITY_MODE_DEFINITIONS[m];
              const active = integrityMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setIntegrityMode(m);
                    setSecureAssessmentMode(cfg.requireFullscreenIfSupported);
                  }}
                  className={`p-3.5 rounded-2xl border text-left transition-all space-y-1.5 ${
                    active
                      ? "bg-indigo-950/60 border-indigo-500 ring-1 ring-indigo-500/50"
                      : "bg-slate-950 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{cfg.label}</span>
                    {active && <CheckCircle2 className="w-4 h-4 text-indigo-400 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    {m === "PRACTICE"
                      ? "RECALL learning & coaching allowed; AI notes permitted."
                      : m === "HUMAN_AI_COLLABORATION"
                        ? "AI Workforce Studio (Text-First · Zero Auto-Voice): interactive workflows, FORK 2.0 & BOUNDARY governance."
                        : "Independent evaluation; external copilots & automation disallowed."}
                  </p>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400">
            Accessibility assistive tools (screen readers, voice dictation, keyboard navigation) are always permitted in all modes and never flagged as dishonesty.
          </p>
        </div>

        {/* Section 8: Configuration Readiness Confirmation & Launch Button */}
        <div className="pt-6 border-t border-slate-800 space-y-4">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-white uppercase tracking-wider">8. Configuration Readiness Confirmation</span>
              <span className="text-[11px] text-emerald-400 font-semibold">Draft saved automatically across reloads</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-slate-500 block">Target Role (Required)</span>
                <strong className="text-indigo-300 truncate block">{finalRoleDisplay}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-slate-500 block">Resume Status (Optional)</span>
                <strong className="text-slate-200 truncate block">
                  {confirmedResumeSummary
                    ? `${confirmedResumeSummary.filename} (${confirmedResumeSummary.skills.length} skills)`
                    : selectedResumeId
                      ? "Saved Resume Selected"
                      : pastedResumeText.trim()
                        ? "Pasted Text Ready"
                        : uploadedResumeFile
                          ? uploadedResumeFile.name
                          : "General Mode (No Resume)"}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-slate-500 block">Selected Project (Optional)</span>
                <strong className="text-slate-200 truncate block">
                  {extractedProjects.find((p) => p.id === selectedProjectId || p.name === selectedProjectId)?.name ||
                    (githubAnalysisData
                      ? `${githubAnalysisData.owner}/${githubAnalysisData.repoName}`
                      : githubRepoUrl.trim()
                        ? "GitHub Repo Ready"
                        : selectedGithubRepoUrls.length > 0
                          ? `${selectedGithubRepoUrls.length} Repo(s) Selected`
                          : githubUsername.trim()
                            ? `@${githubUsername}`
                            : manualProjectDesc.trim()
                              ? "Described Manually"
                              : "None (Optional)")}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-slate-500 block">Session & Integrity</span>
                <strong className="text-slate-200 truncate block">
                  {durationMinutes}m · {difficulty} · {interviewerGender === "male" ? "Marcus" : "Elena"} · {INTEGRITY_MODE_DEFINITIONS[integrityMode].label}
                </strong>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-2 border-t border-slate-800/80">
              <div className="text-[11px] text-slate-400">
                Mode: <strong className="text-slate-200">{interviewType}</strong> | JD:{" "}
                <strong className="text-slate-200">{jobDescriptionText.trim() ? "Custom JD Attached" : "Role-Calibrated Standard Rubric"}</strong>
                {entitlements && !entitlements.canStartInterview && (
                  <div className="text-[11px] text-amber-400/90 pt-1">
                    Free interview allowance used on this account/device — purchase credits or use Refer &amp; Earn.
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
              {accessLoading ? (
                <button
                  type="button"
                  disabled
                  className="w-full sm:w-auto px-8 py-3.5 bg-slate-800 text-slate-400 text-xs font-bold rounded-xl shadow-xl flex items-center justify-center gap-2 cursor-not-allowed"
                >
                  <RefreshCw className="w-4 h-4 animate-spin text-slate-400" />
                  <span>Verifying Access...</span>
                </button>
              ) : !entitlements || !entitlements.canStartInterview ? (
                <button
                  type="button"
                  onClick={() => setIsPaywallOpen(true)}
                  className="w-full sm:w-auto px-8 py-3.5 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-xl shadow-xl shadow-amber-600/30 flex items-center justify-center gap-2 transition-all hover:scale-105 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Unlock Interview</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <LoadingButton
                  type="button"
                  onClick={handleStartInterview}
                  isLoading={isSubmitting}
                  loadingText="Preparing Studio..."
                  variant={
                    entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED"
                      ? "primary"
                      : entitlements.freeRemaining > 0
                      ? "emerald"
                      : "primary"
                  }
                  size="md"
                  icon={ArrowRight}
                  iconPosition="right"
                  className="w-full sm:w-auto px-8 py-3.5 rounded-xl text-xs font-bold shadow-xl cursor-pointer"
                >
                  <span>
                    {entitlements.statusCode === "FOUNDER_UNLIMITED" || entitlements.accessType === "FOUNDER_UNLIMITED"
                      ? "Start Founder Demo Interview (Unlimited)"
                      : entitlements.isDemoAccount && (entitlements.demoRemaining ?? entitlements.paidRemaining) > 0
                      ? `Start Demo Interview (${entitlements.demoRemaining ?? entitlements.paidRemaining} Left)`
                      : entitlements.referralRemaining > 0
                      ? `Start AI Interview (${entitlements.referralRemaining} Free Available)`
                      : entitlements.freeRemaining > 0
                      ? "Start Free Interview (1 Available)"
                      : entitlements.paidRemaining > 0
                      ? `Start Interview (${entitlements.paidRemaining} Available)`
                      : entitlements.activeSubscription && entitlements.activeSubscription.interviewsRemaining > 0
                      ? `Start Interview (${entitlements.activeSubscription.interviewsRemaining} Left)`
                      : "Enter Interview Room"}
                  </span>
                </LoadingButton>
              )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Preparation Stage Progress Modal Overlay */}
      {isSubmitting && (
        <div className="fixed inset-0 z-50 bg-[#06070d]/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full animate-in fade-in zoom-in-95 duration-150">
            <StageProgressIndicator
              title="Preparing Your AI Interview Room"
              stages={[
                { id: "context", label: "Ingesting candidate profile & context", description: "Parsing resume & target domain" },
                { id: "analysis", label: "Analyzing architecture & project signals", description: "Calibrating role competencies" },
                { id: "questions", label: "Synthesizing AI interviewer questions", description: "Formulating adaptive technical scenarios" },
                { id: "room", label: "Connecting to live interview studio", description: "Starting low-latency voice pipeline" },
              ]}
              activeStageIndex={submittingStageIndex}
            />
          </div>
        </div>
      )}

      <InterviewPaywallModal
        isOpen={isPaywallOpen}
        onClose={() => setIsPaywallOpen(false)}
        onSuccess={handlePaywallSuccess}
        isDeviceLimit={isDeviceLimit || Boolean(entitlements?.deviceTrialAlreadyUsed)}
      />

      {/* Edit / Supplement Project Details Modal */}
      {isEditModalOpen && editingProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
          <div className="bg-[#08090f] border border-white/10 rounded-3xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-indigo-400" />
                <h3 className="text-sm font-bold text-white">Edit / Supplement Project Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div>
                <label className="font-semibold text-slate-300 block mb-1">Project Name / Title</label>
                <input
                  type="text"
                  value={editingProject.name}
                  onChange={(e) => setEditingProject({ ...editingProject, name: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Problem Being Solved</label>
                <textarea
                  rows={2}
                  value={editingProject.problem || ""}
                  onChange={(e) => setEditingProject({ ...editingProject, problem: e.target.value })}
                  placeholder="What core engineering or business problem does this solve?"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-white text-xs focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Proposed Solution & Technical Architecture</label>
                <textarea
                  rows={2}
                  value={editingProject.solution || editingProject.architecture || ""}
                  onChange={(e) =>
                    setEditingProject({
                      ...editingProject,
                      solution: e.target.value,
                      architecture: e.target.value,
                    })
                  }
                  placeholder="How is the solution designed? (Components, caching, queue, databases)"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-white text-xs focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Technologies & Frameworks (comma-separated)</label>
                <input
                  type="text"
                  value={Array.isArray(editingProject.technologies) ? editingProject.technologies.join(", ") : ""}
                  onChange={(e) =>
                    setEditingProject({
                      ...editingProject,
                      technologies: e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="e.g. Next.js, Node.js, PostgreSQL, Redis, Docker"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:ring-1 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-300 block mb-1">Your Individual Contribution</label>
                <textarea
                  rows={2}
                  value={
                    Array.isArray(editingProject.candidateContribution)
                      ? editingProject.candidateContribution.join(", ")
                      : editingProject.candidateContribution || ""
                  }
                  onChange={(e) => setEditingProject({ ...editingProject, candidateContribution: e.target.value })}
                  placeholder="What specific components, algorithms, or pipelines did YOU build yourself?"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-white text-xs focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">Key Metrics / Outcomes</label>
                  <input
                    type="text"
                    value={Array.isArray(editingProject.metrics) ? editingProject.metrics.join(", ") : ""}
                    onChange={(e) =>
                      setEditingProject({
                        ...editingProject,
                        metrics: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="e.g. 50ms latency, 99.2% accuracy, 10k RPS"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-300 block mb-1">GitHub Repo URL</label>
                  <input
                    type="text"
                    value={editingProject.githubUrl || ""}
                    onChange={(e) => setEditingProject({ ...editingProject, githubUrl: e.target.value })}
                    placeholder="https://github.com/..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs focus:ring-1 focus:ring-indigo-500 font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-white/10 flex items-center justify-end gap-2 bg-white/[0.02]">
              <button
                type="button"
                onClick={() => setIsEditModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (editingProject) {
                    const idx = extractedProjects.findIndex(
                      (p) => (p.id && p.id === editingProject.id) || p.name === editingProject.name
                    );
                    let updated: ExtractedProject[];
                    if (idx >= 0) {
                      updated = [...extractedProjects];
                      updated[idx] = { ...editingProject, missingInformation: [] };
                    } else {
                      updated = [...extractedProjects, { ...editingProject, missingInformation: [] }];
                    }
                    setExtractedProjects(updated);
                    setSelectedProjectId(editingProject.id || editingProject.name);
                    if (editingProject.githubUrl) {
                      setGithubRepoUrl(editingProject.githubUrl);
                    }
                    setIsEditModalOpen(false);
                  }
                }}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-lg"
              >
                Save Project Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
