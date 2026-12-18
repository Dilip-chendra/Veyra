"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  FileText,
  Upload,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Download,
  Mic,
  MicOff,
  PhoneOff,
  Target,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Cpu,
  Plus,
  Trash2,
  Save,
  Volume2,
} from "lucide-react";
import {
  RESUME_TARGET_ROLES,
  type ResumeAnalysisMode,
  type ResumeIntelligenceReport,
} from "@/lib/resume/intelligenceEngine";
import {
  renderResumePlainText,
  type ResumeBuilderDraft,
  type ResumeTemplateId,
} from "@/lib/resume/resumeExporter";

type WorkspaceTab = "diagnostics" | "builder" | "multi_jd" | "advisor" | "roadmap";

const SAMPLE_RESUME_TEXT = `Aarav Mehta
Senior Full-Stack & Distributed Systems Engineer
aarav.mehta@example.test | +91 98765 43210 | https://github.com/aarav-systems | https://linkedin.com/in/aaravmehta

SUMMARY
Full-stack engineer with 4+ years building resilient TypeScript, Next.js, Node.js, and PostgreSQL web applications and real-time voice workflows.

EXPERIENCE
Senior Software Engineer — FinScale Cloud (2023 - Present)
- Architected idempotent webhook reconciliation ledger in PostgreSQL and Redis, reducing duplicate payment failures by 94% across 180k daily events.
- Optimized Next.js SSR API caching pipelines, lowering p99 response latency from 420ms to 38ms under 2,500 rps load.
- Worked on the notification microservice and helped with onboarding docs.

Software Engineer — NovaGrid Systems (2021 - 2023)
- Built real-time Docker + CI/CD deployment pipeline using GitHub Actions, cutting release rollback time by 65%.
- Responsible for customer analytics dashboards in React and TypeScript.

PROJECTS
Veyrai Voice Telemetry Proxy | TypeScript, WebSocket, PostgreSQL, Docker
- Engineered sub-200ms streaming transcript persistence layer with automated PII redaction.

TECHNICAL SKILLS
TypeScript, JavaScript, React, Next.js, Node.js, PostgreSQL, Redis, Docker, REST, Git, CI/CD

EDUCATION
B.Tech in Computer Science — NIT Surathkal (2017 - 2021)`;

function base64ToInt16Array(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export default function ResumeIntelligenceWorkspace() {
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [activeDoc, setActiveDoc] = useState<any>(null);
  const [analysis, setAnalysis] = useState<(ResumeIntelligenceReport & { id?: string }) | null>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [matchedJobs, setMatchedJobs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("diagnostics");

  // Upload & analysis inputs
  const [uploadFilename, setUploadFilename] = useState("My_Resume.txt");
  const [pasteText, setPasteText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ResumeAnalysisMode>("TARGET_ROLE");
  const [targetRoleKey, setTargetRoleKey] = useState("fullstack");
  const [jdEntries, setJdEntries] = useState<Array<{ jobTitle: string; companyName: string; jdText: string }>>([
    { jobTitle: "Senior Backend Engineer", companyName: "Target Co.", jdText: "" },
  ]);

  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Resume Builder state
  const [templateId, setTemplateId] = useState<ResumeTemplateId>("EXECUTIVE_GOLD");
  const [builderDraft, setBuilderDraft] = useState<ResumeBuilderDraft | null>(null);
  const [savingVersion, setSavingVersion] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);

  // Talk to Your Resume (Cartesia Managed Agent Voice Advisor) state
  const [advisorConsent, setAdvisorConsent] = useState(false);
  const [advisorStatus, setAdvisorStatus] = useState<
    "idle" | "connecting" | "active" | "completed" | "error"
  >("idle");
  const [advisorError, setAdvisorError] = useState<string | null>(null);
  const [advisorModel, setAdvisorModel] = useState<string | null>(null);
  const [advisorSessionId, setAdvisorSessionId] = useState<string | null>(null);
  const [advisorCallId, setAdvisorCallId] = useState<string | null>(null);
  const [advisorTranscript, setAdvisorTranscript] = useState<Array<{ role: string; text: string }>>([]);
  const [advisorMuted, setAdvisorMuted] = useState(false);
  const [advisorAiSpeaking, setAdvisorAiSpeaking] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const nextPlayRef = useRef<number>(0);
  const advisorMutedRef = useRef(false);
  const sessionStartRef = useRef<number>(0);

  useEffect(() => {
    advisorMutedRef.current = advisorMuted;
  }, [advisorMuted]);

  const loadDocumentList = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await fetch("/api/resume-intelligence", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.documents) ? data.documents : [];
      setDocuments(list);
      if (list.length > 0 && !selectedDocId) {
        await loadDocumentDetail(list[0].id);
      }
    } catch {
    } finally {
      setLoadingList(false);
    }
  }, [selectedDocId]);

  useEffect(() => {
    loadDocumentList();
  }, [loadDocumentList]);

  const loadDocumentDetail = async (docId: string) => {
    setSelectedDocId(docId);
    setStatusError(null);
    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(docId)}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to load resume workspace");
      }
      const data = await res.json();
      setActiveDoc(data.document);
      const latest = data.analyses?.[0] || null;
      if (latest) {
        setAnalysis({
          ...latest,
          attribution: {
            evaluationSource: latest.evaluationSource || "DETERMINISTIC_RUBRIC",
            evaluationProvider: latest.evaluationProvider || "VeyraiResumeEngine",
            evaluationModel: latest.evaluationModel || "deterministic-ats-rubric-v2",
            rubricVersion: latest.rubricVersion || "2026-12-18-v2",
            externalLlmUsed: false,
          },
        });
      }
      const verList = Array.isArray(data.versions) ? data.versions : [];
      setVersions(verList);
      if (verList[0]?.draft) {
        setBuilderDraft(verList[0].draft);
        setTemplateId(verList[0].templateId || "EXECUTIVE_GOLD");
      }
      setMatchedJobs(Array.isArray(data.matchedJobs) ? data.matchedJobs : []);
    } catch (err: any) {
      setStatusError(err?.message || "Could not load document.");
    }
  };

  const handleUploadAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile && !pasteText.trim()) {
      setStatusError("Upload a PDF/DOCX/TXT file or paste resume text to run Resume Intelligence.");
      return;
    }
    setSubmitting(true);
    setStatusError(null);
    setStatusNotice(null);

    try {
      let res: Response;
      if (selectedFile) {
        const form = new FormData();
        form.append("file", selectedFile);
        form.append("mode", mode);
        form.append("targetRoleKey", targetRoleKey);
        if (pasteText.trim()) form.append("text", pasteText);
        if (mode === "MULTI_JD") {
          form.append("jdInputs", JSON.stringify(jdEntries.filter((j) => j.jdText.trim())));
        }
        res = await fetch("/api/resume-intelligence", { method: "POST", body: form });
      } else {
        res = await fetch("/api/resume-intelligence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: uploadFilename,
            text: pasteText,
            mode,
            targetRoleKey,
            jdInputs: mode === "MULTI_JD" ? jdEntries.filter((j) => j.jdText.trim()) : [],
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Resume analysis failed.");

      setActiveDoc(data.document);
      setSelectedDocId(data.document.id);
      setAnalysis(data.analysis);
      setMatchedJobs(data.matchedJobs || []);
      if (data.initialVersion) {
        setVersions([data.initialVersion]);
        setBuilderDraft(data.initialVersion.draft);
        setTemplateId(data.initialVersion.templateId || "EXECUTIVE_GOLD");
      }
      setSelectedFile(null);
      setPasteText("");
      setStatusNotice(
        `Analyzed "${data.document.title}" cleanly (${data.analysis.overallScore}/100 • ${data.analysis.gradeLabel}).`
      );
      await loadDocumentList();
    } catch (err: any) {
      setStatusError(err?.message || "Failed to analyze resume.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReAnalyzeMode = async (overrideMode?: ResumeAnalysisMode, overrideRole?: string) => {
    if (!selectedDocId) return;
    setSubmitting(true);
    setStatusError(null);
    const nextMode = overrideMode || mode;
    const nextRole = overrideRole || targetRoleKey;
    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: nextMode,
          targetRoleKey: nextRole,
          jdInputs: nextMode === "MULTI_JD" ? jdEntries.filter((j) => j.jdText.trim()) : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Re-analysis failed");
      setAnalysis(data.analysis);
      setMatchedJobs(data.matchedJobs || []);
      setStatusNotice(`Updated ${nextMode} diagnostic score: ${data.analysis.overallScore}/100.`);
    } catch (err: any) {
      setStatusError(err?.message || "Re-analysis failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveBuilderVersion = async () => {
    if (!selectedDocId || !builderDraft) return;
    setSavingVersion(true);
    setStatusError(null);
    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          draft: builderDraft,
          targetRoleKey: mode === "TARGET_ROLE" ? targetRoleKey : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save draft snapshot.");
      setVersions((prev) => [data.version, ...prev]);
      if (data.analysis) setAnalysis((prev) => ({ ...(prev || {}), ...data.analysis }));
      setStatusNotice(
        `Saved ${data.version.label} (New ATS Score: ${data.version.scoreSnapshot}/100).`
      );
    } catch (err: any) {
      setStatusError(err?.message || "Save failed.");
    } finally {
      setSavingVersion(false);
    }
  };

  const handleExport = async (format: "pdf" | "docx" | "txt" | "json") => {
    if (!selectedDocId) return;
    setExportingFormat(format);
    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, templateId, draft: builderDraft }),
      });
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(activeDoc?.title || "veyrai_resume").replace(/\s+/g, "_")}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setStatusError(err?.message || `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!confirm("Delete this resume document and its analysis history?")) return;
    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(docId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== docId));
        if (selectedDocId === docId) {
          setSelectedDocId(null);
          setActiveDoc(null);
          setAnalysis(null);
        }
      }
    } catch {}
  };

  // Stop & redact Talk to Your Resume voice advisor cleanly
  const stopAdvisorSession = useCallback(async () => {
    try {
      wsRef.current?.close(1000, "Advisor ended");
    } catch {}
    wsRef.current = null;
    if (micCtxRef.current && micCtxRef.current.state !== "closed") {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    if (playCtxRef.current && playCtxRef.current.state !== "closed") {
      playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
    setAdvisorAiSpeaking(false);

    if (selectedDocId && advisorSessionId) {
      const dur = sessionStartRef.current
        ? Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000))
        : 0;
      await fetch(`/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/advisor`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: advisorSessionId,
          callId: advisorCallId,
          transcript: advisorTranscript,
          durationSeconds: dur,
        }),
      }).catch(() => {});
    }
    setAdvisorStatus("completed");
  }, [selectedDocId, advisorSessionId, advisorCallId, advisorTranscript]);

  useEffect(() => {
    return () => {
      try { wsRef.current?.close(1000, "Unmount"); } catch {}
      try { micCtxRef.current?.close(); } catch {}
      try { playCtxRef.current?.close(); } catch {}
    };
  }, []);

  const startAdvisorSession = async () => {
    if (!selectedDocId) return;
    if (!advisorConsent) {
      setAdvisorError("Please confirm the explicit voice processing & recording redaction consent first.");
      return;
    }
    setAdvisorStatus("connecting");
    setAdvisorError(null);
    setAdvisorTranscript([]);

    try {
      const res = await fetch(`/api/resume-intelligence/${encodeURIComponent(selectedDocId)}/advisor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consentAccepted: true,
          analysisId: analysis?.id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.advisorAvailable || !data.wsUrl) {
        throw new Error(data.reason || data.error || "Cartesia Resume Advisor unavailable.");
      }

      setAdvisorModel(data.modelDisplayName || data.modelId || "gpt-5.4-mini");
      setAdvisorSessionId(data.sessionId);
      sessionStartRef.current = Date.now();

      const ws = new WebSocket(data.wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify(data.sessionCreatePayload));
      };

      ws.onmessage = async (evt) => {
        try {
          const msg = JSON.parse(String(evt.data));
          if (msg.type === "session_ready") {
            setAdvisorStatus("active");
            if (msg.call_id) setAdvisorCallId(msg.call_id);
            // Open mic capture
            try {
              const stream = await navigator.mediaDevices.getUserMedia({
                audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1, sampleRate: 16000 },
              });
              const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
              const micCtx = new AudioCtx({ sampleRate: 16000 });
              micCtxRef.current = micCtx;
              const source = micCtx.createMediaStreamSource(stream);
              const proc = micCtx.createScriptProcessor(1024, 1, 1);
              proc.onaudioprocess = (ev) => {
                if (advisorMutedRef.current || ws.readyState !== WebSocket.OPEN) return;
                const ch = ev.inputBuffer.getChannelData(0);
                const pcm = new Int16Array(ch.length);
                for (let i = 0; i < ch.length; i++) {
                  const s = Math.max(-1, Math.min(1, ch[i]));
                  pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
                }
                ws.send(JSON.stringify({ type: "audio_input", audio: arrayBufferToBase64(pcm.buffer) }));
              };
              source.connect(proc);
              proc.connect(micCtx.destination);
            } catch {
              setAdvisorError("Microphone permission denied; listening to advisor audio output only.");
            }
          } else if (msg.type === "audio_output" && typeof msg.audio === "string") {
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            if (!playCtxRef.current || playCtxRef.current.state === "closed") {
              playCtxRef.current = new AudioCtx({ sampleRate: 16000 });
              nextPlayRef.current = playCtxRef.current.currentTime;
            }
            const pCtx = playCtxRef.current;
            const pcm16 = base64ToInt16Array(msg.audio);
            const f32 = new Float32Array(pcm16.length);
            for (let i = 0; i < pcm16.length; i++) f32[i] = pcm16[i] / 32768;
            const buf = pCtx.createBuffer(1, f32.length, 16000);
            buf.copyToChannel(f32, 0);
            const src = pCtx.createBufferSource();
            src.buffer = buf;
            src.connect(pCtx.destination);
            setAdvisorAiSpeaking(true);
            src.onended = () => setAdvisorAiSpeaking(false);
            const startAt = Math.max(pCtx.currentTime, nextPlayRef.current);
            src.start(startAt);
            nextPlayRef.current = startAt + buf.duration;
          } else if (msg.type === "transcript" || msg.type === "user_transcript") {
            if (msg.is_final && msg.text) {
              setAdvisorTranscript((prev) => [...prev, { role: "candidate", text: String(msg.text) }]);
            }
          } else if (msg.type === "turn_ended" && msg.text) {
            setAdvisorTranscript((prev) => [...prev, { role: "advisor", text: String(msg.text) }]);
          }
        } catch {}
      };

      ws.onerror = () => {
        setAdvisorStatus("error");
        setAdvisorError("WebSocket connection to Cartesia Resume Advisor failed.");
      };
    } catch (err: any) {
      setAdvisorStatus("error");
      setAdvisorError(err?.message || "Failed to start Resume Advisor.");
    }
  };

  return (
    <div className="min-h-screen bg-[#06070d] text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFE57F]/10 border border-[#FFE57F]/30 text-[11px] font-mono uppercase tracking-wider text-[#FFE57F]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Veyrai Resume Intelligence</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
              Evidence-First Resume &amp; Career Intelligence
            </h1>
            <p className="text-sm text-slate-400 max-w-2xl">
              6-dimension deterministic ATS diagnostics, prompt-injection protection, non-fabricating bullet rewrites, real PDF/DOCX export, and interactive voice coaching powered by Cartesia Managed Agents.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="px-3 py-1.5 rounded-lg bg-emerald-950/60 border border-emerald-700/40 text-emerald-300 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              <span>ATS Engine: DETERMINISTIC_RUBRIC ($0 External LLM)</span>
            </span>
            <Link
              href="/resumes"
              className="px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-slate-300 hover:text-white transition"
            >
              Classic Resumes Vault
            </Link>
          </div>
        </div>

        {/* Alerts */}
        {statusError && (
          <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-700/60 text-xs text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{statusError}</span>
          </div>
        )}
        {statusNotice && (
          <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-700/60 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Main 12-Col Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Upload & Document Vault */}
          <div className="lg:col-span-4 space-y-5">
            <form
              onSubmit={handleUploadAnalyze}
              className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-4 shadow-xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[#FFE57F]" />
                  <span>Ingest &amp; Benchmark Resume</span>
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setUploadFilename("Sample_Senior_Fullstack_Resume.txt");
                    setPasteText(SAMPLE_RESUME_TEXT);
                    setSelectedFile(null);
                  }}
                  className="text-[11px] text-[#FFE57F] hover:underline cursor-pointer"
                >
                  Load Sample
                </button>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1.5">
                  Upload PDF, DOCX, or TXT (max 5 MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setSelectedFile(f);
                    if (f) setUploadFilename(f.name);
                  }}
                  className="block w-full text-xs text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#FFE57F]/15 file:text-[#FFE57F] file:font-semibold hover:file:bg-[#FFE57F]/25 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Or Paste Resume Text</label>
                <textarea
                  rows={5}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Paste plain resume text here..."
                  className="w-full rounded-xl bg-slate-950 border border-white/10 px-3 py-2 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-[#FFE57F]/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Evaluation Mode
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as ResumeAnalysisMode)}
                    className="w-full rounded-lg bg-slate-950 border border-white/10 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="GENERAL">General Engineering</option>
                    <option value="TARGET_ROLE">Target Role (20 Roles)</option>
                    <option value="MULTI_JD">Multi-JD Match</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                    Target Profile
                  </label>
                  <select
                    value={targetRoleKey}
                    onChange={(e) => setTargetRoleKey(e.target.value)}
                    disabled={mode === "GENERAL"}
                    className="w-full rounded-lg bg-slate-950 border border-white/10 px-2.5 py-2 text-xs text-white disabled:opacity-50"
                  >
                    {RESUME_TARGET_ROLES.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FFE57F] hover:bg-[#ffd952] text-slate-950 font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Running Diagnostics..." : "Analyze Resume"}
              </button>
            </form>

            {/* Saved Documents Library */}
            <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Your Resume Vault ({documents.length})
                </h3>
              </div>
              {loadingList ? (
                <p className="text-xs text-slate-500">Loading documents...</p>
              ) : documents.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No analyzed documents yet. Click &ldquo;Load Sample&rdquo; above or upload your resume.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {documents.map((doc) => {
                    const isSelected = selectedDocId === doc.id;
                    return (
                      <div
                        key={doc.id}
                        className={`p-3 rounded-xl border transition flex items-start justify-between gap-2 ${
                          isSelected
                            ? "bg-[#FFE57F]/10 border-[#FFE57F]/50"
                            : "bg-slate-950/80 border-white/10 hover:border-white/25"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => loadDocumentDetail(doc.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-xs font-bold text-white truncate">{doc.title}</div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            {doc.extractionMethod} • Quality {doc.extractionQuality}%
                          </div>
                          {doc.latestAnalysis && (
                            <div className="mt-1 inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#FFE57F]">
                              <span>{doc.latestAnalysis.overallScore}/100</span>
                              <span className="text-slate-500">•</span>
                              <span>{doc.latestAnalysis.gradeLabel}</span>
                            </div>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(doc.id)}
                          title="Delete document"
                          className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Interactive 5-Tab Workspace */}
          <div className="lg:col-span-8 space-y-5">
            {/* Tabs */}
            <div className="flex flex-wrap gap-2 bg-slate-900/80 border border-white/10 p-1.5 rounded-2xl">
              {(
                [
                  { id: "diagnostics", label: "ATS Score & Diagnostics", icon: ShieldCheck },
                  { id: "builder", label: "Rewrite & Builder", icon: FileText },
                  { id: "multi_jd", label: "Target Roles & Multi-JD", icon: Layers },
                  { id: "advisor", label: "Talk to Your Resume", icon: Mic },
                  { id: "roadmap", label: "7/30/90 Roadmap & Jobs", icon: Target },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-[#FFE57F] text-slate-950"
                        : "text-slate-300 hover:text-white hover:bg-white/[0.05]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {!activeDoc || !analysis ? (
              <div className="p-10 rounded-2xl bg-slate-900/70 border border-white/10 text-center space-y-3">
                <FileText className="w-10 h-10 text-[#FFE57F]/70 mx-auto" />
                <h3 className="text-lg font-bold text-white">No Resume Selected Yet</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Upload a PDF/DOCX/TXT resume on the left or click &ldquo;Load Sample&rdquo; to inspect Veyrai&apos;s 6-dimension ATS rubric, non-fabricating bullet coach, and Cartesia Resume Advisor.
                </p>
              </div>
            ) : (
              <>
                {/* Prompt Injection Firewall Banner */}
                {activeDoc.promptInjectionDetected && (
                  <div className="p-4 rounded-2xl bg-amber-950/60 border border-amber-600/60 text-xs text-amber-200 flex items-start gap-3">
                    <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-amber-300">Prompt-Injection Firewall Triggered:</strong>{" "}
                      Embedded manipulation strings ({(activeDoc.promptInjectionFlags || []).join(", ")}) were neutralized prior to scoring and voice grounding.
                    </div>
                  </div>
                )}

                {/* TAB 1: ATS SCORE & DIAGNOSTICS */}
                {activeTab === "diagnostics" && (
                  <div className="space-y-5">
                    <div className="p-6 rounded-2xl bg-slate-900/80 border border-white/10 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                      <div className="md:col-span-4 flex flex-col items-center justify-center p-5 rounded-2xl bg-slate-950 border border-[#FFE57F]/25">
                        <div className="text-[11px] font-mono uppercase text-slate-400">
                          Overall Readiness Score
                        </div>
                        <div className="text-5xl font-extrabold text-[#FFE57F] mt-1">
                          {analysis.overallScore}
                          <span className="text-lg text-slate-500">/100</span>
                        </div>
                        <div className="mt-2 px-3 py-0.5 rounded-full bg-[#FFE57F]/15 text-[#FFE57F] text-xs font-bold">
                          {analysis.gradeLabel}
                        </div>
                        <div className="mt-3 text-[10px] font-mono text-slate-400 text-center">
                          {analysis.attribution?.evaluationSource} • {analysis.attribution?.rubricVersion}
                        </div>
                      </div>

                      <div className="md:col-span-8 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-bold text-white">
                            Benchmark: {analysis.targetRoleTitle || analysis.mode}
                          </h3>
                          <span className="text-[11px] font-mono text-emerald-300">
                            ATS Parseability: {analysis.atsCompatibilityScore}%
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {(analysis.dimensionScores || []).map((dim) => (
                            <div key={dim.key} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-200 font-medium">
                                  {dim.label}{" "}
                                  <span className="text-slate-500 font-mono text-[10px]">
                                    ({dim.weightPercent}%)
                                  </span>
                                </span>
                                <span className="font-mono font-bold text-[#FFE57F]">
                                  {dim.score}/100
                                </span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-950 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    dim.score >= 78
                                      ? "bg-emerald-400"
                                      : dim.score >= 58
                                      ? "bg-[#FFE57F]"
                                      : "bg-rose-400"
                                  }`}
                                  style={{ width: `${dim.score}%` }}
                                />
                              </div>
                              <p className="text-[11px] text-slate-400">{dim.guidance}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Matched vs Missing Keywords */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                          Verified Matched Skills ({analysis.matchedKeywords?.length || 0})
                        </h4>
                        <div className="flex flex-wrap gap-1.5">
                          {(analysis.matchedKeywords || []).map((kw) => (
                            <span
                              key={kw}
                              className="px-2.5 py-1 rounded-lg bg-emerald-950/70 border border-emerald-700/40 text-emerald-200 text-xs font-mono"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                          Missing Core Benchmark Skills ({analysis.missingKeywords?.critical?.length || 0})
                        </h4>
                        <div className="flex flex-wrap gap-1.5">
                          {(analysis.missingKeywords?.critical || []).map((kw) => (
                            <span
                              key={kw}
                              className="px-2.5 py-1 rounded-lg bg-amber-950/60 border border-amber-700/40 text-amber-200 text-xs font-mono"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: HONEST BULLET REWRITES & BUILDER + EXPORTS */}
                {activeTab === "builder" && (
                  <div className="space-y-5">
                    {/* Honest Weak-Bullet Rewrites */}
                    <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">
                          Honest Bullet Coach (Zero Fabricated Metrics)
                        </h3>
                        <span className="text-[10px] font-mono text-[#FFE57F]">
                          Only fill placeholders with verified numbers
                        </span>
                      </div>
                      {(analysis.weakBulletRewrites || []).length === 0 ? (
                        <p className="text-xs text-emerald-300">
                          All parsed bullets already include strong ownership verbs or quantified outcomes.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {analysis.weakBulletRewrites.map((item, idx) => (
                            <div
                              key={idx}
                              className="p-4 rounded-xl bg-slate-950 border border-white/10 space-y-2 text-xs"
                            >
                              <div className="text-rose-300">
                                <strong>Original:</strong> {item.original}
                              </div>
                              <div className="text-slate-400 text-[11px]">
                                <strong>Diagnostic:</strong> {item.issue}
                              </div>
                              <div className="text-emerald-300">
                                <strong>Suggested Template:</strong> {item.suggestedTemplate}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Interactive Multi-Template Builder & Real Export */}
                    {builderDraft && (
                      <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-bold text-white">ATS Resume Builder &amp; Export</h3>
                            <p className="text-[11px] text-slate-400">
                              Select a parser-safe layout, refine fields, save version snapshots, and download real PDF/DOCX/TXT/JSON files.
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={templateId}
                              onChange={(e) => setTemplateId(e.target.value as ResumeTemplateId)}
                              className="rounded-lg bg-slate-950 border border-white/10 px-2.5 py-1.5 text-xs text-white"
                            >
                              <option value="EXECUTIVE_GOLD">Executive Gold</option>
                              <option value="MINIMAL_ATS">Minimal ATS Parser-Safe</option>
                              <option value="TECHNICAL_ENGINEERING">Technical Engineering First</option>
                            </select>
                            <button
                              type="button"
                              onClick={handleSaveBuilderVersion}
                              disabled={savingVersion}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFE57F] text-slate-950 text-xs font-bold cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>{savingVersion ? "Saving..." : "Save Snapshot & Re-Score"}</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <input
                            value={builderDraft.fullName}
                            onChange={(e) => setBuilderDraft({ ...builderDraft, fullName: e.target.value })}
                            placeholder="Full Name"
                            className="rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-white"
                          />
                          <input
                            value={builderDraft.headline}
                            onChange={(e) => setBuilderDraft({ ...builderDraft, headline: e.target.value })}
                            placeholder="Target Headline"
                            className="rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-white"
                          />
                          <input
                            value={builderDraft.email}
                            onChange={(e) => setBuilderDraft({ ...builderDraft, email: e.target.value })}
                            placeholder="Email"
                            className="rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-white"
                          />
                          <input
                            value={builderDraft.skills.join(", ")}
                            onChange={(e) =>
                              setBuilderDraft({
                                ...builderDraft,
                                skills: e.target.value
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                            placeholder="Comma-separated technical skills"
                            className="rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">Summary</label>
                          <textarea
                            rows={2}
                            value={builderDraft.summary}
                            onChange={(e) => setBuilderDraft({ ...builderDraft, summary: e.target.value })}
                            className="w-full rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Primary Experience Bullets (one per line)
                          </label>
                          <textarea
                            rows={4}
                            value={(builderDraft.experience[0]?.bullets || []).join("\n")}
                            onChange={(e) => {
                              const nextExp = [...builderDraft.experience];
                              nextExp[0] = {
                                ...(nextExp[0] || { role: "Engineer", company: "Company", period: "" }),
                                bullets: e.target.value.split("\n"),
                              };
                              setBuilderDraft({ ...builderDraft, experience: nextExp });
                            }}
                            className="w-full rounded-lg bg-slate-950 border border-white/10 px-3 py-2 text-xs text-white"
                          />
                        </div>

                        {/* Preview & Export Strip */}
                        <div className="p-4 rounded-xl bg-slate-950 border border-white/10 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-mono uppercase text-slate-400">
                              Live ATS Plaintext Preview ({versions.length} saved snapshot{versions.length === 1 ? "" : "s"})
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {(["pdf", "docx", "txt", "json"] as const).map((fmt) => (
                                <button
                                  key={fmt}
                                  type="button"
                                  onClick={() => handleExport(fmt)}
                                  disabled={exportingFormat === fmt}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[11px] font-mono uppercase text-white cursor-pointer"
                                >
                                  <Download className="w-3 h-3 text-[#FFE57F]" />
                                  <span>{exportingFormat === fmt ? "..." : fmt}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                          <pre className="text-[11px] text-slate-300 font-mono whitespace-pre-wrap max-h-56 overflow-y-auto">
                            {renderResumePlainText(builderDraft, templateId)}
                          </pre>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: MULTI-JD & 20 TARGET ROLES COMPARISON */}
                {activeTab === "multi_jd" && (
                  <div className="p-6 rounded-2xl bg-slate-900/80 border border-white/10 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Multi-JD Comparison &amp; 20 Target Role Profiles
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Compare your resume against specific Job Descriptions side by side or re-score against any of 20 role profiles.
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <select
                          value={targetRoleKey}
                          onChange={(e) => {
                            setTargetRoleKey(e.target.value);
                            setMode("TARGET_ROLE");
                            handleReAnalyzeMode("TARGET_ROLE", e.target.value);
                          }}
                          className="rounded-lg bg-slate-950 border border-white/10 px-3 py-1.5 text-xs text-white"
                        >
                          {RESUME_TARGET_ROLES.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {jdEntries.map((jd, idx) => (
                        <div key={idx} className="p-4 rounded-xl bg-slate-950 border border-white/10 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <input
                              value={jd.jobTitle}
                              onChange={(e) => {
                                const copy = [...jdEntries];
                                copy[idx].jobTitle = e.target.value;
                                setJdEntries(copy);
                              }}
                              placeholder="Job Title"
                              className="rounded-lg bg-slate-900 border border-white/10 px-3 py-1.5 text-white"
                            />
                            <input
                              value={jd.companyName}
                              onChange={(e) => {
                                const copy = [...jdEntries];
                                copy[idx].companyName = e.target.value;
                                setJdEntries(copy);
                              }}
                              placeholder="Company Name"
                              className="rounded-lg bg-slate-900 border border-white/10 px-3 py-1.5 text-white"
                            />
                          </div>
                          <textarea
                            rows={3}
                            value={jd.jdText}
                            onChange={(e) => {
                              const copy = [...jdEntries];
                              copy[idx].jdText = e.target.value;
                              setJdEntries(copy);
                            }}
                            placeholder="Paste full Job Description requirements..."
                            className="w-full rounded-lg bg-slate-900 border border-white/10 px-3 py-2 text-xs text-slate-200"
                          />
                        </div>
                      ))}

                      <div className="flex flex-wrap gap-2">
                        {jdEntries.length < 4 && (
                          <button
                            type="button"
                            onClick={() =>
                              setJdEntries([...jdEntries, { jobTitle: "", companyName: "", jdText: "" }])
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/[0.06] border border-white/15 text-xs text-slate-200 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Another JD</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setMode("MULTI_JD");
                            handleReAnalyzeMode("MULTI_JD");
                          }}
                          disabled={submitting}
                          className="px-4 py-1.5 rounded-lg bg-[#FFE57F] text-slate-950 font-bold text-xs cursor-pointer"
                        >
                          Run Side-by-Side JD Match
                        </button>
                      </div>
                    </div>

                    {(analysis.multiJdComparisons || []).length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                        {analysis.multiJdComparisons.map((row) => (
                          <div
                            key={row.index}
                            className="p-4 rounded-xl bg-slate-950 border border-[#FFE57F]/25 space-y-2 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-bold text-white">{row.jobTitle}</div>
                                <div className="text-[11px] text-slate-400">{row.companyName}</div>
                              </div>
                              <div className="text-xl font-extrabold text-[#FFE57F]">{row.matchScore}%</div>
                            </div>
                            <div className="text-[11px] text-emerald-300">
                              Matched: {row.matchedKeywords.join(", ") || "none"}
                            </div>
                            <div className="text-[11px] text-amber-300">
                              Gaps: {row.missingKeywords.join(", ") || "none"}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: TALK TO YOUR RESUME (CARTESIA MANAGED AGENT) */}
                {activeTab === "advisor" && (
                  <div className="p-6 rounded-2xl bg-slate-900/80 border border-white/10 space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div>
                        <h3 className="text-base font-bold text-white flex items-center gap-2">
                          <Volume2 className="w-4 h-4 text-[#FFE57F]" />
                          <span>Talk to Your Resume — Cartesia Voice Advisor</span>
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                          Speak live with Elena Rostova via Cartesia Managed Agents grounded in your exact ATS diagnostics and verified claims.
                        </p>
                      </div>
                      {advisorModel && (
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-950 border border-emerald-700/50 text-[10px] font-mono text-emerald-300">
                          {advisorModel}
                        </span>
                      )}
                    </div>

                    <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-950 border border-white/10 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={advisorConsent}
                        onChange={(e) => setAdvisorConsent(e.target.checked)}
                        className="mt-0.5 accent-[#FFE57F]"
                      />
                      <span>
                        I consent to real-time voice dialogue streamed through Cartesia Managed Agents for resume coaching. External Cartesia audio recordings are automatically redacted when the session completes.
                      </span>
                    </label>

                    {advisorError && (
                      <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700/50 text-xs text-rose-200">
                        {advisorError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      {advisorStatus !== "active" ? (
                        <button
                          type="button"
                          onClick={startAdvisorSession}
                          disabled={advisorStatus === "connecting"}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFE57F] hover:bg-[#ffd952] text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          <Mic className="w-4 h-4" />
                          <span>
                            {advisorStatus === "connecting"
                              ? "Connecting Cartesia Managed Agent..."
                              : "Start Voice Resume Coaching"}
                          </span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setAdvisorMuted(!advisorMuted)}
                            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                              advisorMuted
                                ? "bg-amber-950 border-amber-700 text-amber-200"
                                : "bg-slate-800 border-white/15 text-white"
                            }`}
                          >
                            {advisorMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                            <span>{advisorMuted ? "Unmute Mic" : "Mute Mic"}</span>
                          </button>
                          <button
                            type="button"
                            onClick={stopAdvisorSession}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                          >
                            <PhoneOff className="w-4 h-4" />
                            <span>End &amp; Redact Session</span>
                          </button>
                          <span className="text-xs font-mono text-emerald-300">
                            {advisorAiSpeaking ? "Elena is speaking..." : "Listening on Cartesia WebSocket"}
                          </span>
                        </>
                      )}
                    </div>

                    {advisorTranscript.length > 0 && (
                      <div className="p-4 rounded-xl bg-slate-950 border border-white/10 space-y-2 max-h-64 overflow-y-auto text-xs">
                        {advisorTranscript.map((turn, i) => (
                          <div key={i} className={turn.role === "advisor" ? "text-[#FFE57F]" : "text-slate-200"}>
                            <strong className="uppercase font-mono text-[10px] mr-2">
                              {turn.role === "advisor" ? "Elena:" : "You:"}
                            </strong>
                            <span>{turn.text}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: 7/30/90 ROADMAP + RESUME-TO-INTERVIEW & LIVE JOBS BRIDGES */}
                {activeTab === "roadmap" && (
                  <div className="space-y-5">
                    {/* Career Bridges */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="p-5 rounded-2xl bg-slate-900/80 border border-[#FFE57F]/30 space-y-3">
                        <h3 className="text-sm font-bold text-white">Practice Weak Areas Live</h3>
                        <p className="text-xs text-slate-400">
                          Launch an adaptive mock interview pre-seeded with your resume gaps and target role ({analysis.recommendedRoles?.[0]?.title || "Software Engineer"}).
                        </p>
                        <Link
                          href={`/interviews/new?role=${encodeURIComponent(
                            analysis.recommendedRoles?.[0]?.title || "Software Engineer"
                          )}&source=resume-intelligence`}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFE57F] text-slate-950 text-xs font-bold"
                        >
                          <span>Start Targeted Mock Interview</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>

                      <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                          <Briefcase className="w-4 h-4 text-emerald-400" />
                          <span>Top Fit Roles From Benchmark</span>
                        </h3>
                        <div className="space-y-1.5 text-xs">
                          {(analysis.recommendedRoles || []).slice(0, 3).map((r) => (
                            <div key={r.key} className="flex items-center justify-between text-slate-300">
                              <span>{r.title}</span>
                              <span className="font-mono font-bold text-[#FFE57F]">{r.fitScore}% fit</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* 7/30/90 Day Action Roadmap */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {[analysis.roadmap?.days7, analysis.roadmap?.days30, analysis.roadmap?.days90]
                        .filter(Boolean)
                        .map((m) => (
                          <div
                            key={m.horizon}
                            className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 space-y-2.5"
                          >
                            <div className="text-xs font-bold text-[#FFE57F]">{m.title}</div>
                            <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                              {m.actions.map((act, idx) => (
                                <li key={idx}>{act}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                    </div>

                    {/* Matching Verified Live Active Jobs */}
                    <div className="p-5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-3">
                      <h3 className="text-sm font-bold text-white">
                        Matching Live Veyrai Jobs ({matchedJobs.length})
                      </h3>
                      {matchedJobs.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          Explore all curated openings on the{" "}
                          <Link href="/jobs" className="text-[#FFE57F] underline">
                            Jobs &amp; Internships portal
                          </Link>
                          .
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {matchedJobs.map((job) => (
                            <Link
                              key={job.id}
                              href={`/jobs/${job.slug}`}
                              className="p-3.5 rounded-xl bg-slate-950 border border-white/10 hover:border-[#FFE57F]/50 transition flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-white truncate">{job.title}</div>
                                <div className="text-[11px] text-slate-400 truncate">
                                  {job.company} • {job.location}
                                </div>
                              </div>
                              <span className="text-[10px] font-mono text-emerald-300 shrink-0">
                                {job.matchCount} match
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
