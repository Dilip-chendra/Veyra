"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCode2,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  Webhook,
} from "lucide-react";

interface Props {
  orgId: string;
  orgSlug: string;
  orgName: string;
  activeSubTab: "assessments" | "cohorts" | "developers";
}

export function OrgPartnerStudioTabs({ orgId, orgSlug, orgName, activeSubTab }: Props) {
  const [studio, setStudio] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Assessment Studio State
  const [aTitle, setATitle] = useState("");
  const [aRole, setARole] = useState("Software Engineer");
  const [aMode, setAMode] = useState("MIXED");
  const [aDifficulty, setADifficulty] = useState("MID_LEVEL");
  const [aDuration, setADuration] = useState(30);
  const [aPassing, setAPassing] = useState(65);
  const [aProctoring, setAProctoring] = useState("STANDARD");
  const [aQuestionsText, setAQuestionsText] = useState("");
  const [aCsvText, setACsvText] = useState("");

  // Cohorts & CSV State
  const [cName, setCName] = useState("");
  const [cCode, setCCode] = useState("");
  const [csvInput, setCsvInput] = useState("name,email,cohort,externalId\nAsha Verma,asha.verma@example.test,Batch_2027,ext-101\nVikram Das,vikram.das@example.test,Batch_2027,ext-102");
  const [csvPreview, setCsvPreview] = useState<any>(null);
  const [selectedCohortId, setSelectedCohortId] = useState("");

  // Direct Hosted Launch Link State
  const [launchEmail, setLaunchEmail] = useState("");
  const [launchName, setLaunchName] = useState("");
  const [launchTemplateId, setLaunchTemplateId] = useState("");
  const [launchCohortId, setLaunchCohortId] = useState("");
  const [generatedLaunchUrl, setGeneratedLaunchUrl] = useState<string | null>(null);
  const [launchingLink, setLaunchingLink] = useState(false);

  // API Keys & Webhooks State
  const [keyName, setKeyName] = useState("");
  const [keyEnv, setKeyEnv] = useState<"SANDBOX" | "LIVE">("SANDBOX");
  const [mintedKeyOnce, setMintedKeyOnce] = useState<string | null>(null);
  const [whUrl, setWhUrl] = useState("");
  const [whEnv, setWhEnv] = useState<"SANDBOX" | "LIVE">("SANDBOX");
  const [mintedWhSecretOnce, setMintedWhSecretOnce] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/org/partner-studio?orgId=${encodeURIComponent(orgId)}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to load Partner Studio workspace.");
        return;
      }
      setStudio(json);
    } catch {
      setErrorMsg("Unable to load Partner Studio workspace.");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    const questions = aQuestionsText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((prompt) => ({ prompt, topic: aRole, weightPct: 25, expectedSignals: ["clarity", "trade-offs"] }));

    const res = await fetch("/api/org/partner-studio/assessments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: aTitle,
        roleTitle: aRole,
        mode: aMode,
        difficulty: aDifficulty,
        durationMinutes: aDuration,
        passingThreshold: aPassing,
        proctoringMode: aProctoring,
        questions,
        questionsCsv: aCsvText || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "Failed to save assessment.");
      return;
    }
    setStatusMsg(`Published Assessment "${json.assessment?.title}" (v${json.assessment?.version})`);
    setATitle("");
    setAQuestionsText("");
    setACsvText("");
    await loadData();
  };

  const handleDeleteAssessment = async (assessmentId: string) => {
    const res = await fetch("/api/org/partner-studio/assessments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", assessmentId }),
    });
    if (res.ok) {
      setStatusMsg("Assessment archived.");
      await loadData();
    }
  };

  const handleCreateCohort = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/org/partner-studio/cohorts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: cName, code: cCode }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "Failed to create cohort.");
      return;
    }
    setStatusMsg(`Cohort "${json.cohort?.name}" ready (${json.cohort?.code}).`);
    setCName("");
    setCCode("");
    await loadData();
  };

  const handleCsvImport = async (previewOnly: boolean) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await fetch("/api/org/partner-studio/learners/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        previewOnly,
        csvText: csvInput,
        cohortId: selectedCohortId || undefined,
        idempotencyKey: previewOnly ? undefined : `imp_${Date.now()}`,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "CSV processing failed.");
      return;
    }
    setCsvPreview(json);
    if (!previewOnly) {
      setStatusMsg(`Imported ${json.createdInvites} unique learner invite(s). Skipped ${json.duplicateCount} duplicates and ${json.invalidCount} invalid rows.`);
      await loadData();
    }
  };

  const handleMintKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMintedKeyOnce(null);
    const res = await fetch("/api/org/partner-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create",
        name: keyName || `${orgName} ${keyEnv} Key`,
        environment: keyEnv,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "Key issuance failed.");
      return;
    }
    setMintedKeyOnce(json.apiKeyOnce);
    setKeyName("");
    await loadData();
  };

  const handleRevokeKey = async (keyId: string) => {
    await fetch("/api/org/partner-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke", keyId }),
    });
    await loadData();
  };

  const handleGenerateHostedLaunch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setGeneratedLaunchUrl(null);
    setLaunchingLink(true);
    try {
      const res = await fetch("/api/org/partner-studio/launch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          learnerEmail: launchEmail.trim(),
          learnerName: launchName.trim() || undefined,
          assessmentTemplateId: launchTemplateId || studio?.assessments?.[0]?.id || undefined,
          cohortId: launchCohortId || undefined,
          expiresInMinutes: 1440,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "Unable to generate hosted launch link.");
        return;
      }
      setGeneratedLaunchUrl(json.launchUrl);
      setLaunchEmail("");
      setLaunchName("");
      setStatusMsg(`Single-use hosted assessment link generated for ${json.learnerEmail}.`);
      await loadData();
    } finally {
      setLaunchingLink(false);
    }
  };

  const handleRegisterWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMintedWhSecretOnce(null);
    const res = await fetch("/api/org/partner-studio/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: whUrl, environment: whEnv }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErrorMsg(json.error || "Webhook registration failed.");
      return;
    }
    setMintedWhSecretOnce(json.webhookSecretOnce);
    setWhUrl("");
    await loadData();
  };

  const handleTestWebhook = async (endpointId: string) => {
    const res = await fetch("/api/org/partner-studio/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "test", endpointId }),
    });
    const json = await res.json();
    if (res.ok) {
      setStatusMsg(`Dispatched signed test webhook (${json.deliveries?.[0]?.status || "checked"}).`);
      await loadData();
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-red-200 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" /> {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMsg}
        </div>
      )}

      {/* ASSESSMENT STUDIO TAB */}
      {activeSubTab === "assessments" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateAssessment} className="lg:col-span-5 p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#FFE57F]" /> Assessment Studio Builder
              </h3>
              <button type="button" onClick={loadData} className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1">
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Assessment Title *</label>
              <input value={aTitle} onChange={(e) => setATitle(e.target.value)} required placeholder="Backend Systems Screening Round" className="w-full px-3.5 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Target Role</label>
                <input value={aRole} onChange={(e) => setARole(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Mode</label>
                <select value={aMode} onChange={(e) => setAMode(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                  <option value="MIXED">Mixed (Voice + Coding)</option>
                  <option value="VOICE_INTERVIEW">AI Voice Interview</option>
                  <option value="LIVE_CODING">Live Coding Only</option>
                  <option value="SYSTEM_DESIGN">System Design</option>
                  <option value="AI_WORKFORCE_STUDIO">AI Workforce Studio (FORK 2.0 + BOUNDARY)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Difficulty</label>
                <select value={aDifficulty} onChange={(e) => setADifficulty(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                  <option value="ENTRY_CAMPUS">Entry / Campus</option>
                  <option value="MID_LEVEL">Mid-Level</option>
                  <option value="SENIOR">Senior</option>
                  <option value="PRINCIPAL">Principal / Staff</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Proctoring Mode</label>
                <select value={aProctoring} onChange={(e) => setAProctoring(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                  <option value="LIGHT">Light (Coaching)</option>
                  <option value="STANDARD">Standard Verification</option>
                  <option value="STRICT">Strict Hiring Guard</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Duration (Min)</label>
                <input type="number" value={aDuration} onChange={(e) => setADuration(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Pass Threshold (%)</label>
                <input type="number" value={aPassing} onChange={(e) => setAPassing(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Custom Interview Questions (1 per line)</label>
              <textarea rows={3} value={aQuestionsText} onChange={(e) => setAQuestionsText(e.target.value)} placeholder="How do you optimize slow Postgres JOIN queries?&#10;Explain graceful shutdown in Edge/Worker runtimes." className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Or Paste CSV Questions (`question,topic,signals,weightPct`)</label>
              <textarea rows={2} value={aCsvText} onChange={(e) => setACsvText(e.target.value)} placeholder="question,topic,signals,weightPct" className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs font-mono" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5">
              <Plus className="w-4 h-4" /> Publish Assessment Template
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            {/* Hosted Assessment Link Generator */}
            <form onSubmit={handleGenerateHostedLaunch} className="p-5 rounded-2xl border border-[#FFE57F]/30 bg-[#0b0d17] space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-sm font-semibold flex items-center gap-2 text-[#FFE57F]">
                  <Send className="w-4 h-4" /> Generate Single-Use Hosted Assessment Link
                </h3>
                {studio?.organization?.plan === "FREE" && studio?.freePlanConfig && (
                  <span className="text-[11px] font-mono text-slate-400">
                    {studio.organization.plan}: {studio.assessments?.length || 0}/{studio.freePlanConfig.maxAssessmentTemplates} templates · {studio.organization.monthlyInterviewLimit} ivw/mo
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="email"
                  required
                  value={launchEmail}
                  onChange={(e) => setLaunchEmail(e.target.value)}
                  placeholder="candidate@example.com"
                  className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs"
                />
                <input
                  value={launchName}
                  onChange={(e) => setLaunchName(e.target.value)}
                  placeholder="Candidate name (optional)"
                  className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs"
                />
                <select
                  value={launchTemplateId}
                  onChange={(e) => setLaunchTemplateId(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs"
                >
                  <option value="">Default assessment template</option>
                  {(studio?.assessments || []).map((a: any) => (
                    <option key={a.id} value={a.id}>
                      {a.title} ({a.mode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={launchCohortId}
                  onChange={(e) => setLaunchCohortId(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-[#06070d] border border-white/15 text-xs"
                >
                  <option value="">No specific cohort</option>
                  {(studio?.cohorts || []).map((c: any) => (
                    <option key={c.id} value={c.id}>
                      Cohort: {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={launchingLink}
                  className="px-4 py-2 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" /> {launchingLink ? "Generating…" : "Generate Launch Link"}
                </button>
              </div>
              {generatedLaunchUrl && (
                <div className="p-3 rounded-xl bg-[#06070d] border border-emerald-500/40 text-xs font-mono text-emerald-200 break-all flex items-center justify-between gap-2">
                  <span>{generatedLaunchUrl}</span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(generatedLaunchUrl)}
                    className="px-2 py-1 rounded bg-white/10 text-white shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </form>

            <div className="p-5 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">Active Assessment Templates ({studio?.assessments?.length || 0})</h3>
                <Link href={`/p/${orgSlug}`} className="text-xs text-[#FFE57F] hover:underline">Preview Learner Portal /p/{orgSlug}</Link>
              </div>
              <div className="space-y-3">
                {(studio?.assessments || []).map((a: any) => (
                  <div key={a.id} className="p-4 rounded-xl border border-white/10 bg-[#06070d] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-white">{a.title}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/10 text-slate-300">v{a.version}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#FFE57F]/15 text-[#FFE57F]">{a.mode}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Role: {a.roleTitle} · {a.durationMinutes}m · Pass {a.passingThreshold}% · {a.questions?.length || 0} custom Qs
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 mt-0.5">Template ID: {a.id}</p>
                    </div>
                    <button onClick={() => handleDeleteAssessment(a.id)} className="px-2.5 py-1.5 rounded-lg border border-red-500/30 text-red-300 hover:bg-red-500/10 text-xs inline-flex items-center gap-1 self-start">
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                ))}
                {(studio?.assessments || []).length === 0 && (
                  <p className="text-xs text-slate-400">No custom assessment templates created yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COHORTS & BULK CSV ONBOARDING TAB */}
      {activeSubTab === "cohorts" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-6">
            <form onSubmit={handleCreateCohort} className="p-5 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-3">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <Users className="w-4 h-4 text-[#FFE57F]" /> Create Learner Cohort
              </h3>
              <input value={cName} onChange={(e) => setCName(e.target.value)} required placeholder="e.g. Spring 2027 Engineering Batch" className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
              <input value={cCode} onChange={(e) => setCCode(e.target.value)} placeholder="SPRING_2027 (optional)" className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs font-mono" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold">
                Save Cohort
              </button>
            </form>

            <div className="p-5 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-2.5">
              <h4 className="text-sm font-semibold">Active Cohorts ({studio?.cohorts?.length || 0})</h4>
              {(studio?.cohorts || []).map((c: any) => (
                <div key={c.id} className="p-3 rounded-xl bg-[#06070d] border border-white/10 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium text-white">{c.name}</div>
                    <div className="font-mono text-slate-500 text-[11px]">{c.code}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-white/10 text-slate-200">{c.learnerCount || 0} learners</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <Upload className="w-4 h-4 text-[#FFE57F]" /> Bulk CSV Learner Onboarding (With Preview)
            </h3>
            <p className="text-xs text-slate-400">Upload or paste CSV (`name,email,cohort,externalId`). Always preview duplicate/invalid rows before inviting.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Target Cohort (Optional)</label>
                <select value={selectedCohortId} onChange={(e) => setSelectedCohortId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                  <option value="">Auto-detect from CSV `cohort` column</option>
                  {(studio?.cohorts || []).map((c: any) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Or Choose CSV File</label>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setCsvInput(await f.text());
                  }}
                  className="text-xs text-slate-300"
                />
              </div>
            </div>
            <textarea rows={5} value={csvInput} onChange={(e) => setCsvInput(e.target.value)} className="w-full p-3 rounded-xl bg-[#06070d] border border-white/15 text-xs font-mono" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handleCsvImport(true)} className="px-4 py-2 rounded-xl border border-white/20 bg-white/5 text-xs font-medium">
                Dry-Run CSV Preview
              </button>
              <button type="button" onClick={() => handleCsvImport(false)} className="px-4 py-2 rounded-xl bg-[#FFE57F] text-slate-950 text-xs font-semibold">
                Import Valid Learners
              </button>
            </div>
            {csvPreview && (
              <div className="p-4 rounded-xl bg-[#06070d] border border-white/10 text-xs space-y-2">
                <div className="flex flex-wrap gap-4">
                  <span>Total: <strong>{csvPreview.totalRows}</strong></span>
                  <span className="text-emerald-400">Valid: <strong>{csvPreview.validCount ?? csvPreview.validRows?.length ?? 0}</strong></span>
                  <span className="text-amber-300">Duplicates: <strong>{csvPreview.duplicateCount ?? csvPreview.duplicateRows?.length ?? 0}</strong></span>
                  <span className="text-red-400">Invalid: <strong>{csvPreview.invalidCount ?? csvPreview.invalidRows?.length ?? 0}</strong></span>
                </div>
                {csvPreview.csvReportText && (
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([csvPreview.csvReportText], { type: "text/csv;charset=utf-8" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = `${orgSlug}-onboarding-report.csv`;
                      a.click();
                    }}
                    className="px-3 py-1 rounded-lg bg-white/10 text-xs inline-flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" /> Download CSV Report
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* DEVELOPERS, API KEYS, INTEGRATION KIT & WEBHOOKS TAB */}
      {activeSubTab === "developers" && (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl border border-[#FFE57F]/30 bg-[#0b0d17] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold flex items-center gap-2">
                <FileCode2 className="w-5 h-5 text-[#FFE57F]" /> Partner Integration Package &amp; OpenAPI 3.1
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Download `INTEGRATE_VEYRAI_WITH_YOUR_PLATFORM.md`, `openapi.json`, and `postman_collection.json` tailored for {orgName}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={`/api/partner/v1/package?format=zip&orgName=${encodeURIComponent(orgName)}&orgSlug=${encodeURIComponent(orgSlug)}`}
                className="px-4 py-2 rounded-xl bg-[#FFE57F] text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download Integration ZIP
              </a>
              <a
                href={`/api/partner/v1/package?format=markdown&orgName=${encodeURIComponent(orgName)}&orgSlug=${encodeURIComponent(orgSlug)}`}
                className="px-3 py-2 rounded-xl border border-white/15 bg-white/5 text-xs inline-flex items-center gap-1.5"
              >
                Markdown Guide
              </a>
              <Link href="/developers" className="px-3 py-2 rounded-xl border border-white/15 bg-white/5 text-xs inline-flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-[#FFE57F]" /> Open Interactive Explorer
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* API Keys */}
            <div className="p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#FFE57F]" /> Scoped Partner API Keys (Sandbox &amp; Live)
              </h4>
              <form onSubmit={handleMintKey} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder="Key label" className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
                <select value={keyEnv} onChange={(e) => setKeyEnv(e.target.value as any)} className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                  <option value="SANDBOX">SANDBOX (`vyk_test_`)</option>
                  <option value="LIVE">LIVE (`vyk_live_`)</option>
                </select>
                <button type="submit" className="px-3 py-2 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs">
                  Mint API Key
                </button>
              </form>
              {mintedKeyOnce && (
                <div className="p-3 rounded-xl bg-[#06070d] border border-[#FFE57F]/50 text-xs font-mono text-[#FFE57F] break-all flex items-center justify-between gap-2">
                  <span>{mintedKeyOnce}</span>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(mintedKeyOnce)} className="px-2 py-1 rounded bg-white/10 text-white shrink-0">
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <div className="space-y-2">
                {(studio?.apiKeys || []).map((k: any) => (
                  <div key={k.id} className="p-3 rounded-xl bg-[#06070d] border border-white/10 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium text-white flex items-center gap-2">
                        {k.name}
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-white/10">{k.environment || "LIVE"}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] ${k.status === "ACTIVE" ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-300"}`}>{k.status}</span>
                      </div>
                      <div className="font-mono text-slate-400 text-[11px] mt-0.5">{k.keyPrefix}•••• · {k.monthlyUsed}/{k.monthlyQuota} calls</div>
                    </div>
                    {k.status === "ACTIVE" && (
                      <button onClick={() => handleRevokeKey(k.id)} className="px-2.5 py-1 rounded-lg bg-red-500/15 text-red-300 text-[11px]">
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Webhooks */}
            <div className="p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <Webhook className="w-4 h-4 text-[#FFE57F]" /> Signed HTTPS Webhooks (SSRF-Protected)
              </h4>
              <form onSubmit={handleRegisterWebhook} className="flex flex-col sm:flex-row gap-2">
                <input value={whUrl} onChange={(e) => setWhUrl(e.target.value)} required placeholder="https://api.yourplatform.com/webhooks/veyrai" className="flex-1 px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs font-mono" />
                <select value={whEnv} onChange={(e) => setWhEnv(e.target.value as any)} className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs">
                  <option value="SANDBOX">SANDBOX</option>
                  <option value="LIVE">LIVE</option>
                </select>
                <button type="submit" className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold">
                  Register
                </button>
              </form>
              {mintedWhSecretOnce && (
                <div className="p-3 rounded-xl bg-[#06070d] border border-emerald-500/40 text-xs font-mono text-emerald-300 break-all">
                  Signing Secret (shown once): {mintedWhSecretOnce}
                </div>
              )}
              <div className="space-y-2">
                {(studio?.webhooks || []).map((w: any) => (
                  <div key={w.id} className="p-3 rounded-xl bg-[#06070d] border border-white/10 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono text-slate-200 truncate">{w.url}</div>
                      <div className="text-[11px] text-slate-500">{w.environment} · {w.secretHint} · failures: {w.failureCount}</div>
                    </div>
                    <button onClick={() => handleTestWebhook(w.id)} className="px-2.5 py-1 rounded-lg bg-[#FFE57F]/15 text-[#FFE57F] text-[11px] inline-flex items-center gap-1 shrink-0">
                      <Send className="w-3 h-3" /> Test Ping
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
