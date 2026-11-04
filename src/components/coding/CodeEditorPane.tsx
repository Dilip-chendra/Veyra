"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  Play,
  RotateCcw,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  Terminal,
  Loader2,
  Code2,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Trash2,
  Copy,
  Check,
} from "lucide-react";
import { CodeRunResult } from "@/types";

// Monaco dynamically loaded with SSR disabled
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => null,
});

interface CodeEditorPaneProps {
  onCodeExecuted?: (code: string, language: string, result: CodeRunResult) => void;
  onRequestCodeReview?: (code: string, language: string) => void;
  className?: string;
}

const STARTER_CODE: Record<string, string> = {
  python: `def two_sum(nums, target):
    """
    Given an array of integers nums and an integer target,
    return indices of the two numbers such that they add up to target.
    
    Time Complexity target: O(N)
    Space Complexity target: O(N)
    """
    # TODO: Implement your solution here
    pass

# Test execution
print("Test 1:", two_sum([2, 7, 11, 15], 9))  # Expected: [0, 1]
print("Test 2:", two_sum([3, 2, 4], 6))        # Expected: [1, 2]
`,
  javascript: `/**
 * Given an array of integers nums and an integer target,
 * return indices of the two numbers such that they add up to target.
 *
 * @param {number[]} nums
 * @param {number} target
 * @return {number[]}
 */
function twoSum(nums, target) {
  // TODO: Implement your solution here
  return [];
}

console.log("Test 1:", twoSum([2, 7, 11, 15], 9));  // Expected: [0, 1]
console.log("Test 2:", twoSum([3, 2, 4], 6));        // Expected: [1, 2]
`,
  typescript: `/**
 * Given an array of integers nums and an integer target,
 * return indices of the two numbers such that they add up to target.
 */
function twoSum(nums: number[], target: number): number[] {
  // TODO: Implement your solution here
  return [];
}

console.log("Test 1:", twoSum([2, 7, 11, 15], 9));  // Expected: [0, 1]
console.log("Test 2:", twoSum([3, 2, 4], 6));        // Expected: [1, 2]
`,
  go: `package main

import "fmt"

func twoSum(nums []int, target int) []int {
    // TODO: Implement your solution here
    return nil
}

func main() {
    fmt.Println("Test 1:", twoSum([]int{2, 7, 11, 15}, 9))  // Expected: [0 1]
}
`,
};

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({
  onCodeExecuted,
  onRequestCodeReview,
  className = "",
}) => {
  const [language, setLanguage] = useState<string>("python");
  const [code, setCode] = useState<string>(STARTER_CODE.python);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [outputResult, setOutputResult] = useState<CodeRunResult | null>(null);
  const [monacoLoaded, setMonacoLoaded] = useState<boolean>(false);
  const [editorMode, setEditorMode] = useState<"monaco" | "text">("monaco");
  const [outputMode, setOutputMode] = useState<"collapsed" | "normal" | "expanded">("normal");
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const editorRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleCopyOutput = useCallback(() => {
    if (!outputResult) return;
    const text = [outputResult.stdout, outputResult.stderr].filter(Boolean).join("\n");
    if (text && typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  }, [outputResult]);

  // ResizeObserver to ensure Monaco always updates its layout to match container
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

  const handleLanguageChange = (newLang: string) => {
    setLanguage(newLang);
    setCode(STARTER_CODE[newLang] || "// Write your solution here\n");
    setOutputResult(null);
  };

  const handleRunCode = async () => {
    if (!code.trim()) return;
    setIsRunning(true);
    setOutputResult(null);
    if (outputMode === "collapsed") {
      setOutputMode("normal");
    }
    try {
      const res = await fetch("/api/code/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language,
          code,
          stdin: "",
          testCases: [
            { name: "Sample Target 9", input: "[2, 7, 11, 15], 9", expected: "[0, 1]" },
            { name: "Sample Target 6", input: "[3, 2, 4], 6", expected: "[1, 2]" },
          ],
        }),
      });

      const data: CodeRunResult = await res.json();
      setOutputResult(data);
      if (onCodeExecuted) {
        onCodeExecuted(code, language, data);
      }
    } catch {
      setOutputResult({
        stdout: "",
        stderr: "Failed to connect to execution sandbox. Please verify connection and retry.",
        exitCode: 1,
        executionTimeMs: 0,
      });
    } finally {
      setIsRunning(false);
    }
  };

  const handleReviewCode = () => {
    if (onRequestCodeReview) {
      onRequestCodeReview(code, language);
    }
  };

  const handleEditorDidMount = useCallback((editor: any) => {
    editorRef.current = editor;
    setMonacoLoaded(true);
    const update = () => {
      if (containerRef.current) {
        const { width, height } = containerRef.current.getBoundingClientRect();
        if (height > 50) {
          editor.layout({ width, height });
        } else {
          editor.layout();
        }
      }
    };
    update();
    setTimeout(update, 50);
    setTimeout(update, 200);
    setTimeout(update, 600);
  }, []);

  // Handle Tab key in fallback textarea for natural code indentation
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
    }
  };

  const monacoLang =
    language === "python" ? "python" :
    language === "typescript" ? "typescript" :
    language === "go" ? "go" :
    "javascript";

  const lineCount = code.split("\n").length;

  return (
    <div className={`flex flex-col h-full w-full min-h-0 bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl relative ${className}`}>
      {/* Top Bar: Language Picker & Actions */}
      <div className="flex flex-wrap items-center justify-between px-3 sm:px-4 py-2 bg-slate-900 border-b border-slate-800 text-xs shrink-0 gap-2">
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="font-semibold text-slate-300">Language:</span>
          <select
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer"
          >
            <option value="python">Python 3.10</option>
            <option value="javascript">JavaScript (Node 18)</option>
            <option value="typescript">TypeScript 5.0</option>
            <option value="go">Go 1.16</option>
          </select>

          {/* Toggle between Monaco Pro and Fast Text mode */}
          <button
            onClick={() => setEditorMode(m => m === "monaco" ? "text" : "monaco")}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] border border-slate-700 transition-colors"
            title="Switch editor mode"
          >
            <SlidersHorizontal className="w-3 h-3 text-indigo-400" />
            <span>{editorMode === "monaco" ? "Monaco Mode" : "Fast Editor"}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={() => { setCode(STARTER_CODE[language] || ""); setOutputResult(null); }}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
            title="Reset to starter problem"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            onClick={handleRunCode}
            disabled={isRunning || !code.trim()}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-lg transition-colors disabled:opacity-50 cursor-pointer shadow-sm shadow-emerald-600/20"
          >
            {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isRunning ? "Running..." : "Run Code"}</span>
          </button>

          <button
            onClick={handleReviewCode}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg transition-colors cursor-pointer shadow-sm shadow-indigo-600/20"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Submit for Review</span>
          </button>
        </div>
      </div>

      {/* Code Editor Body */}
      <div ref={containerRef} className="relative flex-1 min-h-[160px] w-full bg-[#1e1e1e] overflow-hidden">
        {editorMode === "monaco" ? (
          <>
            <div className="absolute inset-0">
              <MonacoEditor
                height="100%"
                width="100%"
                language={monacoLang}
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
            {/* If Monaco is still initializing, display interactive fallback until mounted */}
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
          /* Fast Lightweight Monospace Editor */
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

      {/* Output Console / Test Results - Collapsible, Resizable, Independently Scrollable */}
      <div
        className={`bg-slate-900 border-t border-slate-800 flex flex-col shrink-0 transition-all duration-200 ${
          outputMode === "collapsed"
            ? "h-9"
            : outputMode === "expanded"
            ? "h-80 sm:h-96 max-h-[60%]"
            : "h-44 sm:h-52"
        }`}
      >
        <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/80 border-b border-slate-800 text-[11px] text-slate-400 shrink-0 select-none">
          {/* Left: Title & Status */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setOutputMode(m => m === "collapsed" ? "normal" : "collapsed")}
              className="flex items-center gap-1.5 hover:text-slate-200 cursor-pointer font-semibold"
              title={outputMode === "collapsed" ? "Expand output console" : "Collapse output console"}
            >
              <Terminal className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span className="text-slate-200">Execution Output</span>
              {outputMode === "collapsed" ? (
                <ChevronUp className="w-3 h-3 text-slate-400" />
              ) : (
                <ChevronDown className="w-3 h-3 text-slate-400" />
              )}
            </button>

            {outputResult && (
              <div className="flex items-center gap-2">
                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${outputResult.exitCode === 0 ? "bg-emerald-950 text-emerald-400 border border-emerald-800/60" : "bg-rose-950 text-rose-400 border border-rose-800/60"}`}>
                  {outputResult.exitCode === 0 ? "Passed (Exit 0)" : `Exit ${outputResult.exitCode}`}
                </span>
                <span className="hidden sm:flex items-center gap-1 text-slate-400 text-[10px]">
                  <Clock className="w-3 h-3" />
                  {outputResult.executionTimeMs}ms
                </span>
              </div>
            )}
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5">
            {outputResult && (
              <>
                <button
                  type="button"
                  onClick={handleCopyOutput}
                  className="px-2 py-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors cursor-pointer"
                  title="Copy console output"
                >
                  {isCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span className="hidden sm:inline">{isCopied ? "Copied" : "Copy"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOutputResult(null)}
                  className="px-2 py-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-rose-300 flex items-center gap-1 transition-colors cursor-pointer"
                  title="Clear output"
                >
                  <Trash2 className="w-3 h-3" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              </>
            )}

            {outputMode !== "collapsed" && (
              <button
                type="button"
                onClick={() => setOutputMode(m => m === "expanded" ? "normal" : "expanded")}
                className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                title={outputMode === "expanded" ? "Restore normal height" : "Expand console"}
              >
                {outputMode === "expanded" ? (
                  <Minimize2 className="w-3 h-3" />
                ) : (
                  <Maximize2 className="w-3 h-3" />
                )}
              </button>
            )}
          </div>
        </div>

        {outputMode !== "collapsed" && (
          <div className="flex-1 min-h-0 p-3 overflow-y-auto font-mono text-xs text-slate-300 space-y-2">
            {!outputResult && !isRunning && (
              <div className="text-slate-500 italic">Click &quot;Run Code&quot; to execute your solution in the live Piston sandbox.</div>
            )}

            {isRunning && (
              <div className="text-indigo-400 flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Compiling and executing in isolated sandbox...</span>
              </div>
            )}

            {outputResult && (
              <>
                {outputResult.stdout && (
                  <div className="whitespace-pre-wrap text-emerald-300 font-mono">{outputResult.stdout}</div>
                )}
                {outputResult.stderr && (
                  <div className="text-rose-400 whitespace-pre-wrap font-mono">{outputResult.stderr}</div>
                )}
                {outputResult.testResults && outputResult.testResults.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 space-y-1">
                    <div className="text-[11px] font-bold text-slate-400">TEST CASES:</div>
                    {outputResult.testResults.map((tc, idx) => (
                      <div key={idx} className="flex items-center justify-between text-[11px] bg-slate-950 px-2 py-1 rounded border border-slate-800/80">
                        <div className="flex items-center gap-1.5">
                          {tc.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                          )}
                          <span>{tc.testName}</span>
                        </div>
                        <span className="text-slate-400 font-mono">Expected: {tc.expected}</span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
