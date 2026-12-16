"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Copy, FileSpreadsheet, Upload } from "lucide-react";
import {
  MAX_BULK_INVITE_BATCH,
  parseCsvInviteLines,
  type BulkInviteParseResult,
} from "@/lib/services/bulkInvitationService";
import type { OrgRole } from "@/lib/services/tenantAccessService";

interface Props {
  orgId: string;
  canManageAllRoles: boolean;
  onCompleted: () => Promise<void>;
}

export const BulkInviteCsvPanel: React.FC<Props> = ({
  orgId,
  canManageAllRoles,
  onCompleted,
}) => {
  const [csvText, setCsvText] = useState("");
  const [cohortGroup, setCohortGroup] = useState("");
  const [defaultRole, setDefaultRole] = useState<OrgRole>("STUDENT_CANDIDATE");
  const [preview, setPreview] = useState<BulkInviteParseResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdUrls, setCreatedUrls] = useState<Array<{ email: string; inviteUrl: string }>>([]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      setCsvText(content);
      setPreview(parseCsvInviteLines(content, defaultRole, cohortGroup));
      setResultMsg(null);
      setErrorMsg(null);
    };
    reader.readAsText(file);
  };

  const handlePreview = () => {
    setErrorMsg(null);
    setResultMsg(null);
    setPreview(parseCsvInviteLines(csvText, defaultRole, cohortGroup));
  };

  const handleSubmitBatch = async () => {
    if (!preview || preview.validRows.length === 0) return;
    setSubmitting(true);
    setErrorMsg(null);
    setResultMsg(null);
    try {
      const res = await fetch("/api/org/invitations/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId,
          cohortGroup: cohortGroup.trim() || undefined,
          items: preview.validRows.map((r) => ({
            email: r.email,
            orgRole: canManageAllRoles ? r.orgRole : "STUDENT_CANDIDATE",
            cohortGroup: r.cohortGroup,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Bulk invite submission failed.");
        return;
      }
      setResultMsg(
        `Created ${data.createdCount} invite(s). Skipped ${data.skippedCount} duplicate/ineligible entry(s).`
      );
      setCreatedUrls(data.created || []);
      setCsvText("");
      setPreview(null);
      await onCompleted();
    } catch {
      setErrorMsg("Network error submitting bulk invitations.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0b0d17] p-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#FFE57F]" />
            <span>CSV &amp; Batch Candidate Onboarding</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Paste emails or upload CSV rows (<code>email,role,batch</code>). Up to {MAX_BULK_INVITE_BATCH} per batch.
          </p>
        </div>
        <label className="px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:border-[#FFE57F] cursor-pointer inline-flex items-center gap-1.5 shrink-0">
          <Upload className="w-3.5 h-3.5" />
          <span>Upload CSV</span>
          <input type="file" accept=".csv,.txt" onChange={handleFileChange} className="sr-only" />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-slate-300 mb-1">Batch / Group Name (Optional)</label>
          <input
            value={cohortGroup}
            onChange={(e) => setCohortGroup(e.target.value)}
            placeholder="e.g. 2026 Placement Batch A"
            maxLength={64}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-300 mb-1">Default Role</label>
          <select
            value={defaultRole}
            onChange={(e) => setDefaultRole(e.target.value as OrgRole)}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#06070d] border border-white/15 text-xs text-white"
          >
            <option value="STUDENT_CANDIDATE">Candidate / Student</option>
            {canManageAllRoles && (
              <>
                <option value="TRAINER_RECRUITER">Trainer / Recruiter</option>
                <option value="ORG_ADMIN">Organisation Admin</option>
              </>
            )}
          </select>
        </div>
      </div>

      <textarea
        rows={4}
        value={csvText}
        onChange={(e) => setCsvText(e.target.value)}
        placeholder={"email,role,batch\nalex@example.edu,STUDENT_CANDIDATE,Batch-2026\npriya@example.edu"}
        className="w-full p-3 rounded-xl bg-[#06070d] border border-white/15 text-xs font-mono text-slate-200 focus:outline-none focus:border-[#FFE57F]"
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handlePreview}
          disabled={!csvText.trim()}
          className="min-h-[40px] px-4 rounded-xl border border-white/20 text-xs font-semibold text-white hover:border-[#FFE57F] disabled:opacity-40 cursor-pointer"
        >
          Validate &amp; Preview Rows
        </button>
        {preview && preview.validRows.length > 0 && (
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmitBatch}
            className="min-h-[40px] px-4 rounded-xl bg-[#FFE57F] text-[#06070d] text-xs font-bold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? "Sending Batch…"
              : `Create ${preview.validRows.length} Invitation(s)`}
          </button>
        )}
      </div>

      {preview && (
        <div className="rounded-xl border border-white/10 bg-[#06070d] p-4 space-y-2 text-xs">
          <div className="flex flex-wrap gap-4">
            <span className="text-emerald-300 font-semibold">Valid: {preview.validRows.length}</span>
            <span className="text-amber-300 font-semibold">
              Duplicates: {preview.duplicateInCsv.length}
            </span>
            <span className="text-rose-300 font-semibold">
              Invalid: {preview.invalidRows.length}
            </span>
            {preview.truncatedCount > 0 && (
              <span className="text-slate-400">
                Truncated beyond {MAX_BULK_INVITE_BATCH}: {preview.truncatedCount}
              </span>
            )}
          </div>
          {preview.invalidRows.length > 0 && (
            <div className="text-rose-300 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                Lines invalid: {preview.invalidRows.map((r) => `#${r.lineNumber} (${r.reason})`).join(", ")}
              </span>
            </div>
          )}
        </div>
      )}

      {errorMsg && <div className="text-xs text-rose-300">{errorMsg}</div>}
      {resultMsg && (
        <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{resultMsg}</span>
        </div>
      )}

      {createdUrls.length > 0 && (
        <div className="rounded-xl border border-white/10 bg-[#06070d] p-3 space-y-1.5 max-h-40 overflow-y-auto text-xs">
          {createdUrls.map((u) => (
            <div key={u.email} className="flex items-center justify-between gap-2">
              <span className="truncate text-slate-300">{u.email}</span>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(u.inviteUrl)}
                className="text-[#FFE57F] inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Copy className="w-3 h-3" /> Copy Link
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
