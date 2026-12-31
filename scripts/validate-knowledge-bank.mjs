#!/usr/bin/env node
/**
 * Veyrai Knowledge Bank Integrity, Role-Coverage & Live Python Execution Validator
 *
 * Executes EVERY coding problem's `referenceSolutionPython` against ALL public and
 * hidden test cases using real Python 3, checks unique IDs/titles, checks role minimums
 * (>= 50 Q&A per role, >= 50 coding per coding role, >= 50 SD per SD role), and prints
 * serialized & gzipped bundle footprint.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { getKnowledgeBankV2Summary } from "../src/lib/knowledge-bank/specializedV2.ts";

const KB_DIR = path.resolve(process.cwd(), "src/lib/knowledge-bank");

function readJsonIfExists(filename) {
  const full = path.join(KB_DIR, filename);
  if (!fs.existsSync(full)) return [];
  return JSON.parse(fs.readFileSync(full, "utf8"));
}

const codingProblems = [
  ...readJsonIfExists("codingCoreData.json"),
  ...readJsonIfExists("codingDomainData.json"),
];

console.log(`Loaded ${codingProblems.length} coding problems.`);

const pyPayload = codingProblems.map((p) => ({
  id: p.id,
  entryFunctionName: p.entryFunctionName,
  referenceSolutionPython: p.referenceSolutionPython,
  cases: [...(p.publicTestCases || []), ...(p.hiddenTestCases || [])],
}));

const pyRunner = `
import json, math, sys

data = json.loads(sys.stdin.read())
failures = []
total_cases = 0

def approx_equal(a, b):
    if type(a) is bool or type(b) is bool:
        return a is b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) <= 1e-4
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(approx_equal(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return set(a.keys()) == set(b.keys()) and all(approx_equal(a[k], b[k]) for k in a)
    return a == b

for prob in data:
    ns = {}
    try:
        exec(prob["referenceSolutionPython"], ns, ns)
    except Exception as e:
        failures.append(f"{prob['id']} compile error: {e}")
        continue
    fn = ns.get(prob["entryFunctionName"])
    if not callable(fn):
        failures.append(f"{prob['id']} missing entry function {prob['entryFunctionName']}")
        continue
    for idx, tc in enumerate(prob["cases"]):
        total_cases += 1
        try:
            call_expr = f"{prob['entryFunctionName']}({tc['inputArgsPython']})"
            got = eval(call_expr, ns, ns)
            expected = json.loads(tc["expectedJson"])
            if not approx_equal(got, expected):
                failures.append(f"{prob['id']} [{tc['name']}]: got={got!r}, expected={expected!r}")
        except Exception as e:
            failures.append(f"{prob['id']} [{tc['name']}] runtime error: {e}")

print(json.dumps({"total_problems": len(data), "total_cases": total_cases, "failures": failures}))
`;

const stdout = execFileSync("python", ["-c", pyRunner], {
  input: JSON.stringify(pyPayload),
  encoding: "utf8",
  maxBuffer: 32 * 1024 * 1024,
});

const pyResult = JSON.parse(stdout);
console.log(
  `Python execution result: ${pyResult.total_problems} problems, ${pyResult.total_cases} total test cases, ${pyResult.failures.length} failures.`
);
if (pyResult.failures.length > 0) {
  console.error("FAILURES:\n" + pyResult.failures.join("\n"));
  process.exitCode = 1;
}

const CODING_ROLES = [
  "software-engineer",
  "frontend-developer",
  "backend-developer",
  "full-stack-developer",
  "python-developer",
  "java-developer",
  "ai-engineer",
  "machine-learning-engineer",
  "llm-engineer",
  "data-scientist",
  "data-analyst",
  "data-engineer",
  "cloud-engineer",
  "devops-engineer",
  "cybersecurity-engineer",
  "qa-engineer",
  "embedded-systems-engineer",
  "mobile-engineer",
  "dotnet-enterprise-engineer",
  "systems-software-engineer",
];

const ALL_ROLES = [
  ...CODING_ROLES,
  "product-manager",
  "business-analyst",
];

const codingCounts = Object.fromEntries(CODING_ROLES.map((r) => [r, 0]));
const allIds = new Set();
const duplicateIds = [];
for (const p of codingProblems) {
  if (allIds.has(p.id)) duplicateIds.push(p.id);
  allIds.add(p.id);
  for (const r of p.roleSlugs || []) {
    if (r in codingCounts) codingCounts[r] += 1;
  }
}

console.log("\nCoding problem coverage per coding role:");
let codingRoleDeficit = 0;
for (const [role, cnt] of Object.entries(codingCounts)) {
  if (cnt < 50) codingRoleDeficit++;
  console.log(`  ${role.padEnd(28)} : ${cnt} ${cnt >= 50 ? "OK" : "NEEDS_MORE"}`);
}
if (codingRoleDeficit > 0) process.exitCode = 1;

// Validate System Design problems
const sdProblems = readJsonIfExists("systemDesignData.json");
const sdCounts = Object.fromEntries(ALL_ROLES.map((r) => [r, 0]));
const sdDomains = new Map();
let sdSchemaErrors = 0;
for (const p of sdProblems) {
  if (allIds.has(p.id)) duplicateIds.push(p.id);
  allIds.add(p.id);
  sdDomains.set(p.domain, (sdDomains.get(p.domain) || 0) + 1);
  if (!p.title || !p.prompt || !Array.isArray(p.requirements) || p.requirements.length === 0 || !Array.isArray(p.nonFunctionalRequirements)) {
    sdSchemaErrors++;
  }
  for (const r of p.roleSlugs || []) {
    if (r in sdCounts) sdCounts[r] += 1;
  }
}

console.log(`\nLoaded ${sdProblems.length} System Design problems across ${sdDomains.size} domains (schema errors: ${sdSchemaErrors}).`);
if (sdDomains.size < 18 || sdSchemaErrors > 0) process.exitCode = 1;
let sdRoleDeficit = 0;
for (const [role, cnt] of Object.entries(sdCounts)) {
  if (cnt < 50) sdRoleDeficit++;
  console.log(`  ${role.padEnd(28)} : ${cnt} ${cnt >= 50 ? "OK" : "NEEDS_MORE"}`);
}
if (sdRoleDeficit > 0) process.exitCode = 1;

// Validate Technical Q&A files across all 22 roles
const QA_FILES = [
  "qaEngCore.json",
  "qaEngStacks.json",
  "qaAiLlm.json",
  "qaDataEng.json",
  "qaCloudInfra.json",
  "qaSpecSystems.json",
  "qaSystemsNet.json",
  "qaProductBiz.json",
];
const qaEntries = QA_FILES.flatMap((f) => readJsonIfExists(f));
const qaCounts = Object.fromEntries(ALL_ROLES.map((r) => [r, 0]));
const seenQuestions = new Set();
let duplicateQuestions = 0;
let qaSchemaErrors = 0;

for (const q of qaEntries) {
  if (allIds.has(q.id)) duplicateIds.push(q.id);
  allIds.add(q.id);
  const normQ = String(q.q || "").trim().toLowerCase();
  if (!normQ || !q.a || !Array.isArray(q.f) || q.f.length === 0 || !Array.isArray(q.s) || q.s.length === 0) {
    qaSchemaErrors++;
  }
  if (seenQuestions.has(normQ)) duplicateQuestions++;
  seenQuestions.add(normQ);
  if (q.roleSlug in qaCounts) qaCounts[q.roleSlug] += 1;
}

console.log(`\nLoaded ${qaEntries.length} Technical Q&A items across ${QA_FILES.length} files (schema errors: ${qaSchemaErrors}, duplicate questions: ${duplicateQuestions}).`);
let qaRoleDeficit = 0;
for (const [role, cnt] of Object.entries(qaCounts)) {
  if (cnt < 50) qaRoleDeficit++;
  console.log(`  ${role.padEnd(28)} : ${cnt} ${cnt >= 50 ? "OK" : "NEEDS_MORE"}`);
}
if (qaRoleDeficit > 0 || qaSchemaErrors > 0 || duplicateIds.length > 0) {
  if (duplicateIds.length > 0) console.error("DUPLICATE IDs:", duplicateIds);
  process.exitCode = 1;
}

const codingJson = JSON.stringify(codingProblems);
const sdJson = JSON.stringify(sdProblems);
const qaJson = JSON.stringify(qaEntries);
const combinedJson = codingJson + sdJson + qaJson;
const rawBytes = Buffer.byteLength(combinedJson);
const gzipBytes = zlib.gzipSync(combinedJson).length;
console.log(
  `\nKnowledge Bank Totals: ${codingProblems.length} coding + ${sdProblems.length} SD + ${qaEntries.length} Q&As = ${codingProblems.length + sdProblems.length + qaEntries.length} core items (duplicate IDs: ${duplicateIds.length})`
);
console.log(
  `Footprint: coding ${(Buffer.byteLength(codingJson)/1024).toFixed(1)}KB raw / ${(zlib.gzipSync(codingJson).length/1024).toFixed(1)}KB gz | SD ${(Buffer.byteLength(sdJson)/1024).toFixed(1)}KB raw / ${(zlib.gzipSync(sdJson).length/1024).toFixed(1)}KB gz | QA ${(Buffer.byteLength(qaJson)/1024).toFixed(1)}KB raw / ${(zlib.gzipSync(qaJson).length/1024).toFixed(1)}KB gz | TOTAL ${(rawBytes/1024).toFixed(1)}KB raw / ${(gzipBytes/1024).toFixed(1)}KB gzipped`
);

const v2 = getKnowledgeBankV2Summary();
let v2Errors = 0;
for (const src of v2.sourceLicenseInventory) {
  if (!src.commercialUsePermitted || /non-?commercial|\bNC\b/i.test(src.licenseName)) {
    v2Errors++;
    console.error(`V2 LICENSE ERROR: ${src.sourceId} (${src.licenseName}) not cleared for commercial reuse`);
  }
}
for (const item of v2.v2Items) {
  if (allIds.has(item.id)) {
    duplicateIds.push(item.id);
    v2Errors++;
  }
  allIds.add(item.id);
  if (
    !item.role ||
    !item.competency ||
    !item.definition ||
    !item.referenceExplanation ||
    !Array.isArray(item.evaluationRubric) ||
    item.evaluationRubric.length === 0 ||
    !Array.isArray(item.commonMisconceptions) ||
    !Array.isArray(item.practicalValidationCriteria) ||
    item.practicalValidationCriteria.length === 0 ||
    !item.sourceAttribution ||
    !item.license ||
    item.reviewStatus !== "APPROVED"
  ) {
    v2Errors++;
    console.error(`V2 SCHEMA ERROR: ${item.id}`);
  }
}
console.log(
  `Knowledge Infrastructure V2: ${v2.v2SpecializedCount} specialized items (${JSON.stringify(v2.v2ByEngine)}), ${v2.licensedSourcesCount} vetted sources (allCommercial=${v2.allSourcesCommercialPermitted}), v2Errors=${v2Errors}`
);
if (v2Errors > 0 || !v2.allSourcesCommercialPermitted) process.exitCode = 1;
