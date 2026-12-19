/**
 * Pure Web & Edge-Compatible Resume Exporter (PDF / DOCX / TXT / JSON)
 * Generates real binary PDF (%PDF-1.4) and OOXML DOCX archives with zero Chromium
 * or paid third-party rendering dependencies.
 */

export type ResumeTemplateId =
  | "EXECUTIVE_GOLD"
  | "MINIMAL_ATS"
  | "TECHNICAL_ENGINEERING";

export interface ResumeBuilderDraft {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  links: string[];
  summary: string;
  skills: string[];
  experience: Array<{
    role: string;
    company: string;
    period: string;
    bullets: string[];
  }>;
  projects: Array<{
    name: string;
    stack: string;
    bullets: string[];
  }>;
  education: string[];
}

export function renderResumePlainText(
  draft: Partial<ResumeBuilderDraft>,
  templateId: ResumeTemplateId = "EXECUTIVE_GOLD"
): string {
  const safeDraft = draft && typeof draft === "object" ? draft : {};
  const skills = Array.isArray(safeDraft.skills) ? safeDraft.skills.filter(Boolean) : [];
  const experience = Array.isArray(safeDraft.experience) ? safeDraft.experience : [];
  const projects = Array.isArray(safeDraft.projects) ? safeDraft.projects : [];
  const education = Array.isArray(safeDraft.education) ? safeDraft.education.filter(Boolean) : [];
  const links = Array.isArray(safeDraft.links) ? safeDraft.links.filter(Boolean) : [];

  const lines: string[] = [];
  const divider = templateId === "MINIMAL_ATS" ? "----------------------------------------" : "========================================";

  lines.push((safeDraft.fullName || "CANDIDATE RESUME").toUpperCase());
  if (safeDraft.headline) lines.push(safeDraft.headline);
  const contactParts = [safeDraft.email, safeDraft.phone, ...links].filter(Boolean);
  if (contactParts.length > 0) lines.push(contactParts.join(" | "));
  lines.push(divider);

  if (safeDraft.summary?.trim()) {
    lines.push("SUMMARY");
    lines.push(safeDraft.summary.trim());
    lines.push("");
  }

  if (templateId === "TECHNICAL_ENGINEERING" && skills.length > 0) {
    lines.push("TECHNICAL SKILLS");
    lines.push(skills.join(", "));
    lines.push("");
  }

  if (experience.length > 0) {
    lines.push("EXPERIENCE");
    for (const exp of experience) {
      if (!exp || typeof exp !== "object") continue;
      lines.push(`${exp.role || "Role"} — ${exp.company || "Company"}${exp.period ? ` (${exp.period})` : ""}`);
      const bullets = Array.isArray(exp.bullets) ? exp.bullets.filter(Boolean) : [];
      for (const b of bullets) {
        lines.push(`- ${b}`);
      }
      lines.push("");
    }
  }

  if (projects.length > 0) {
    lines.push("PROJECTS");
    for (const proj of projects) {
      if (!proj || typeof proj !== "object") continue;
      lines.push(`${proj.name || "Project"}${proj.stack ? ` | ${proj.stack}` : ""}`);
      const bullets = Array.isArray(proj.bullets) ? proj.bullets.filter(Boolean) : [];
      for (const b of bullets) {
        lines.push(`- ${b}`);
      }
      lines.push("");
    }
  }

  if (templateId !== "TECHNICAL_ENGINEERING" && skills.length > 0) {
    lines.push("TECHNICAL SKILLS");
    lines.push(skills.join(", "));
    lines.push("");
  }

  if (education.length > 0) {
    lines.push("EDUCATION");
    for (const edu of education) {
      lines.push(`- ${edu}`);
    }
  }

  return lines.join("\n").trim() + "\n";
}

function escapePdfString(str: string): string {
  return str
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapTextLines(text: string, maxChars = 88): string[] {
  const out: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const trimmed = rawLine.trimEnd();
    if (!trimmed) {
      out.push("");
      continue;
    }
    let current = trimmed;
    while (current.length > maxChars) {
      let splitIdx = current.lastIndexOf(" ", maxChars);
      if (splitIdx < 20) splitIdx = maxChars;
      out.push(current.slice(0, splitIdx).trimEnd());
      current = current.slice(splitIdx).trimStart();
    }
    if (current) out.push(current);
  }
  return out;
}

/**
 * Generates a valid multi-page %PDF-1.4 document containing standard Helvetica text.
 */
export function generateResumePdfBytes(textContent: string): Uint8Array {
  const wrapped = wrapTextLines(textContent, 86);
  const linesPerPage = 48;
  const pages: string[][] = [];
  for (let i = 0; i < Math.max(1, wrapped.length); i += linesPerPage) {
    pages.push(wrapped.slice(i, i + linesPerPage));
  }

  // Object numbering:
  // 1: Catalog, 2: Pages, 3: Font (Helvetica), 4: FontBold (Helvetica-Bold)
  // Per page p: contentObj = 5 + p*2, pageObj = 6 + p*2
  const encoder = new TextEncoder();
  const objects: string[] = [];
  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  const pageRefs = pages.map((_, p) => `${6 + p * 2} 0 R`).join(" ");
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >>\nendobj\n`);
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n");

  for (let p = 0; p < pages.length; p++) {
    const contentId = 5 + p * 2;
    const pageId = 6 + p * 2;
    const pageLines = pages[p];

    const cmds: string[] = ["BT", "/F2 11 Tf", "50 755 Td", "14.5 TL"];
    pageLines.forEach((line, idx) => {
      const isHeading =
        /^[A-Z0-9\s&/-]{4,35}$/.test(line.trim()) || idx === 0;
      cmds.push(isHeading ? "/F2 11 Tf" : "/F1 10 Tf");
      cmds.push(`(${escapePdfString(line)}) Tj T*`);
    });
    cmds.push("ET");
    const stream = cmds.join("\n");

    objects.push(
      `${contentId} 0 obj\n<< /Length ${encoder.encode(stream).byteLength} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
  }

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).byteLength);
    pdf += obj;
  }

  const xrefOffset = encoder.encode(pdf).byteLength;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return encoder.encode(pdf);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Generates a valid uncompressed STORE-mode OOXML .docx ZIP archive containing
 * word/document.xml, [Content_Types].xml, and _rels/.rels (opens cleanly in Word & Google Docs).
 */
export function generateResumeDocxBytes(textContent: string): Uint8Array {
  const encoder = new TextEncoder();
  const paragraphs = textContent
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      const isHeading = /^[A-Z0-9\s&/-]{4,35}$/.test(trimmed);
      const rPr = isHeading ? "<w:rPr><w:b/></w:rPr>" : "";
      return `<w:p><w:r>${rPr}<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`;
    })
    .join("");

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${paragraphs}<w:sectPr/></w:body>
</w:document>`;

  const entries: Array<{ name: string; data: Uint8Array }> = [
    { name: "[Content_Types].xml", data: encoder.encode(contentTypesXml) },
    { name: "_rels/.rels", data: encoder.encode(relsXml) },
    { name: "word/document.xml", data: encoder.encode(documentXml) },
  ];

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const sum = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, sum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true); // STORE
    cv.setUint32(16, sum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalSize = offset + centralSize + eocd.length;
  const result = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    result.set(part, cursor);
    cursor += part.length;
  }
  result.set(eocd, cursor);
  return result;
}
