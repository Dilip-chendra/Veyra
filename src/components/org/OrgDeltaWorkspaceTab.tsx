"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ClipboardCheck,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";

interface Props {
  orgId: string;
  orgName: string;
  orgType: string;
}

export function OrgDeltaWorkspaceTab({ orgId, orgName, orgType }: Props) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Requirement builder
  const [jobTitle, setJobTitle] = useState("Senior Backend Engineer");
  const [jdText, setJdText] = useState(
    "Build scalable Python, SQL, and REST APIs with distributed caching and safe database transactions."
  );
  const [suggestedSkills, setSuggestedSkills] = useState<any[]>([]);
  const [maxAgeDays, setMaxAgeDays] = useState(180);
  const [allowReuse, setAllowReuse] = useState(true);
  const [allowAiEvidence, setAllowAiEvidence] = useState(false);
  const [requireFull, setRequireFull] = useState(false);

  // Candidate lookup & planner
  const [selectedReqId, setSelectedReqId] = useState("");
  const [candEmail, setCandEmail] = useState("");
  const [shareToken, setShareToken] = useState("");
  const [pilotGroup, setPilotGroup] = useState<"DELTA_REUSE" | "CONTROL_FULL">("DELTA_REUSE");
  const [launchMode, setLaunchMode] = useState<"INDEPENDENT" | "AI_ASSISTED">("INDEPENDENT");
  const [latestLaunchUrl, setLatestLaunchUrl] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const loadDelta = useCallback(async (extraParams = "") => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/org/delta?orgId=${encodeURIComponent(orgId)}${extraParams}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load DELTA workspace.");
      setData(json);
      if (!selectedReqId && json.roleRequirements?.[0]?.id) {
        setSelectedReqId(json.roleRequirements[0].id);
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  }, [orgId, selectedReqId]);

  useEffect(() => {
    loadDelta();
  }, [loadDelta]);

  const handleExtract = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/org/delta/requirements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, action: "extract", jobTitle, jobDescriptionText: jdText }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Extraction failed.");
      setSuggestedSkills(json.suggestedRequirements || []);
      setStatusMsg(`Extracted ${json.suggestedRequirements?.length || 0} competencies. Review & approve to activate.`);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAndApproveRequirement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/org/delta/requirements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId,
          action: "approve",
          jobTitle,
          jobDescriptionText: jdText,
          maxEvidenceAgeDays: maxAgeDays,
          allowEvidenceReuse: allowReuse,
          allowAiAssistedEvidence: allowAiEvidence,
          requireFullReassessment: requireFull,
          requirements: suggestedSkills.length > 0 ? suggestedSkills : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed.");
      setSelectedReqId(json.requirement.id);
      setStatusMsg(`Approved role requirements for "${jobTitle}".`);
      await loadDelta();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setLatestLaunchUrl(null);
    try {
      const res = await fetch("/api/org/delta/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId,
          action: "generate",
          roleRequirementId: selectedReqId,
          candidateEmail: candEmail.trim() || undefined,
          shareToken: shareToken.trim() || undefined,
          pilotGroup,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Plan generation failed.");
      setStatusMsg(
        `DELTA plan generated: ${json.plan?.acceptedSkills?.length || 0} accepted, ${json.plan?.outstandingSkills?.length || 0} requiring targeted assessment.`
      );
      await loadDelta();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handlePlanAction = async (planId: string, action: "approve" | "reject" | "launch") => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/org/delta/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, action, planId, collaborationMode: launchMode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed.");
      if (json.candidateUrl) {
        setLatestLaunchUrl(json.candidateUrl);
        setStatusMsg("Targeted DELTA assessment session launched.");
      } else {
        setStatusMsg(`Plan status updated (${action}).`);
      }
      await loadDelta();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEvidenceDecision = async (evidenceId: string, status: "VERIFIED" | "CHALLENGED" | "REJECTED") => {
    setBusy(true);
    try {
      const res = await fetch(`/api/org/delta/evidence/${encodeURIComponent(evidenceId)}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId, status, decisionNotes: reviewNote || `Employer decision: ${status}` }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Review failed.");
      setStatusMsg(`Recorded human decision (${status}) on evidence ${evidenceId}.`);
      const q = shareToken ? `&shareToken=${encodeURIComponent(shareToken)}` : candEmail ? `&candidateEmail=${encodeURIComponent(candEmail)}` : "";
      await loadDelta(q);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return <div className="p-8 text-center text-sm text-slate-400">Loading DELTA Workspace…</div>;
  }

  return (
    <div className="space-y-8">
      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" /> {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {statusMsg}
        </div>
      )}

      {/* Institutional Skill Intelligence (Genuine Activity Data Only) */}
      <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#FFE57F]" />
              <span>{orgType === "UNIVERSITY_COLLEGE" || orgType === "TRAINING_INSTITUTE" ? "Institutional Skill Intelligence" : "Organization Skill Coverage & DELTA Summary"}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Verify skills once. Assess what is missing. Reduce unnecessary repeated interviews across {orgName} using genuine verified candidate evidence.
            </p>
          </div>
          <button type="button" onClick={() => loadDelta()} className="text-xs text-[#FFE57F] inline-flex items-center gap-1">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-white/10 bg-[#06070d] p-4">
            <div className="text-xs text-slate-400">Active Cohorts</div>
            <div className="text-xl font-bold mt-1">{data?.institutionalIntelligence?.activeCohortsCount ?? 0}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#06070d] p-4">
            <div className="text-xs text-slate-400">DELTA Plans Generated</div>
            <div className="text-xl font-bold text-[#FFE57F] mt-1">{data?.institutionalIntelligence?.totalDeltaPlans ?? 0}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#06070d] p-4">
            <div className="text-xs text-slate-400">Completed Targeted Sessions</div>
            <div className="text-xl font-bold text-emerald-300 mt-1">{data?.institutionalIntelligence?.completedDeltaSessions ?? 0}</div>
          </div>
        </div>

        {(data?.institutionalIntelligence?.skillCoverageDistribution || []).length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.institutionalIntelligence.skillCoverageDistribution.map((s: any) => (
              <div key={s.skillSlug} className="rounded-xl border border-white/10 bg-[#06070d] p-3.5 text-xs space-y-1">
                <div className="font-semibold text-white">{s.displayName}</div>
                <div className="text-slate-400">
                  Verified: <strong className="text-emerald-300">{s.verifiedCount}</strong> · Gaps/Unverified: <strong className="text-amber-300">{s.insufficientCount}</strong>
                  {s.avgIndScore !== null ? ` · Avg Score: ${s.avgIndScore}` : ""}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 1 & 2: Role Requirement Builder + Candidate DELTA Planner */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveAndApproveRequirement} className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#FFE57F]" /> 1. Role Requirement &amp; Reuse Policy
            </h3>
            <button
              type="button"
              onClick={handleExtract}
              disabled={busy}
              className="px-3 py-1.5 rounded-lg border border-white/15 text-xs hover:border-[#FFE57F] text-[#FFE57F]"
            >
              Extract Competencies
            </button>
          </div>
          <input
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            placeholder="Job Title (e.g., Senior Backend Engineer)"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
            required
          />
          <textarea
            rows={3}
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            placeholder="Paste job description..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
          />

          {suggestedSkills.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {suggestedSkills.map((sk) => (
                <span key={sk.skillSlug} className="px-2.5 py-1 rounded-lg bg-[#FFE57F]/10 border border-[#FFE57F]/30 text-[11px] text-[#FFE57F]">
                  {sk.displayName} ({sk.minProficiency})
                </span>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 block">
              <span className="text-slate-400">Max Evidence Age (days)</span>
              <input
                type="number"
                min={1}
                max={1825}
                value={maxAgeDays}
                onChange={(e) => setMaxAgeDays(Number(e.target.value || 180))}
                className="w-full px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
              />
            </label>
            <div className="space-y-1.5 pt-1 text-slate-300">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={allowReuse} onChange={(e) => setAllowReuse(e.target.checked)} />
                <span>Reuse verified evidence</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={allowAiEvidence} onChange={(e) => setAllowAiEvidence(e.target.checked)} />
                <span>Accept AI-assisted evidence</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={requireFull} onChange={(e) => setRequireFull(e.target.checked)} />
                <span>Require full reassessment</span>
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2.5 rounded-xl bg-[#FFE57F] text-[#06070d] font-bold text-xs inline-flex items-center gap-2"
          >
            <Plus className="w-3.5 h-3.5" /> Save &amp; Approve Role Profile
          </button>
        </form>

        {/* Generate Candidate DELTA Plan */}
        <form onSubmit={handleGeneratePlan} className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
          <h3 className="text-base font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#FFE57F]" /> 2. Evaluate Candidate Evidence &amp; Generate DELTA Plan
          </h3>
          <div className="space-y-1">
            <label className="text-xs text-slate-400">Approved Role Profile</label>
            <select
              value={selectedReqId}
              onChange={(e) => setSelectedReqId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
              required
            >
              <option value="">Select approved role...</option>
              {(data?.roleRequirements || []).map((r: any) => (
                <option key={r.id} value={r.id}>
                  {r.jobTitle} ({r.isApproved ? "Approved" : "Draft"})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              value={candEmail}
              onChange={(e) => setCandEmail(e.target.value)}
              placeholder="Org member email"
              className="px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
            />
            <input
              value={shareToken}
              onChange={(e) => setShareToken(e.target.value)}
              placeholder="Or Candidate shareToken (vdshr_...)"
              className="px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white font-mono"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <select
              value={pilotGroup}
              onChange={(e) => setPilotGroup(e.target.value as any)}
              className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
            >
              <option value="DELTA_REUSE">DELTA Targeted Reuse (Pilot Group B)</option>
              <option value="CONTROL_FULL">Conventional Full Assessment (Group A)</option>
            </select>
            <select
              value={launchMode}
              onChange={(e) => setLaunchMode(e.target.value as any)}
              className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-white"
            >
              <option value="INDEPENDENT">Launch Mode: Independent Skill</option>
              <option value="AI_ASSISTED">Launch Mode: AI Collaboration</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy || !selectedReqId}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs inline-flex items-center gap-2 disabled:opacity-40"
            >
              Generate DELTA Plan
            </button>
            <button
              type="button"
              onClick={() =>
                loadDelta(
                  shareToken.trim()
                    ? `&shareToken=${encodeURIComponent(shareToken.trim())}`
                    : candEmail.trim()
                    ? `&candidateEmail=${encodeURIComponent(candEmail.trim())}`
                    : ""
                )
              }
              className="px-4 py-2.5 rounded-xl border border-white/15 text-xs text-slate-200 inline-flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" /> Inspect Evidence
            </button>
          </div>

          {latestLaunchUrl && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs space-y-1">
              <div className="font-semibold text-emerald-200">Candidate Assessment Link Ready:</div>
              <a href={latestLaunchUrl} className="underline break-all text-white">{latestLaunchUrl}</a>
            </div>
          )}
        </form>
      </div>

      {/* Candidate Evidence Human Review */}
      {data?.candidateReview && (
        <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FFE57F]" /> Candidate Evidence Comparison &amp; Human Review ({data.candidateReview.candidateName || data.candidateReview.candidateDisplayName})
            </h3>
            <input
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Optional human reviewer note..."
              className="px-3 py-1.5 rounded-lg bg-[#06070d] border border-white/15 text-xs text-white"
            />
          </div>
          <div className="space-y-2.5">
            {(data.candidateReview.evidences || []).map((ev: any) => (
              <div key={ev.id} className="rounded-xl border border-white/10 bg-[#06070d] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-white">{ev.taskTitle} ({ev.skillSlug})</div>
                  <div className="text-slate-400">
                    {ev.collaborationMode} · {ev.evaluationMethod} · Score: {ev.observedScore ?? "Self-Reported"} · Human Status: {ev.humanReviewStatus}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => handleEvidenceDecision(ev.id, "VERIFIED")} className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-200">
                    Approve Evidence
                  </button>
                  <button type="button" onClick={() => handleEvidenceDecision(ev.id, "CHALLENGED")} className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200">
                    Request Verification
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Generated DELTA Plans Queue */}
      <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
        <h3 className="text-base font-semibold">Generated DELTA Plans &amp; Approval Controls ({data?.plans?.length || 0})</h3>
        {(data?.plans || []).length === 0 ? (
          <p className="text-xs text-slate-400">No DELTA plans generated yet. Approve a role requirement and evaluate an authorized candidate above.</p>
        ) : (
          <div className="space-y-3">
            {data.plans.map((pl: any) => (
              <div key={pl.id} className="rounded-xl border border-white/10 bg-[#06070d] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">{pl.candidateName} — {pl.jobTitle}</div>
                    <div className="text-slate-400 mt-0.5">
                      Estimated: <strong className="text-[#FFE57F]">{pl.estimatedMinutes} min</strong> vs {pl.estimatedFullMinutes} min full · Measured: {pl.actualDurationSeconds ? `${pl.actualDurationSeconds}s` : "Pending"} · Approval: <strong>{pl.approvalStatus}</strong> · Status: {pl.status}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {pl.approvalStatus !== "APPROVED" && (
                      <button type="button" onClick={() => handlePlanAction(pl.id, "approve")} className="px-3 py-1.5 rounded-lg bg-[#FFE57F] text-[#06070d] font-bold">
                        Approve Plan
                      </button>
                    )}
                    {pl.approvalStatus === "APPROVED" && pl.status === "PLANNED" && (
                      <button type="button" onClick={() => handlePlanAction(pl.id, "launch")} className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold inline-flex items-center gap-1">
                        <Play className="w-3 h-3 fill-current" /> Launch Assessment
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {(pl.policyDecisions || []).map((d: any) => (
                    <div key={d.skillSlug} className="rounded-lg border border-white/5 bg-white/[0.02] p-2.5">
                      <div className="flex justify-between font-medium">
                        <span className="text-white">{d.displayName}</span>
                        <span className={d.reassessmentRequired ? "text-amber-300" : "text-emerald-300"}>{d.classification.replace(/_/g, " ")}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">{d.reason}</div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Completed Sessions */}
      {(data?.sessions || []).length > 0 && (
        <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-3">
          <h3 className="text-base font-semibold">DELTA Assessment Sessions</h3>
          <div className="space-y-2 text-xs">
            {data.sessions.map((s: any) => (
              <div key={s.id} className="rounded-xl border border-white/10 bg-[#06070d] p-3.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-white">{s.candidateName}</span> — {s.jobTitle} ({s.collaborationMode}) · {s.status} {s.finalScore !== null ? `· Score: ${s.finalScore}/100` : ""}
                </div>
                <Link href={`/delta/sessions/${s.id}`} className="text-[#FFE57F] hover:underline">
                  Inspect Session &rarr;
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
