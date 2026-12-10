"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Play,
  RotateCcw,
  Terminal,
  Loader2,
  SlidersHorizontal,
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Clock,
  Code2,
  ChevronRight,
  ExternalLink,
  Info,
  ArrowRight,
  BookOpen,
  ShieldCheck,
  Check,
  Copy,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { CompilerLanguageConfig, COMPILER_LANGUAGES } from "@/lib/data/compilerLanguages";
import { trackCompilerEvent } from "@/lib/analytics";
import { CodeRunResult } from "@/types";
import { LoadingButton } from "@/components/ui/loading";

// Monaco dynamically loaded with SSR disabled
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => null,
});

interface OnlineCompilerViewProps {
  languageConfig: CompilerLanguageConfig;
  isAuthenticated?: boolean;
}

export function OnlineCompilerView({
  languageConfig,
  isAuthenticated: initialAuth,
}: OnlineCompilerViewProps) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(Boolean(initialAuth));
  useEffect(() => {
    if (initialAuth !== undefined) return;
    try {
      setIsAuthenticated(Boolean(localStorage.getItem("veyra_user")));
    } catch {}
  }, [initialAuth]);
  const [code, setCode] = useState<string>(languageConfig.starterCode);
  const [stdin, setStdin] = useState<string>(languageConfig.defaultStdin || "");
  const [showStdin, setShowStdin] = useState<boolean>(Boolean(languageConfig.defaultStdin));
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [outputResult, setOutputResult] = useState<CodeRunResult | null>(null);
  const [activeSampleId, setActiveSampleId] = useState<string>("default");
  const [monacoLoaded, setMonacoLoaded] = useState<boolean>(false);
  const [editorMode, setEditorMode] = useState<"monaco" | "text">("monaco");
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [rateLimitNotice, setRateLimitNotice] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<"editor" | "stdin" | "output" | "samples">("editor");

  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const MOBILE_SYMBOLS = [
    { label: "Tab", insert: "    " },
    { label: ":", insert: ":" },
    { label: "( )", insert: "()" },
    { label: "{ }", insert: "{}" },
    { label: "[ ]", insert: "[]" },
    { label: "=", insert: " = " },
    { label: '" "', insert: '""' },
    { label: "' '", insert: "''" },
    { label: ";", insert: ";" },
    { label: ",", insert: ", " },
    { label: ".", insert: "." },
    { label: "+", insert: " + " },
    { label: "-", insert: " - " },
    { label: "*", insert: " * " },
    { label: "/", insert: " / " },
    { label: "<", insert: " < " },
    { label: ">", insert: " > " },
    { label: "_", insert: "_" },
  ];

  const insertSymbol = (sym: string) => {
    if (editorMode === "monaco" && editorRef.current && monacoRef.current) {
      const editor = editorRef.current;
      const selection = editor.getSelection();
      if (selection) {
        editor.executeEdits("symbol-bar", [{
          identifier: { major: 1, minor: 1 },
          range: selection,
          text: sym,
          forceMoveMarkers: true,
        }]);
        if (["()", "{}", "[]", '""', "''"].includes(sym)) {
          const pos = editor.getPosition();
          if (pos) {
            editor.setPosition({ lineNumber: pos.lineNumber, column: pos.column - 1 });
          }
        }
        editor.focus();
      }
    } else if (textareaRef.current) {
      const ta = textareaRef.current;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const newCode = code.substring(0, start) + sym + code.substring(end);
      setCode(newCode);
      const isBracket = ["()", "{}", "[]", '""', "''"].includes(sym);
      const targetPos = isBracket ? start + 1 : start + sym.length;
      setTimeout(() => {
        ta.focus();
        ta.setSelectionRange(targetPos, targetPos);
      }, 0);
    }
  };

  // Track page view on mount
  useEffect(() => {
    trackCompilerEvent("compiler_page_view", {
      language: languageConfig.id,
      page_path: languageConfig.route,
      is_guest: !isAuthenticated,
    });
  }, [languageConfig.id, languageConfig.route, isAuthenticated]);

  // Sync editor resize
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (editorRef.current && height > 50) {
          editorRef.current.layout({ width, height });
        }
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  const handleRunCode = async () => {
    if (!code.trim()) return;
    setIsRunning(true);
    setOutputResult(null);
    setRateLimitNotice(null);

    trackCompilerEvent("compiler_run_clicked", {
      language: languageConfig.id,
      has_stdin: Boolean(stdin.trim()),
      is_guest: !isAuthenticated,
    });

    try {
      const res = await fetch("/api/code/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: languageConfig.id,
          code,
          stdin: showStdin ? stdin : "",
        }),
      });

      const data = await res.json();

      if (res.status === 429) {
        setRateLimitNotice(data.error || "Rate limit reached. Please wait or create a free account.");
        trackCompilerEvent("compiler_run_error", {
          language: languageConfig.id,
          error_type: "RATE_LIMITED",
          exit_code: 429,
          is_guest: !isAuthenticated,
        });
        setOutputResult({
          stdout: "",
          stderr: data.error || "HTTP 429: Rate limit exceeded.",
          exitCode: 429,
          executionTimeMs: 0,
        });
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || `Execution failed (HTTP ${res.status})`);
      }

      setOutputResult(data);
      if (typeof window !== "undefined" && window.innerWidth < 768) {
        setMobileTab("output");
      }

      if (data.exitCode === 0) {
        trackCompilerEvent("compiler_run_success", {
          language: languageConfig.id,
          execution_time_ms: data.executionTimeMs,
          exit_code: 0,
          is_guest: !isAuthenticated,
        });
      } else {
        trackCompilerEvent("compiler_run_error", {
          language: languageConfig.id,
          execution_time_ms: data.executionTimeMs,
          exit_code: data.exitCode,
          is_guest: !isAuthenticated,
        });
      }
    } catch (err: any) {
      setOutputResult({
        stdout: "",
        stderr: err.message || "Failed to connect to execution sandbox.",
        exitCode: 1,
        executionTimeMs: 0,
      });
      trackCompilerEvent("compiler_run_error", {
        language: languageConfig.id,
        error_type: err.message,
        exit_code: 1,
        is_guest: !isAuthenticated,
      });
    } finally {
      setIsRunning(false);
    }
  };

  const handleSelectSample = (sampleId: string) => {
    setActiveSampleId(sampleId);
    setOutputResult(null);
    setRateLimitNotice(null);
    setMobileTab("editor");

    if (sampleId === "default") {
      setCode(languageConfig.starterCode);
      setStdin(languageConfig.defaultStdin || "");
      if (languageConfig.defaultStdin) setShowStdin(true);
      return;
    }

    const sample = languageConfig.samples.find((s) => s.id === sampleId);
    if (sample) {
      setCode(sample.code);
      if (sample.defaultStdin) {
        setStdin(sample.defaultStdin);
        setShowStdin(true);
      } else {
        setStdin("");
      }
    }
  };

  const handleReset = () => {
    setCode(languageConfig.starterCode);
    setStdin(languageConfig.defaultStdin || "");
    setOutputResult(null);
    setActiveSampleId("default");
    setRateLimitNotice(null);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleEditorDidMount = useCallback((editor: any, monaco: any) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setMonacoLoaded(true);

    // Keyboard shortcut: Ctrl+Enter or Cmd+Enter to Run
    editor.addCommand(2048 | 3, () => {
      handleRunCode();
    });

    const update = () => {
      if (containerRef.current) {
        const { width, height } = containerRef.current.getBoundingClientRect();
        if (height > 50) editor.layout({ width, height });
        else editor.layout();
      }
    };
    update();
    setTimeout(update, 100);
    setTimeout(update, 500);
  }, []);

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const newCode = code.substring(0, start) + "    " + code.substring(end);
      setCode(newCode);
      setTimeout(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
      }, 0);
    } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleRunCode();
    }
  };

  const lineCount = code.split("\n").length;

  return (
    <div className="space-y-4 sm:space-y-10">
      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
        <Link href="/" className="hover:text-white transition">Home</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
        <Link href="/tools" className="hover:text-white transition">Online Compilers</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
        <span className="text-slate-200 font-medium">{languageConfig.name} Compiler</span>
      </nav>

      {/* Main Hero Header */}
      <div className="space-y-2 sm:space-y-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {languageConfig.runtimeVersion}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-mono text-indigo-300 bg-indigo-500/10 border border-indigo-500/20">
            <ShieldCheck className="w-3 h-3 text-indigo-400" />
            Isolated Sandbox
          </span>
        </div>

        <h1 className="text-xl sm:text-3xl lg:text-4xl font-extrabold text-white tracking-tight">
          {languageConfig.h1Title}
        </h1>

        <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed hidden sm:block">
          {languageConfig.overview}
        </p>
      </div>

      {/* Compiler IDE Card */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950 shadow-2xl overflow-hidden flex flex-col min-h-[520px] sm:min-h-[580px]">
        {/* Editor Toolbar - Responsive Desktop & Mobile */}
        <div className="px-3 sm:px-4 py-2 sm:py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between gap-2 text-xs">
          {/* Left: Language Selector */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Code2 className="w-4 h-4 text-indigo-400 shrink-0" />
            <select
              value={languageConfig.id}
              onChange={(e) => {
                const targetLang = e.target.value;
                const targetConfig = COMPILER_LANGUAGES[targetLang];
                if (targetConfig) {
                  trackCompilerEvent("compiler_language_changed", {
                    language: targetLang,
                    source_page: languageConfig.id,
                  });
                  window.location.href = targetConfig.route;
                }
              }}
              className="bg-slate-800 text-white font-semibold rounded-lg px-2 sm:px-2.5 py-1 text-xs border border-slate-700 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="python">Python 3.10</option>
              <option value="javascript">JavaScript (Node 20)</option>
              <option value="java">Java 22 (OpenJDK)</option>
              <option value="c">C (GCC 13.2)</option>
              <option value="cpp">C++ (GCC 13.2)</option>
            </select>

            <div className="h-4 w-px bg-slate-700/60 hidden md:block mx-1" />

            {/* Desktop Quick Samples Dropdown / Tabs */}
            <div className="hidden md:flex items-center gap-1">
              <span className="text-[11px] text-slate-400 font-medium">Example:</span>
              <button
                onClick={() => handleSelectSample("default")}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                  activeSampleId === "default"
                    ? "bg-slate-800 text-white border border-slate-700"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Starter
              </button>
              {languageConfig.samples.map((s, idx) => (
                <button
                  key={s.id}
                  onClick={() => handleSelectSample(s.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition whitespace-nowrap ${
                    activeSampleId === s.id
                      ? "bg-indigo-600/30 text-indigo-300 border border-indigo-500/40"
                      : "text-slate-400 hover:text-white"
                  }`}
                  title={s.description}
                >
                  Ex {idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => setShowStdin(!showStdin)}
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                showStdin
                  ? "bg-indigo-950/60 border-indigo-500/50 text-indigo-300"
                  : "bg-slate-800 border-slate-700 text-slate-400 hover:text-white"
              }`}
              title="Toggle Standard Input (stdin)"
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Input (stdin)</span>
              {showStdin ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            <button
              onClick={handleCopyCode}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              title="Copy source code"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>

            <button
              onClick={handleReset}
              className="p-1.5 sm:px-2.5 sm:py-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition flex items-center gap-1 cursor-pointer"
              title="Reset code to starter problem"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>

            <LoadingButton
              onClick={handleRunCode}
              disabled={!code.trim()}
              isLoading={isRunning}
              loadingText="Running..."
              variant="emerald"
              size="sm"
              icon={Play}
              className="px-3 sm:px-4 py-1.5 rounded-xl font-bold text-xs shadow-lg shadow-emerald-900/30 transition-all active:scale-95 cursor-pointer"
            >
              <span>Run <span className="hidden sm:inline">(Ctrl+Enter)</span></span>
            </LoadingButton>
          </div>
        </div>

        {/* Mobile View Switcher Tabs (< md only) */}
        <div className="flex md:hidden items-center bg-slate-900/90 border-b border-slate-800 p-1 gap-1 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setMobileTab("editor")}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              mobileTab === "editor" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-white"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Editor</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("stdin")}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              mobileTab === "stdin" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-white"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Stdin {stdin.trim() ? "•" : ""}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("output")}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              mobileTab === "output" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-white"
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
            <span>Output</span>
            {outputResult && (
              <span className={`w-1.5 h-1.5 rounded-full ${outputResult.exitCode === 0 ? "bg-emerald-400" : "bg-rose-400"}`} />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("samples")}
            className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              mobileTab === "samples" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-400 hover:text-white"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Examples</span>
          </button>
        </div>

        {/* Collapsible Stdin Drawer (Desktop: showStdin; Mobile: mobileTab === 'stdin') */}
        {(showStdin || mobileTab === "stdin") && (
          <div className={`${mobileTab === "stdin" ? "p-4 flex-1 flex flex-col" : "p-3 border-b border-slate-800"} bg-slate-900/90 animate-in slide-in-from-top-2 duration-150`}>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
              <span className="font-semibold text-slate-300">Standard Input (stdin):</span>
              <span className="hidden sm:inline">Passed directly to program before execution</span>
            </div>
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              placeholder="Provide input arguments here (space or newline separated numbers/strings)..."
              rows={mobileTab === "stdin" ? 8 : 2}
              className="w-full flex-1 min-h-[100px] bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs text-slate-200 font-mono focus:outline-none focus:border-indigo-500 resize-y"
            />
            {mobileTab === "stdin" && (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setMobileTab("editor")}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold"
                >
                  Save &amp; Return to Editor
                </button>
              </div>
            )}
          </div>
        )}

        {/* Mobile Samples Drawer */}
        {mobileTab === "samples" && (
          <div className="p-4 bg-slate-900/95 flex-1 overflow-y-auto space-y-3">
            <div className="text-xs font-bold text-white mb-2">Available Code Examples ({languageConfig.name}):</div>
            <button
              onClick={() => handleSelectSample("default")}
              className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                activeSampleId === "default" ? "bg-indigo-600/30 border-indigo-500 text-white" : "bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-900"
              }`}
            >
              <div className="font-bold text-white">Starter Template</div>
              <div className="text-slate-400 text-[11px] mt-0.5">Clean initial function and hello-world execution</div>
            </button>
            {languageConfig.samples.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => handleSelectSample(s.id)}
                className={`w-full text-left p-3 rounded-xl border text-xs transition ${
                  activeSampleId === s.id ? "bg-indigo-600/30 border-indigo-500 text-white" : "bg-slate-950 border-slate-800 text-slate-300 hover:bg-slate-900"
                }`}
              >
                <div className="font-bold text-white">Example {idx + 1}: {s.title}</div>
                <div className="text-slate-400 text-[11px] mt-0.5">{s.description}</div>
              </button>
            ))}
          </div>
        )}

        {/* Mobile Quick-Code Symbol Bar (< md, visible when in editor tab) */}
        {mobileTab === "editor" && (
          <div className="flex md:hidden items-center gap-1 px-2 py-1.5 bg-slate-900/90 border-b border-slate-800/80 overflow-x-auto shrink-0 scrollbar-none select-none">
            {MOBILE_SYMBOLS.map((sym) => (
              <button
                key={sym.label}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertSymbol(sym.insert);
                }}
                className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 active:bg-indigo-600 text-slate-200 active:text-white font-mono text-xs font-semibold shrink-0 border border-slate-700/80 transition-colors"
              >
                {sym.label}
              </button>
            ))}
          </div>
        )}

        {/* Editor Canvas */}
        <div
          ref={containerRef}
          className={`relative flex-1 min-h-[340px] sm:min-h-[380px] w-full bg-[#1e1e1e] overflow-hidden ${
            mobileTab === "editor" ? "flex" : "hidden md:flex"
          }`}
        >
          {editorMode === "monaco" ? (
            <>
              <div className="absolute inset-0">
                <MonacoEditor
                  height="100%"
                  width="100%"
                  language={languageConfig.monacoLanguage}
                  theme="vs-dark"
                  value={code}
                  onChange={(val) => setCode(val || "")}
                  onMount={handleEditorDidMount}
                  options={{
                    minimap: { enabled: false },
                    fontSize: 13,
                    fontFamily: "JetBrains Mono, Menlo, Monaco, 'Courier New', monospace",
                    lineNumbers: "on",
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 4,
                    wordWrap: "on",
                    readOnly: false,
                    formatOnPaste: true,
                  }}
                />
              </div>

              {!monacoLoaded && (
                <div className="absolute inset-0 flex flex-col bg-slate-950 font-mono text-sm">
                  <div className="flex-1 flex overflow-hidden">
                    <div className="w-10 bg-slate-900 border-r border-slate-800 text-right pr-2 pt-3 text-slate-600 select-none text-xs leading-6">
                      {Array.from({ length: Math.max(lineCount, 15) }).map((_, i) => (
                        <div key={i}>{i + 1}</div>
                      ))}
                    </div>
                    <textarea
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder="Write code here..."
                      className="flex-1 bg-transparent text-slate-100 p-3 outline-none resize-none font-mono text-xs leading-6 selection:bg-indigo-600/40"
                      spellCheck={false}
                    />
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex h-full w-full bg-slate-950 font-mono">
              <div className="w-10 bg-slate-900 border-r border-slate-800 text-right pr-2 pt-3 text-slate-600 select-none text-xs leading-6">
                {Array.from({ length: Math.max(lineCount, 15) }).map((_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <textarea
                ref={textareaRef}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                className="flex-1 bg-transparent text-slate-100 p-3 outline-none resize-none font-mono text-xs leading-6 selection:bg-indigo-600/40"
                spellCheck={false}
              />
            </div>
          )}
        </div>

        {/* Output Console (Mobile: mobileTab === 'output'; Desktop: always visible at bottom) */}
        <div
          className={`${
            mobileTab === "output"
              ? "flex flex-1 min-h-[300px] bg-slate-950 flex-col"
              : "hidden md:flex md:h-48 bg-slate-950 border-t border-slate-800 flex-col shrink-0"
          }`}
        >
          <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/80 border-b border-slate-800 text-[11px] text-slate-400 shrink-0">
            <div className="flex items-center gap-2">
              <Terminal className="w-3.5 h-3.5 text-indigo-400" />
              <span className="font-semibold text-slate-200">Execution Output</span>
            </div>

            <div className="flex items-center gap-3">
              {outputResult && (
                <>
                  <span className="flex items-center gap-1 text-slate-400">
                    <Clock className="w-3 h-3" />
                    {outputResult.executionTimeMs}ms
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      outputResult.exitCode === 0
                        ? "bg-emerald-950 text-emerald-400 border border-emerald-800/60"
                        : "bg-rose-950 text-rose-400 border border-rose-800/60"
                    }`}
                  >
                    Exit {outputResult.exitCode}
                  </span>
                </>
              )}
              <button
                onClick={() => setOutputResult(null)}
                className="text-slate-500 hover:text-slate-300 text-[10px]"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="flex-1 p-3 overflow-y-auto font-mono text-xs text-slate-200">
            {!outputResult && !isRunning && (
              <div className="text-slate-500 italic">
                Click &quot;Run (Ctrl+Enter)&quot; to compile and execute your {languageConfig.name} program in the isolated sandbox.
              </div>
            )}

            {isRunning && (
              <div className="text-indigo-400 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-indigo-400 animate-ping" />
                Compiling {languageConfig.name} and executing in sandbox...
              </div>
            )}

            {outputResult && (
              <div className="space-y-2">
                {outputResult.stdout && (
                  <pre className="whitespace-pre-wrap text-emerald-300 font-mono">{outputResult.stdout}</pre>
                )}
                {outputResult.stderr && (
                  <pre className="whitespace-pre-wrap text-rose-400 font-mono">{outputResult.stderr}</pre>
                )}
              </div>
            )}
          </div>

          {/* Mobile Back to Editor button */}
          {mobileTab === "output" && (
            <div className="md:hidden p-2.5 bg-slate-900 border-t border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setMobileTab("editor")}
                className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5 rotate-180" />
                <span>Back to Code Editor</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Guest Notice or Rate Limit Callout */}
      {rateLimitNotice && (
        <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{rateLimitNotice}</span>
          </div>
          <Link
            href="/signup"
            onClick={() => {
              trackCompilerEvent("compiler_signup_started", {
                language: languageConfig.id,
                source_page: "rate_limit_callout",
              });
            }}
            className="px-3.5 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs whitespace-nowrap hover:bg-amber-400 transition"
          >
            Create Free Account
          </Link>
        </div>
      )}

      {/* Educational & SEO Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pt-4">
        {/* Left Column (2 Cols): Getting Started, Examples, Common Errors */}
        <div className="lg:col-span-2 space-y-10">
          {/* Section: Getting Started */}
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-400" />
              <span>How to Use the Online {languageConfig.name} Compiler</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {languageConfig.gettingStartedSteps.map((step) => (
                <div
                  key={step.step}
                  className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-indigo-600/30 text-indigo-400 border border-indigo-500/40 flex items-center justify-center font-mono font-bold text-[11px]">
                      {step.step}
                    </span>
                    <h3 className="text-xs font-bold text-white">{step.title}</h3>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed pl-7">{step.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Section: Language-Specific Code Samples */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Code2 className="w-5 h-5 text-emerald-400" />
                <span>{languageConfig.name} Code Examples &amp; Algorithms</span>
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Each example is verified to run in our production {languageConfig.runtimeVersion} runtime. Click &quot;Load in Editor&quot; to test and modify any example above.
            </p>

            <div className="space-y-4">
              {languageConfig.samples.map((sample) => (
                <div
                  key={sample.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">{sample.title}</h3>
                      <p className="text-xs text-slate-400 mt-0.5">{sample.description}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {sample.timeComplexity && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300 border border-slate-700">
                          Time: {sample.timeComplexity}
                        </span>
                      )}
                      <button
                        onClick={() => {
                          handleSelectSample(sample.id);
                          window.scrollTo({ top: 120, behavior: "smooth" });
                        }}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-600/20 text-indigo-300 hover:bg-indigo-600/40 border border-indigo-500/30 transition flex items-center gap-1"
                      >
                        <span>Load in Editor</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800/80 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-48">
                    {sample.code}
                  </pre>
                </div>
              ))}
            </div>
          </section>

          {/* Section: Common Mistakes & Troubleshooting */}
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-white flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-rose-400" />
              <span>Common {languageConfig.name} Beginner Mistakes &amp; Fixes</span>
            </h2>

            <div className="space-y-3">
              {languageConfig.commonMistakes.map((m, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 space-y-2 text-xs"
                >
                  <div className="font-bold text-rose-300 flex items-center gap-2">
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{m.mistake}</span>
                  </div>
                  <p className="text-slate-400 leading-relaxed">{m.explanation}</p>
                  <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/30 text-emerald-300 text-[11px] flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span><strong>Fix:</strong> {m.fix}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column (1 Col): Runtime Specs, Interview Tips, Cross-Links */}
        <div className="space-y-6">
          {/* Runtime Specifications Card */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Info className="w-4 h-4 text-indigo-400" />
              <span>Environment Specifications</span>
            </h3>

            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">Language</dt>
                <dd className="font-medium text-white">{languageConfig.name}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">Compiler / Engine</dt>
                <dd className="font-medium text-white">{languageConfig.runtimeVersion}</dd>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">Standard Input</dt>
                <dd className="font-medium text-emerald-400">Supported (stdin)</dd>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">Isolation Layer</dt>
                <dd className="font-medium text-white">Dockerized Sandbox</dd>
              </div>
              <div className="flex justify-between border-b border-slate-800 pb-2">
                <dt className="text-slate-400">Execution Timeout</dt>
                <dd className="font-medium text-white">8s to 25s max</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-400">Guest Access</dt>
                <dd className="font-medium text-emerald-400">Allowed (Rate limited)</dd>
              </div>
            </dl>
          </div>

          {/* AI Interview Bridge CTA Card */}
          <div className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-950/40 to-purple-950/20 p-5 space-y-3.5 shadow-xl">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Ready to Defend Your Code?</h3>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Coding is only 50% of a real technical round. Can you defend your Big-O complexity, explain memory trade-offs, and handle follow-up curveballs out loud?
              </p>
            </div>
            <Link
              href="/ai-interview"
              onClick={() => {
                trackCompilerEvent("ai_interview_started_from_compiler", {
                  language: languageConfig.id,
                  source_page: "compiler_sidebar_cta",
                });
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-500 text-white shadow-lg shadow-indigo-900/40 transition"
            >
              <span>Launch AI Technical Mock</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Interview Question Cluster Link */}
          {languageConfig.relatedInterviewGuideUrl && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5 space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                Recommended Reading
              </div>
              <h4 className="text-sm font-bold text-white">
                {languageConfig.relatedInterviewGuideTitle || `${languageConfig.name} Interview Questions`}
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Curated technical questions, code walkthroughs, edge cases, and follow-ups asked in top Indian tech companies and global MNCs.
              </p>
              <Link
                href={languageConfig.relatedInterviewGuideUrl}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:text-indigo-300 transition"
              >
                <span>Read Interview Guide</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          )}

          {/* Other Online Compilers List */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Other Online Compilers
            </h4>
            <ul className="space-y-2 text-xs">
              {Object.values(COMPILER_LANGUAGES)
                .filter((lang) => lang.id !== languageConfig.id)
                .map((lang) => (
                  <li key={lang.id}>
                    <Link
                      href={lang.route}
                      className="flex items-center justify-between text-slate-300 hover:text-white hover:bg-slate-800/60 p-2 rounded-lg transition"
                    >
                      <span className="font-medium">Online {lang.name} Compiler</span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
