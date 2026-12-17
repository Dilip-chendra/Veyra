/**
 * Shared CSV / Batch Invitation Parser & Validator (Edge + Node Compatible)
 *
 * Strictly bounded to prevent bulk abuse and stay well inside Cloudflare Workers Free limits.
 */

import { normalizeOrgRole, type OrgRole } from "./tenantAccessService.ts";

export const MAX_BULK_INVITE_BATCH = 25;

export interface ParsedInviteRow {
  lineNumber: number;
  email: string;
  orgRole: OrgRole;
  cohortGroup: string | null;
}

export interface InvalidInviteRow {
  lineNumber: number;
  raw: string;
  reason: string;
}

export interface BulkInviteParseResult {
  validRows: ParsedInviteRow[];
  duplicateInCsv: string[];
  invalidRows: InvalidInviteRow[];
  truncatedCount: number;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function parseCsvInviteLines(
  rawInput: string,
  defaultRole: OrgRole = "STUDENT_CANDIDATE",
  defaultGroup?: string | null
): BulkInviteParseResult {
  const lines = String(rawInput || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const validRows: ParsedInviteRow[] = [];
  const duplicateInCsv: string[] = [];
  const invalidRows: InvalidInviteRow[] = [];
  const seenEmails = new Set<string>();

  const cleanDefaultGroup =
    typeof defaultGroup === "string" && defaultGroup.trim().length > 0
      ? defaultGroup.trim().slice(0, 64)
      : null;

  let truncatedCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNumber = i + 1;

    // Skip optional CSV header row gracefully
    if (i === 0 && /^email\b/i.test(line)) {
      continue;
    }

    const parts = line.split(",").map((p) => p.trim().replace(/^["']|["']$/g, ""));
    const rawEmail = (parts[0] || "").toLowerCase();

    if (!SIMPLE_EMAIL_RE.test(rawEmail) || rawEmail.length > 160) {
      invalidRows.push({ lineNumber, raw: line.slice(0, 120), reason: "Invalid email format" });
      continue;
    }

    if (seenEmails.has(rawEmail)) {
      duplicateInCsv.push(rawEmail);
      continue;
    }
    seenEmails.add(rawEmail);

    if (validRows.length >= MAX_BULK_INVITE_BATCH) {
      truncatedCount++;
      continue;
    }

    const rowRole = parts[1] ? normalizeOrgRole(parts[1]) : defaultRole;
    const rowGroup = parts[2] ? parts[2].slice(0, 64) : cleanDefaultGroup;

    validRows.push({
      lineNumber,
      email: rawEmail,
      orgRole: rowRole,
      cohortGroup: rowGroup,
    });
  }

  return { validRows, duplicateInCsv, invalidRows, truncatedCount };
}
