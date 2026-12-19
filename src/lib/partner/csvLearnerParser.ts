export interface CsvParsedLearnerRow {
  rowNumber: number;
  name: string;
  email: string;
  cohort: string;
  externalId: string;
  status: "VALID" | "DUPLICATE_IN_FILE" | "INVALID";
  reason?: string;
}

export interface CsvLearnerPreviewResult {
  totalRows: number;
  validRows: CsvParsedLearnerRow[];
  duplicateRows: CsvParsedLearnerRow[];
  invalidRows: CsvParsedLearnerRow[];
  csvReportText: string;
}

export function parseCsvMatrix(rawCsv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const text = String(rawCsv || "").replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) rows.push(row);
  return rows;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

export function parseAndPreviewLearnerCsv(
  rawCsv: string,
  defaultCohort = "Default Cohort",
  maxRows = 500
): CsvLearnerPreviewResult {
  const matrix = parseCsvMatrix(rawCsv);
  if (matrix.length === 0) {
    return { totalRows: 0, validRows: [], duplicateRows: [], invalidRows: [], csvReportText: "row,email,status,reason\n" };
  }

  const firstLower = matrix[0].map((c) => c.toLowerCase().replace(/[^a-z0-9]/g, ""));
  const hasHeader =
    firstLower.some((h) => h === "email" || h === "emailaddress" || h === "learneremail") ||
    firstLower.some((h) => h === "name" || h === "fullname");

  const idxEmail = hasHeader
    ? firstLower.findIndex((h) => h === "email" || h === "emailaddress" || h === "learneremail")
    : 1;
  const idxName = hasHeader
    ? firstLower.findIndex((h) => h === "name" || h === "fullname" || h === "learnername")
    : 0;
  const idxCohort = hasHeader
    ? firstLower.findIndex((h) => h === "cohort" || h === "batch" || h === "group" || h === "cohortcode")
    : 2;
  const idxExt = hasHeader
    ? firstLower.findIndex((h) => h === "externalid" || h === "studentid" || h === "employeeid" || h === "id")
    : 3;

  const dataRows = (hasHeader ? matrix.slice(1) : matrix).slice(0, maxRows);
  const seen = new Set<string>();
  const validRows: CsvParsedLearnerRow[] = [];
  const duplicateRows: CsvParsedLearnerRow[] = [];
  const invalidRows: CsvParsedLearnerRow[] = [];

  dataRows.forEach((cols, i) => {
    const rowNumber = hasHeader ? i + 2 : i + 1;
    let email = (idxEmail >= 0 ? cols[idxEmail] : cols[0]) || "";
    let name = (idxName >= 0 ? cols[idxName] : "") || "";
    if (!hasHeader && cols.length === 1) {
      email = cols[0];
      name = "";
    } else if (!hasHeader && !EMAIL_RE.test(email) && EMAIL_RE.test(cols[0] || "")) {
      email = cols[0];
      name = cols[1] || "";
    }
    email = email.trim().toLowerCase();
    name = name.trim() || (email.includes("@") ? email.split("@")[0] : "Learner");
    const cohort = ((idxCohort >= 0 ? cols[idxCohort] : "") || defaultCohort).trim();
    const externalId = ((idxExt >= 0 ? cols[idxExt] : "") || "").trim();

    if (!EMAIL_RE.test(email)) {
      invalidRows.push({
        rowNumber,
        name,
        email,
        cohort,
        externalId,
        status: "INVALID",
        reason: "Missing or invalid email address",
      });
      return;
    }
    if (seen.has(email)) {
      duplicateRows.push({
        rowNumber,
        name,
        email,
        cohort,
        externalId,
        status: "DUPLICATE_IN_FILE",
        reason: "Duplicate email within uploaded CSV",
      });
      return;
    }
    seen.add(email);
    validRows.push({ rowNumber, name, email, cohort, externalId, status: "VALID" });
  });

  const reportLines = ["row,name,email,cohort,externalId,status,reason"];
  for (const r of [...validRows, ...duplicateRows, ...invalidRows]) {
    const esc = (v: string) => `"${String(v || "").replace(/"/g, '""')}"`;
    reportLines.push([r.rowNumber, esc(r.name), esc(r.email), esc(r.cohort), esc(r.externalId), r.status, esc(r.reason || "")].join(","));
  }

  return {
    totalRows: dataRows.length,
    validRows,
    duplicateRows,
    invalidRows,
    csvReportText: reportLines.join("\n"),
  };
}

export function parseQuestionsCsv(rawCsv: string): Array<{
  prompt: string;
  topic: string;
  weightPct: number;
  expectedSignals: string[];
}> {
  const matrix = parseCsvMatrix(rawCsv);
  if (matrix.length === 0) return [];
  const first = matrix[0].map((c) => c.toLowerCase());
  const hasHeader = first.some((h) => h.includes("question") || h.includes("prompt"));
  const rows = (hasHeader ? matrix.slice(1) : matrix).slice(0, 50);
  const out: Array<{ prompt: string; topic: string; weightPct: number; expectedSignals: string[] }> = [];
  for (const cols of rows) {
    const prompt = (cols[0] || "").trim();
    if (!prompt) continue;
    const topic = (cols[1] || "Core Technical").trim();
    const signals = (cols[2] || "").split(/[;|]/).map((s) => s.trim()).filter(Boolean);
    const weight = Number(cols[3] || 0);
    out.push({
      prompt,
      topic,
      weightPct: Number.isFinite(weight) && weight > 0 ? Math.min(100, Math.round(weight)) : Math.max(10, Math.round(100 / Math.max(1, rows.length))),
      expectedSignals: signals.length > 0 ? signals : ["clear reasoning", "trade-offs"],
    });
  }
  return out;
}
