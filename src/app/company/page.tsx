"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Building2,
  Plus,
  Users,
  ShieldCheck,
  UserCheck,
  FileText,
  Trash2,
  Loader2,
  Mail,
  Send,
  Briefcase,
  CheckCircle2,
  Copy,
  Sparkles,
} from "lucide-react";

export default function CompanyPortalPage() {
  const [loading, setLoading] = useState(true);
  const [organization, setOrganization] = useState<any>(null);
  const [userRole, setUserRole] = useState<string>("RECRUITER");
  const [requiresSetup, setRequiresSetup] = useState(false);

  // Setup Form
  const [orgNameInput, setOrgNameInput] = useState("");
  const [settingUpOrg, setSettingUpOrg] = useState(false);

  // Requisitions & Candidates
  const [roles, setRoles] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [deletingCandidateId, setDeletingCandidateId] = useState<string | null>(null);

  // Role Creation Form
  const [newTitle, setNewTitle] = useState("");
  const [department, setDepartment] = useState("Engineering");
  const [seniority, setSeniority] = useState("Senior");
  const [creatingRole, setCreatingRole] = useState(false);

  // Candidate Invitation Form
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRoleId, setInviteRoleId] = useState("");
  const [inviting, setInviting] = useState(false);
  const [inviteSuccessMsg, setInviteSuccessMsg] = useState<string | null>(null);
  const [lastInviteUrl, setLastInviteUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const fetchCompanyData = async () => {
    try {
      const res = await fetch("/api/company/roles");
      if (!res.ok) {
        if (res.status === 401) {
          window.location.href = "/login?callbackUrl=/company";
          return;
        }
        throw new Error("Failed to load company data");
      }
      const data = await res.json();
      if (data.requiresSetup || !data.organization) {
        setRequiresSetup(true);
        setOrganization(null);
        setRoles([]);
        setCandidates([]);
      } else {
        setRequiresSetup(false);
        setOrganization(data.organization);
        setUserRole(data.userRole || "RECRUITER");
        setRoles(data.roles || []);
        setCandidates(data.candidates || []);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompanyData();
  }, []);

  const handleCreateOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgNameInput.trim()) return;
    setSettingUpOrg(true);
    try {
      const res = await fetch("/api/company/organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: orgNameInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create organization");

      setOrganization(data.organization);
      setUserRole("OWNER");
      setRequiresSetup(false);
      setOrgNameInput("");
      await fetchCompanyData();
    } catch (err: any) {
      alert(err.message || "Failed to create organization");
    } finally {
      setSettingUpOrg(false);
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreatingRole(true);

    try {
      const res = await fetch("/api/company/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          department,
          seniority,
          requiredSkills: ["Distributed Systems", "Concurrency", "Database Architecture"],
          rubricCriteria: [
            { competency: "System Architecture", weight: 40, targetEvidence: "Proven trade-off justification" },
            { competency: "Failure Resilience", weight: 30, targetEvidence: "Circuit breakers and recovery" },
            { competency: "Ownership", weight: 30, targetEvidence: "Accountability for technical decisions" },
          ],
          rawJobDescription: `Role: ${newTitle.trim()}\nSeniority: ${seniority}\nDepartment: ${department}`,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create role");

      setRoles((prev) => [data.role, ...prev]);
      setNewTitle("");
    } catch (err: any) {
      alert(err.message || "Failed to create role");
    } finally {
      setCreatingRole(false);
    }
  };

  const handleInviteCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setInviteSuccessMsg(null);
    setLastInviteUrl(null);
    setCopiedInvite(false);

    try {
      const selectedRole = roles.find((r) => r.id === inviteRoleId);
      const res = await fetch("/api/company/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateEmail: inviteEmail.trim(),
          candidateName: inviteName.trim() || undefined,
          jobDescriptionId: inviteRoleId || undefined,
          roleTitle: selectedRole?.title || "Full Stack Engineer",
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to invite candidate");

      setInviteSuccessMsg(`Candidate invitation generated for ${inviteEmail.trim()}`);
      if (data.inviteUrl) {
        setLastInviteUrl(`${window.location.origin}${data.inviteUrl}`);
      }
      setCandidates((prev) => [data.interview, ...prev]);
      setInviteEmail("");
      setInviteName("");
    } catch (err: any) {
      alert(err.message || "Failed to invite candidate");
    } finally {
      setInviting(false);
    }
  };

  const handleDeleteCandidate = async (candidateId: string, candidateName: string) => {
    if (
      !window.confirm(
        `Are you sure you want to permanently remove candidate "${candidateName}" from your organization pipeline? This will delete the session and associated scorecard.`
      )
    ) {
      return;
    }
    setDeletingCandidateId(candidateId);
    try {
      const res = await fetch(`/api/interviews/${candidateId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to remove candidate session");
      }
      setCandidates((prev) => prev.filter((c) => c.id !== candidateId));
    } catch (err: any) {
      alert(err.message || "Failed to delete candidate");
    } finally {
      setDeletingCandidateId(null);
    }
  };

  const copyInviteToClipboard = () => {
    if (!lastInviteUrl) return;
    navigator.clipboard.writeText(lastInviteUrl);
    setCopiedInvite(true);
    setTimeout(() => setCopiedInvite(false), 3000);
  };

  if (loading) {
    return (
      <div className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-12 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-indigo-400 font-semibold">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Loading organization hiring workspace...</span>
        </div>
      </div>
    );
  }

  // Organization Setup View (If user has not set up a company workspace yet)
  if (requiresSetup || !organization) {
    return (
      <div className="flex-1 max-w-2xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-28 pb-16 space-y-8">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800/80 text-xs font-semibold text-indigo-300">
            <Building2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>Employer B2B Platform</span>
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">Set Up Your Hiring Workspace</h1>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Create a dedicated organization workspace to define competency rubrics, open role requisitions, invite candidates, and review evidence-based scorecards in real time.
          </p>
        </div>

        <div className="p-8 rounded-3xl bg-slate-900 border border-slate-800 space-y-6 shadow-2xl">
          <form onSubmit={handleCreateOrganization} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300">Company or Organization Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Acme Technologies, Stripe, or Veyrai Labs"
                value={orgNameInput}
                onChange={(e) => setOrgNameInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={settingUpOrg || !orgNameInput.trim()}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl flex items-center justify-center gap-2 disabled:opacity-50 transition-colors cursor-pointer text-xs"
            >
              {settingUpOrg ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Configuring Workspace...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Create Hiring Workspace</span>
                </>
              )}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-800/80 text-center">
            <p className="text-[11px] text-slate-500">
              Your organization workspace provides strict multi-tenant isolation. Your role requisitions, candidate interviews, and scorecards are never visible to other companies.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Active Organization Dashboard View
  return (
    <div className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-24 pb-12 space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950 border border-indigo-800/80 text-xs font-semibold text-indigo-300">
            <Building2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>Employer B2B Platform • {organization.name}</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300">
            Role: {userRole}
          </span>
        </div>
        <h1 className="text-3xl font-extrabold text-white tracking-tight">Organization Hiring Portal</h1>
        <p className="text-xs text-slate-400">
          Define competency rubrics, invite candidates, review evidence-based scorecards, and join live interviews with stealth observation and AI handoff.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase">Active Role Requisitions</div>
          <div className="text-2xl font-bold text-white font-mono">{roles.length}</div>
        </div>
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase">Candidate Pipeline</div>
          <div className="text-2xl font-bold text-indigo-400 font-mono">{candidates.length}</div>
        </div>
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400 uppercase">Human-in-the-Loop Handoff</div>
          <div className="text-2xl font-bold text-emerald-400 font-mono">Active</div>
        </div>
      </div>

      {/* Management Actions: Create Role & Invite Candidate */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Open New Role Requisition */}
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-indigo-400" />
            <span>Open New Role Requisition</span>
          </h2>

          <form onSubmit={handleCreateRole} className="space-y-3 text-xs">
            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Role Title</label>
              <input
                type="text"
                required
                placeholder="e.g. Senior Machine Learning Infrastructure Engineer"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">Department</label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200"
                >
                  <option value="Engineering">Engineering</option>
                  <option value="Product">Product</option>
                  <option value="Data & AI">Data & AI</option>
                  <option value="Security">Security</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">Seniority</label>
                <select
                  value={seniority}
                  onChange={(e) => setSeniority(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200"
                >
                  <option value="Mid-Level">Mid-Level</option>
                  <option value="Senior">Senior</option>
                  <option value="Staff/Principal">Staff / Principal</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingRole || !newTitle.trim()}
              className="w-full px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {creatingRole ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving Requisition...</span>
                </>
              ) : (
                <span>Save Role Requisition</span>
              )}
            </button>
          </form>
        </div>

        {/* Invite Candidate to AI Interview */}
        <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 space-y-4 shadow-xl">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Mail className="w-4 h-4 text-emerald-400" />
            <span>Invite Candidate to AI Interview</span>
          </h2>

          <form onSubmit={handleInviteCandidate} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">Candidate Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sarah Connor"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">Candidate Email *</label>
                <input
                  type="email"
                  required
                  placeholder="sarah@example.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-400 block mb-1">Target Role Requisition</label>
              <select
                value={inviteRoleId}
                onChange={(e) => setInviteRoleId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200"
              >
                <option value="">General Technical Interview</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title} ({r.seniority})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={inviting || !inviteEmail.trim()}
              className="w-full px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {inviting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating Invitation...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Interview Invitation</span>
                </>
              )}
            </button>
          </form>

          {inviteSuccessMsg && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-800 text-xs text-emerald-200 space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{inviteSuccessMsg}</span>
              </div>
              {lastInviteUrl && (
                <div className="flex items-center gap-2 bg-emerald-900/40 p-2 rounded-lg font-mono text-[11px] break-all">
                  <span className="flex-1 truncate">{lastInviteUrl}</span>
                  <button
                    onClick={copyInviteToClipboard}
                    className="p-1 hover:bg-emerald-800 rounded text-emerald-300 cursor-pointer shrink-0"
                    title="Copy invite URL"
                  >
                    {copiedInvite ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Active Role Requisitions List */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-indigo-400" />
          <span>Active Role Requisitions ({roles.length})</span>
        </h2>
        {roles.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 text-center text-xs text-slate-500 italic">
            No active role requisitions opened yet for {organization.name}. Open your first role above to configure competency rubrics.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {roles.map((role) => (
              <div key={role.id} className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
                <div className="text-xs font-bold text-white truncate">{role.title}</div>
                <div className="text-[11px] text-slate-400">
                  {role.seniority} • {role.company || organization.name}
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  Opened: {new Date(role.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Candidate Pipeline & Scorecard Review */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
          <Users className="w-4 h-4 text-indigo-400" />
          <span>Candidate Pipeline & Scorecards ({candidates.length})</span>
        </h2>
        {candidates.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-600 mx-auto" />
            <div className="text-sm font-semibold text-slate-300">No candidates in pipeline yet</div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Candidates invited to take an AI interview for {organization.name} will appear here with live stealth observation and scorecards.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {candidates.map((cand) => (
              <div
                key={cand.id}
                className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-white">{cand.user?.name || "Candidate"}</span>
                    <span className="text-xs text-slate-400 font-mono">({cand.user?.email})</span>
                  </div>
                  <div className="text-xs text-slate-400">
                    Role: <strong className="text-slate-300">{cand.role}</strong> • Status:{" "}
                    <strong className="text-indigo-400">{cand.status}</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Link
                    href={`/interviews/${cand.id}/live`}
                    className="px-3.5 py-1.5 bg-amber-600/30 text-amber-300 border border-amber-600/60 rounded-xl text-xs font-semibold hover:bg-amber-600/50 transition-colors flex items-center gap-1"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Stealth Observe / Take Over</span>
                  </Link>

                  {cand.status === "COMPLETED" && (
                    <Link
                      href={`/interviews/${cand.id}/report`}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition-colors flex items-center gap-1"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Review Scorecard</span>
                    </Link>
                  )}

                  <button
                    onClick={() => handleDeleteCandidate(cand.id, cand.user?.name || cand.role)}
                    disabled={deletingCandidateId === cand.id}
                    className="px-3 py-1.5 bg-rose-950/40 text-rose-300 border border-rose-900/60 rounded-xl text-xs font-semibold hover:bg-rose-900/60 hover:text-rose-100 transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    title="Delete candidate from organization pipeline"
                  >
                    {deletingCandidateId === cand.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
