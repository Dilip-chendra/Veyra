"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCode2,
  Play,
  ShieldCheck,
  Terminal,
  Webhook,
} from "lucide-react";
import {
  buildIntegrationGuideMarkdown,
  buildPartnerOpenApiSpec,
} from "@/lib/partner/openApiSpec";
import { Footer } from "@/components/layout/Footer";
import { AuthAwareOrgLink } from "@/components/navigation/AuthAwareOrgLink";

const ENDPOINT_PRESETS = [
  {
    id: "capabilities",
    method: "GET",
    path: "/api/partner/v1/capabilities",
    scope: "usage:read",
    summary: "Verify API key environment, tenant capabilities, and supported languages/engines.",
    sampleBody: "",
  },
  {
    id: "cohorts",
    method: "POST",
    path: "/api/partner/v1/cohorts",
    scope: "cohorts:write",
    summary: "Create or update a partner learner cohort.",
    sampleBody: JSON.stringify({ name: "Engineering Hiring Q2", code: "ENG_Q2" }, null, 2),
  },
  {
    id: "learners",
    method: "POST",
    path: "/api/partner/v1/learners",
    scope: "learners:write",
    summary: "Idempotently register or invite a learner by email and externalLearnerId.",
    sampleBody: JSON.stringify({ name: "Asha Verma", email: "asha.verma@example.test", cohortCode: "ENG_Q2", externalLearnerId: "ext-42" }, null, 2),
  },
  {
    id: "launch",
    method: "POST",
    path: "/api/partner/v1/launch",
    scope: "assessments:launch",
    summary: "Mint a short-lived, single-use hosted launch URL (/p/[slug]/launch?token=...).",
    sampleBody: JSON.stringify({ learnerEmail: "asha.verma@example.test", learnerName: "Asha Verma", externalReferenceId: "req-1001", expiresInMinutes: 60 }, null, 2),
  },
  {
    id: "results",
    method: "GET",
    path: "/api/partner/v1/results",
    scope: "interviews:read",
    summary: "Retrieve partner-scoped assessment sessions and verified scorecard summaries.",
    sampleBody: "",
  },
  {
    id: "resume",
    method: "POST",
    path: "/api/partner/v1/resume-analyze",
    scope: "resume:analyze",
    summary: "Run deterministic 6-dimension Resume Intelligence scoring against any JD or role.",
    sampleBody: JSON.stringify({
      resumeText: "Rohan Kulkarni\nSUMMARY\nBuilt TypeScript, Next.js, C++, and PostgreSQL distributed APIs.\nEXPERIENCE\nBackend Engineer (2022 - Present)\n- Cut tail latency 44% across 2M daily calls.",
      targetRoleKey: "fullstack_nextjs_ts",
    }, null, 2),
  },
  {
    id: "usage",
    method: "GET",
    path: "/api/partner/v1/usage",
    scope: "usage:read",
    summary: "Check monthly API key quota consumption and partner organization limits.",
    sampleBody: "",
  },
];

export function DeveloperPortalClient() {
  const [selectedId, setSelectedId] = useState("capabilities");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [requestBody, setRequestBody] = useState("");
  const [liveResponse, setLiveResponse] = useState<{ status: number; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [langTab, setLangTab] = useState<"curl" | "typescript" | "python" | "ai_prompt">("typescript");
  const [customSlug, setCustomSlug] = useState("your-org-slug");
  const [customOrg, setCustomOrg] = useState("Your Platform");

  const preset = useMemo(
    () => ENDPOINT_PRESETS.find((e) => e.id === selectedId) || ENDPOINT_PRESETS[0],
    [selectedId]
  );

  const [originUrl, setOriginUrl] = useState("https://veyrai.world");
  useEffect(() => {
    if (typeof window !== "undefined") {
      setOriginUrl(window.location.origin);
    }
  }, []);
  const spec = useMemo(() => buildPartnerOpenApiSpec(originUrl), [originUrl]);
  const guideMd = useMemo(
    () => buildIntegrationGuideMarkdown({ baseUrl: originUrl, orgName: customOrg, orgSlug: customSlug }),
    [originUrl, customOrg, customSlug]
  );

  const runLiveExplorer = async () => {
    setBusy(true);
    setLiveResponse(null);
    try {
      const res = await fetch(preset.path, {
        method: preset.method,
        headers: {
          ...(apiKeyInput.trim() ? { Authorization: `Bearer ${apiKeyInput.trim()}` } : {}),
          ...(preset.method !== "GET" ? { "Content-Type": "application/json" } : {}),
        },
        body: preset.method !== "GET" ? requestBody || preset.sampleBody : undefined,
      });
      const text = await res.text();
      let formatted = text;
      try { formatted = JSON.stringify(JSON.parse(text), null, 2); } catch {}
      setLiveResponse({ status: res.status, body: formatted });
    } catch (err) {
      setLiveResponse({ status: 0, body: err instanceof Error ? err.message : "Network error" });
    } finally {
      setBusy(false);
    }
  };

  const snippet = useMemo(() => {
    const keyPlaceholder = apiKeyInput.trim() ? "YOUR_PARTNER_KEY" : "vyk_test_your_sandbox_key";
    if (langTab === "curl") {
      return `curl -X ${preset.method} "${originUrl}${preset.path}" \\\n  -H "Authorization: Bearer ${keyPlaceholder}"${preset.method !== "GET" ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${(requestBody || preset.sampleBody || "{}").replace(/\n/g, " ")}'` : ""}`;
    }
    if (langTab === "python") {
      return `import os, requests\n\nres = requests.request(\n    "${preset.method}",\n    "${originUrl}${preset.path}",\n    headers={"Authorization": f"Bearer {os.environ['VEYRAI_PARTNER_API_KEY']}"},\n${preset.method !== "GET" ? `    json=${(requestBody || preset.sampleBody || "{}").replace(/\n/g, "\n    ")},\n` : ""}    timeout=15,\n)\nprint(res.status_code, res.json())`;
    }
    if (langTab === "ai_prompt") {
      return `Build a server-side Veyrai integration for ${customOrg}:\n- Store VEYRAI_BASE_URL=${originUrl}, VEYRAI_PARTNER_API_KEY, and VEYRAI_WEBHOOK_SECRET in server environment variables.\n- Call POST ${originUrl}/api/partner/v1/launch to generate single-use hosted launch URLs for learners.\n- Verify X-Veyrai-Signature (t=...,v1=HMAC-SHA256) with timingSafeEqual and handle assessment.completed idempotently.`;
    }
    return `const res = await fetch("${originUrl}${preset.path}", {\n  method: "${preset.method}",\n  headers: {\n    Authorization: \`Bearer \${process.env.VEYRAI_PARTNER_API_KEY}\`,\n${preset.method !== "GET" ? `    "Content-Type": "application/json",\n` : ""}  },\n${preset.method !== "GET" ? `  body: JSON.stringify(${requestBody || preset.sampleBody || "{}"}),\n` : ""}});\nconst data = await res.json();`;
  }, [langTab, preset, originUrl, requestBody, apiKeyInput, customOrg]);

  return (
    <div className="min-h-screen bg-[#06070d] text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-20 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-white/10 pb-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest text-[#FFE57F]">
              <Code2 className="w-3.5 h-3.5" /> Veyrai Partner Studio · Developer Portal
            </span>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-2">
              Integrate AI Interviews, Assessments &amp; Scorecards Into Any Platform
            </h1>
            <p className="text-sm sm:text-base text-slate-400 mt-3 leading-relaxed">
              Self-service Sandbox onboarding via <code className="text-slate-200">/create-organization</code> (no Founder approval required once email-verified), versioned REST API (<code className="text-slate-200">/api/partner/v1/*</code>), short-lived replay-protected hosted launch URLs, SSRF-safe HMAC-SHA256 webhooks, and OpenAPI 3.1 SDK bundles.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <AuthAwareOrgLink
              href="/create-organization?type=EDTECH_API&focus=api"
              label="Get API Access"
              focus="api"
              className="px-4 py-2.5 rounded-xl bg-[#FFE57F] text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 hover:bg-amber-200 transition-colors"
            />
            <a
              href={`/api/partner/v1/package?format=zip&orgName=${encodeURIComponent(customOrg)}&orgSlug=${encodeURIComponent(customSlug)}`}
              className="px-4 py-2.5 rounded-xl border border-[#FFE57F]/40 bg-[#FFE57F]/10 text-[#FFE57F] font-semibold text-xs inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Download Integration Kit (ZIP)
            </a>
            <a
              href="/api/partner/v1/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium inline-flex items-center gap-1.5"
            >
              <FileCode2 className="w-4 h-4 text-[#FFE57F]" /> OpenAPI 3.1 JSON
            </a>
            <Link
              href="/org"
              className="px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium"
            >
              Organization Workspace
            </Link>
          </div>
        </div>

        {/* Interactive Explorer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#0b0d17] p-4 space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-slate-400 px-2 pb-2">Partner v1 Endpoints ({Object.keys(spec.paths).length} OpenAPI paths)</div>
            {ENDPOINT_PRESETS.map((ep) => (
              <button
                key={ep.id}
                onClick={() => {
                  setSelectedId(ep.id);
                  setRequestBody(ep.sampleBody);
                  setLiveResponse(null);
                }}
                className={`w-full text-left p-3 rounded-xl border transition ${
                  selectedId === ep.id ? "border-[#FFE57F] bg-[#FFE57F]/10" : "border-white/5 hover:border-white/20"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    ep.method === "GET" ? "bg-emerald-500/20 text-emerald-300" : "bg-blue-500/20 text-blue-300"
                  }`}>
                    {ep.method}
                  </span>
                  <span className="font-mono text-xs text-white truncate">{ep.path.replace("/api/partner/v1", "")}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{ep.summary}</p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-8 space-y-6">
            {/* Live Runner */}
            <div className="p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-sm text-[#FFE57F]">{preset.method} {preset.path}</div>
                  <p className="text-xs text-slate-400 mt-0.5">Required scope: `{preset.scope}` · Sandbox (`vyk_test_...`) &amp; Live (`vyk_live_...`)</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" /> Server Bearer Auth
                </span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Paste Sandbox Bearer key (vyk_test_...) to run live against this endpoint"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#06070d] border border-white/15 text-xs font-mono"
                />
                <button
                  disabled={busy}
                  onClick={runLiveExplorer}
                  className="px-5 py-2.5 rounded-xl bg-[#FFE57F] text-slate-950 font-semibold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" /> {busy ? "Sending..." : "Run Request"}
                </button>
              </div>
              {preset.method !== "GET" && (
                <textarea
                  rows={5}
                  value={requestBody || preset.sampleBody}
                  onChange={(e) => setRequestBody(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#06070d] border border-white/15 text-xs font-mono"
                />
              )}
              {liveResponse && (
                <div className="space-y-1.5">
                  <div className="text-xs font-mono text-slate-300">Response Status: <span className={liveResponse.status < 300 ? "text-emerald-400" : "text-amber-300"}>{liveResponse.status}</span></div>
                  <pre className="p-3.5 rounded-xl bg-[#06070d] border border-white/10 text-xs font-mono overflow-x-auto max-h-64 text-slate-200">{liveResponse.body}</pre>
                </div>
              )}
            </div>

            {/* Code Generator & Integration Package Customizer */}
            <div className="p-6 rounded-2xl border border-white/10 bg-[#0b0d17] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#FFE57F]" /> Ready-to-Paste Snippets &amp; Integration Guide
                </h2>
                <div className="flex gap-1.5">
                  {(["typescript", "curl", "python", "ai_prompt"] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setLangTab(t)}
                      className={`px-3 py-1 rounded-lg text-xs font-medium ${
                        langTab === t ? "bg-[#FFE57F] text-slate-950" : "bg-white/5 text-slate-300"
                      }`}
                    >
                      {t === "ai_prompt" ? "AI Assistant Prompt" : t}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={customOrg} onChange={(e) => setCustomOrg(e.target.value)} placeholder="Your Platform Name" className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs" />
                <input value={customSlug} onChange={(e) => setCustomSlug(e.target.value)} placeholder="your-org-slug" className="px-3 py-2 rounded-xl bg-[#06070d] border border-white/15 text-xs font-mono" />
              </div>
              <div className="rounded-xl bg-[#06070d] border border-white/10 overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2 border-b border-white/10 bg-white/[0.02]">
                  <span className="text-[11px] font-mono text-slate-400 uppercase">{langTab}</span>
                  <button
                    onClick={() => navigator.clipboard?.writeText(snippet)}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] inline-flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </button>
                </div>
                <pre className="p-4 text-xs font-mono overflow-x-auto text-slate-200">{snippet}</pre>
              </div>
              <details className="rounded-xl border border-white/10 bg-[#06070d] p-4">
                <summary className="text-xs font-semibold cursor-pointer text-[#FFE57F]">Preview `INTEGRATE_VEYRAI_WITH_YOUR_PLATFORM.md` ({guideMd.length} chars)</summary>
                <pre className="mt-3 text-[11px] font-mono whitespace-pre-wrap text-slate-300 max-h-72 overflow-y-auto">{guideMd}</pre>
              </details>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
