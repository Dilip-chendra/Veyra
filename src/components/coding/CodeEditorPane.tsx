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
  Copy,
  Check,
  ArrowLeft,
  Sparkles,
  ShieldAlert,
  Lock,
} from "lucide-react";
import {
  CodeRunResult,
  PastePolicyMode,
  IntegrityAuditEvent,
  CodeEvolutionSnapshot,
} from "@/types";
import type { CodingProblemSpec, SavedCodeDraft } from "@/lib/services/interviewRoundService";

// Monaco dynamically loaded with SSR disabled
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => null,
});

export interface CodeContextUpdatePayload {
  problemId?: string;
  problemTitle?: string;
  language: string;
  code: string;
  action: "init" | "edit" | "run" | "submit" | "reset";
  exitCode?: number;
  passedCount?: number;
  totalCount?: number;
  stderr?: string;
  stdout?: string;
  executionTimeMs?: number;
  timedOut?: boolean;
  visibleTestResults?: Array<{ name: string; passed: boolean; actual?: string; expected?: string; error?: string }>;
  hiddenTestsSummary?: { total: number; passed: number; failed: number; allPassed: boolean };
}

interface CodeEditorPaneProps {
  onCodeExecuted?: (code: string, language: string, result: CodeRunResult, problemId?: string) => void;
  onRequestCodeReview?: (code: string, language: string, result?: CodeRunResult | null) => void;
  onDraftChange?: (code: string, language: string, problemId?: string) => void;
  onCodeContextUpdate?: (ctx: CodeContextUpdatePayload) => void;
  onRequestNewProblem?: () => void;
  isGenerating?: boolean;
  generationError?: string | null;
  problem?: CodingProblemSpec | null;
  savedDraft?: SavedCodeDraft | null;
  className?: string;
  pastePolicy?: PastePolicyMode;
  assessmentId?: string;
  candidateId?: string;
  onIntegrityEvent?: (event: Partial<IntegrityAuditEvent>) => void;
  onEvolutionSnapshot?: (snapshot: CodeEvolutionSnapshot) => void;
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
  java: `import java.util.*;

public class Main {
    public static int[] solve(int[] nums, int target) {
        // TODO: Implement your solution here
        return new int[0];
    }

    public static void main(String[] args) {
        System.out.println(Arrays.toString(solve(new int[]{2, 7, 11, 15}, 9)));
    }
}
`,
  cpp: `#include <iostream>
#include <vector>

using namespace std;

vector<int> solve(const vector<int>& nums, int target) {
    // TODO: Implement your solution here
    return {};
}

int main() {
    auto res = solve({2, 7, 11, 15}, 9);
    for (int x : res) cout << x << " ";
    cout << endl;
    return 0;
}
`,
  c: `#include <stdio.h>

int main(void) {
    // TODO: Implement your C solution here
    printf("Ready\\n");
    return 0;
}
`,
  rust: `fn solve(nums: &[i32], target: i32) -> Vec<usize> {
    // TODO: Implement your Rust solution here
    let _ = (nums, target);
    vec![]
}

fn main() {
    println!("{:?}", solve(&[2, 7, 11, 15], 9));
}
`,
  sql: `-- Write standard SQLite / PostgreSQL compatible query
SELECT 1 AS status;
`,
};

const MOBILE_SYMBOLS = [
  { label: "Tab", insert: "    " },
  { label: "def", insert: "def " },
  { label: "return", insert: "return " },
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

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({
  onCodeExecuted,
  onRequestCodeReview,
  onDraftChange,
  onCodeContextUpdate,
  onRequestNewProblem,
  isGenerating = false,
  generationError = null,
  problem = null,
  savedDraft = null,
  className = "",
  pastePolicy = "SUPERVISED",
  assessmentId,
  candidateId,
  onIntegrityEvent,
  onEvolutionSnapshot,
}) => {
  const resolveStarter = useCallback(
    (lang: string, prob: CodingProblemSpec | null): string => {
      if (prob?.starterCode && prob.starterCode[lang as keyof typeof prob.starterCode]) {
        return prob.starterCode[lang as keyof typeof prob.starterCode];
      }
      if (prob && !STARTER_CODE[lang]?.includes(prob.title)) {
        const commentPrefix = lang === "python" ? "#" : lang === "sql" ? "--" : "//";
        const base = STARTER_CODE[lang] || `${commentPrefix} Write your solution here\n`;
        return `${commentPrefix} Problem: ${prob.title}\n${base}`;
      }
      return STARTER_CODE[lang] || "// Write your solution here\n";
    },
    []
  );

  const initialLang = savedDraft?.language || "python";
  const [language, setLanguage] = useState<string>(initialLang);
  const [code, setCode] = useState<string>(() =>
    savedDraft?.code ? savedDraft.code : resolveStarter(initialLang, problem)
  );
  const [isProblemCollapsed, setIsProblemCollapsed] = useState<boolean>(false);
  const activeProblemIdRef = useRef<string | null>(problem?.id || null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [outputResult, setOutputResult] = useState<CodeRunResult | null>(null);
  const [monacoLoaded, setMonacoLoaded] = useState<boolean>(false);
  const [editorMode, setEditorMode] = useState<"monaco" | "text">("monaco");
  const [outputMode, setOutputMode] = useState<"collapsed" | "normal" | "expanded">("normal");
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [mobileTab, setMobileTab] = useState<"editor" | "output">("editor");
  const [pasteAlertMessage, setPasteAlertMessage] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState<boolean>(false);
  const [submittedNotice, setSubmittedNotice] = useState<boolean>(false);

  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const pasteAlertTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastCodeLengthRef = useRef<number>(STARTER_CODE.python.length);
  const lastCodeTimeRef = useRef<number>(Date.now());
  const startTimeRef = useRef<number>(Date.now());
  const hasUserEditedRef = useRef<boolean>(false);

  const triggerPasteAlert = useCallback((msg: string) => {
    setPasteAlertMessage(msg);
    if (pasteAlertTimerRef.current) clearTimeout(pasteAlertTimerRef.current);
    pasteAlertTimerRef.current = setTimeout(() => {
      setPasteAlertMessage(null);
    }, 4500);
  }, []);

  const handleCopyOutput = useCallback(() => {
    if (!outputResult) return;
    const text = [outputResult.stdout, outputResult.stderr].filter(Boolean).join("\n");
    if (text && typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  }, [outputResult]);

  // Code change and evolution snapshot handler
  const handleCodeChange = useCallback(
    (newCode: string, sourceHint: "typing" | "symbol_bar" | "paste_logged" = "typing") => {
      const now = Date.now();
      const elapsedMs = Math.max(1, now - lastCodeTimeRef.current);
      const delta = newCode.length - lastCodeLengthRef.current;

      // Detect rapid large insertions (>80 chars in <300ms)
      if (delta > 80 && elapsedMs < 300 && sourceHint === "typing") {
        onIntegrityEvent?.({
          eventType: "LARGE_CODE_INSERTION",
          severity: "MEDIUM",
          context: `Rapid code insertion: +${delta} characters in ${elapsedMs}ms`,
          details: { deltaLength: delta, elapsedMs, sourceHint },
        });
      }

      hasUserEditedRef.current = true;
      lastCodeLengthRef.current = newCode.length;
      lastCodeTimeRef.current = now;
      setCode(newCode);
      setSubmittedNotice(false);
      onDraftChange?.(newCode, language, problem?.id);
      onCodeContextUpdate?.({
        problemId: problem?.id,
        problemTitle: problem?.title,
        language,
        code: newCode,
        action: "edit",
      });

      onEvolutionSnapshot?.({
        id: `snap_${now}`,
        timestamp: now,
        codeLength: newCode.length,
        lineCount: newCode ? newCode.split("\n").length : 0,
        deltaCharacters: delta,
        source: sourceHint,
        timeSinceStartSeconds: Math.round((now - startTimeRef.current) / 1000),
      });
    },
    [onIntegrityEvent, onEvolutionSnapshot, onDraftChange, onCodeContextUpdate, language, problem?.id, problem?.title]
  );

  // Synchronize editor ONLY when active problem ID changes (never reset on language selection)
  const languageRef = useRef<string>(language);
  languageRef.current = language;
  useEffect(() => {
    const nextPid = problem?.id || null;
    if (nextPid !== activeProblemIdRef.current) {
      activeProblemIdRef.current = nextPid;
      hasUserEditedRef.current = false;
      const targetLang = savedDraft?.language || languageRef.current;
      if (savedDraft?.code) {
        setLanguage(targetLang);
        setCode(savedDraft.code);
        lastCodeLengthRef.current = savedDraft.code.length;
        onCodeContextUpdate?.({
          problemId: problem?.id,
          problemTitle: problem?.title,
          language: targetLang,
          code: savedDraft.code,
          action: "init",
        });
      } else {
        const nextStarter = resolveStarter(targetLang, problem);
        setCode(nextStarter);
        lastCodeLengthRef.current = nextStarter.length;
        if (nextStarter) {
          onCodeContextUpdate?.({
            problemId: problem?.id,
            problemTitle: problem?.title,
            language: targetLang,
            code: nextStarter,
            action: "init",
          });
        }
      }
      setOutputResult(null);
      setConfirmingReset(false);
      setSubmittedNotice(false);
      setIsProblemCollapsed(false);
    } else if (!hasUserEditedRef.current && savedDraft?.code) {
      const targetLang = savedDraft.language || languageRef.current;
      setLanguage(targetLang);
      setCode(savedDraft.code);
      lastCodeLengthRef.current = savedDraft.code.length;
    }
  }, [problem, savedDraft, resolveStarter]);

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

  // Capture-phase DOM paste and drop listener on the container element
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleDomPaste = (e: ClipboardEvent) => {
      const pastedText = e.clipboardData?.getData("text") || "";
      const charCount = pastedText.length;
      const lineCount = pastedText ? pastedText.split("\n").length : 0;

      if (pastePolicy === "STRICT") {
        e.preventDefault();
        e.stopPropagation();
        triggerPasteAlert(
          "Paste blocked under Strict Assessment Policy (High-Assurance Examination Mode). Solutions must be authored directly."
        );
        onIntegrityEvent?.({
          eventType: "MONACO_PASTE_BLOCKED",
          severity: "HIGH",
          context: `Container DOM paste blocked: ${charCount} chars, ${lineCount} lines`,
          details: { charCount, lineCount },
        });
      } else if (pastePolicy === "SUPERVISED") {
        triggerPasteAlert(`Code paste recorded: ${charCount} chars, ${lineCount} lines.`);
        onIntegrityEvent?.({
          eventType: "MONACO_PASTE_LOGGED",
          severity: charCount > 150 ? "MEDIUM" : "LOW",
          context: `Container DOM paste recorded: ${charCount} chars, ${lineCount} lines`,
          details: { charCount, lineCount },
        });
        if (charCount > 150) {
          onIntegrityEvent?.({
            eventType: "LARGE_CODE_INSERTION",
            severity: "MEDIUM",
            context: `Large code insertion detected: ${charCount} characters added`,
            details: { charCount, lineCount },
          });
        }
      }
    };

    const handleDomDrop = (e: DragEvent) => {
      if (pastePolicy === "STRICT") {
        e.preventDefault();
        e.stopPropagation();
        triggerPasteAlert("Drag-and-drop insertion blocked under Strict Assessment Policy.");
        onIntegrityEvent?.({
          eventType: "MONACO_PASTE_BLOCKED",
          severity: "HIGH",
          context: "Drag-and-drop code insertion blocked",
        });
      }
    };

    el.addEventListener("paste", handleDomPaste, true);
    el.addEventListener("drop", handleDomDrop, true);

    return () => {
      el.removeEventListener("paste", handleDomPaste, true);
      el.removeEventListener("drop", handleDomDrop, true);
    };
  }, [pastePolicy, triggerPasteAlert, onIntegrityEvent]);

  const handleLanguageChange = (newLang: string) => {
    hasUserEditedRef.current = true;
    setLanguage(newLang);
    const newStarter = resolveStarter(newLang, problem);
    setCode(newStarter);
    lastCodeLengthRef.current = newStarter.length;
    onDraftChange?.(newStarter, newLang, problem?.id);
    setOutputResult(null);
  };

  const executeSolution = async (actionKind: "run" | "submit"): Promise<CodeRunResult | null> => {
    if (!code.trim()) return null;
    setIsRunning(true);
    setOutputResult(null);
    if (outputMode === "collapsed") {
      setOutputMode("normal");
    }
    const activeTests = problem
      ? problem.testCases || []
      : [
          { name: "Sample Target 9", input: "[2, 7, 11, 15], 9", expected: "[0, 1]" },
          { name: "Sample Target 6", input: "[3, 2, 4], 6", expected: "[1, 2]" },
        ];
    try {
      const res = await fetch("/api/code/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          interviewId: assessmentId,
          problemId: problem?.id,
          verifyHiddenTests: Boolean(assessmentId && problem?.id),
          language,
          code,
          stdin: "",
          testCases: activeTests,
        }),
      });

      const data: CodeRunResult = await res.json();
      setOutputResult(data);
      // On mobile viewports, automatically show output tab when run completes
      if (typeof window !== "undefined" && window.innerWidth < 768) {
        setMobileTab("output");
      }
      const passedCount = Array.isArray(data.testResults)
        ? data.testResults.filter((t) => t.passed).length
        : undefined;
      const totalCount = Array.isArray(data.testResults) ? data.testResults.length : undefined;
      onCodeContextUpdate?.({
        problemId: problem?.id,
        problemTitle: problem?.title,
        language,
        code,
        action: actionKind,
        exitCode: data.exitCode,
        passedCount,
        totalCount,
        stderr: data.stderr,
        stdout: data.stdout,
        executionTimeMs: data.executionTimeMs,
        timedOut: Boolean((data as any).timedOut),
        visibleTestResults: Array.isArray(data.testResults)
          ? data.testResults
              .filter((t: any) => !t?.isHidden)
              .slice(0, 8)
              .map((t: any) => ({
                name: String(t?.testName || t?.name || "Test"),
                passed: Boolean(t?.passed),
                actual: t?.actual !== undefined ? String(t.actual) : undefined,
                expected: t?.expected !== undefined ? String(t.expected) : undefined,
                error: t?.error !== undefined ? String(t.error) : undefined,
              }))
          : undefined,
        hiddenTestsSummary: (data as any).hiddenTestsSummary,
      });
      if (onCodeExecuted) {
        onCodeExecuted(code, language, data, problem?.id);
      }
      return data;
    } catch {
      const failResult: CodeRunResult = {
        stdout: "",
        stderr: "Failed to connect to execution sandbox. Please verify connection and retry.",
        exitCode: 1,
        executionTimeMs: 0,
      };
      setOutputResult(failResult);
      if (typeof window !== "undefined" && window.innerWidth < 768) {
        setMobileTab("output");
      }
      return failResult;
    } finally {
      setIsRunning(false);
    }
  };

  const handleRunCode = () => executeSolution("run");

  const handleSubmitAndReviewCode = async () => {
    const latestRes = await executeSolution("submit");
    setSubmittedNotice(true);
    if (onRequestCodeReview) {
      onRequestCodeReview(code, language, latestRes || outputResult);
    }
  };

  const handleEditorDidMount = useCallback(
    (editor: any, monaco: any) => {
      editorRef.current = editor;
      monacoRef.current = monaco;
      setMonacoLoaded(true);

      // Keyboard shortcut paste interception
      editor.onKeyDown((e: any) => {
        const isPasteShortcut =
          ((e.ctrlKey || e.metaKey) && (e.code === "KeyV" || e.keyCode === 52)) ||
          (e.shiftKey && (e.code === "Insert" || e.keyCode === 19));

        if (isPasteShortcut) {
          if (pastePolicy === "STRICT") {
            e.preventDefault();
            e.stopPropagation();
            triggerPasteAlert(
              "Paste blocked under Strict Assessment Policy (High-Assurance Mode). Solutions must be authored directly."
            );
            onIntegrityEvent?.({
              eventType: "MONACO_PASTE_BLOCKED",
              severity: "HIGH",
              context: "Monaco keyboard paste shortcut blocked in STRICT mode",
              details: { shortcut: e.code || "Ctrl+V" },
            });
          } else if (pastePolicy === "SUPERVISED") {
            triggerPasteAlert("Notice: External code paste recorded for technical review.");
            onIntegrityEvent?.({
              eventType: "MONACO_PASTE_LOGGED",
              severity: "LOW",
              context: "Monaco keyboard paste executed under supervision",
            });
          }
        }
      });

      // Native Monaco paste event listener
      editor.onDidPaste((e: any) => {
        const range = e.range;
        const pastedLines = range ? range.endLineNumber - range.startLineNumber + 1 : 1;
        if (pastePolicy === "STRICT") {
          onIntegrityEvent?.({
            eventType: "MONACO_PASTE_BLOCKED",
            severity: "HIGH",
            context: `Monaco paste event observed: ${pastedLines} lines`,
            details: { pastedLines },
          });
        } else {
          onIntegrityEvent?.({
            eventType: "MONACO_PASTE_LOGGED",
            severity: pastedLines > 10 ? "MEDIUM" : "LOW",
            context: `Monaco code pasted: ${pastedLines} lines`,
            details: { pastedLines },
          });
        }
      });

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
    },
    [pastePolicy, triggerPasteAlert, onIntegrityEvent]
  );

  // Quick Symbol Insertion (One-touch coding for mobile students)
  const insertSymbol = (sym: string) => {
    if (editorMode === "monaco" && editorRef.current && monacoRef.current) {
      const editor = editorRef.current;
      const monaco = monacoRef.current;
      const selection = editor.getSelection();
      if (selection) {
        const id = { major: 1, minor: 1 };
        const text = sym;
        const op = {
          identifier: id,
          range: selection,
          text: text,
          forceMoveMarkers: true,
        };
        editor.executeEdits("symbol-bar", [op]);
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
      handleCodeChange(newCode, "symbol_bar");
      const isBracket = ["()", "{}", "[]", '""', "''"].includes(sym);
      const targetPos = isBracket ? start + 1 : start + sym.length;
      setTimeout(() => {
        ta.focus();
        ta.setSelectionRange(targetPos, targetPos);
      }, 0);
    }
  };

  // Handle Tab key in fallback textarea for natural code indentation
  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const newCode = code.substring(0, start) + "    " + code.substring(end);
      handleCodeChange(newCode, "typing");
      setTimeout(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
      }, 0);
    }
  };

  const handleTextareaPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const text = e.clipboardData?.getData("text") || "";
    const charCount = text.length;
    const lines = text ? text.split("\n").length : 0;
    if (pastePolicy === "STRICT") {
      e.preventDefault();
      triggerPasteAlert(
        "Paste blocked under Strict Assessment Policy (High-Assurance Mode). Solutions must be authored directly."
      );
      onIntegrityEvent?.({
        eventType: "MONACO_PASTE_BLOCKED",
        severity: "HIGH",
        context: `Textarea paste blocked: ${charCount} chars, ${lines} lines`,
        details: { charCount, lineCount: lines },
      });
    } else if (pastePolicy === "SUPERVISED") {
      triggerPasteAlert(`Code paste recorded: ${charCount} chars, ${lines} lines`);
      onIntegrityEvent?.({
        eventType: "MONACO_PASTE_LOGGED",
        severity: charCount > 150 ? "MEDIUM" : "LOW",
        context: `Textarea paste recorded: ${charCount} chars, ${lines} lines`,
        details: { charCount, lineCount: lines },
      });
      if (charCount > 150) {
        onIntegrityEvent?.({
          eventType: "LARGE_CODE_INSERTION",
          severity: "MEDIUM",
          context: `Large code insertion detected: ${charCount} characters added`,
          details: { charCount, lineCount: lines },
        });
      }
    }
  };

  const monacoLang =
    language === "python" ? "python" :
    language === "typescript" ? "typescript" :
    language === "go" ? "go" :
    language === "java" ? "java" :
    language === "cpp" || language === "c" ? "cpp" :
    language === "rust" ? "rust" :
    language === "sql" ? "sql" :
    "javascript";

  const publicTests = outputResult?.testResults || [];
  const passedPublicCount = publicTests.filter((t) => t.passed).length;
  const failedPublicCount = publicTests.length - passedPublicCount;
  const isExecutionCleanPass = Boolean(
    outputResult &&
      outputResult.exitCode === 0 &&
      (publicTests.length === 0 || failedPublicCount === 0)
  );

  const lineCount = code.split("\n").length;

  return (
    <div className={`flex flex-col h-full w-full min-h-0 bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl relative ${className}`}>
      {/* Top Bar: Language Picker & Actions */}
      <div className="flex items-center justify-between px-2.5 sm:px-4 py-2 bg-slate-900 border-b border-slate-800 text-xs shrink-0 gap-2">
        <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
          <select
            aria-label="Programming Language"
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="bg-slate-800 text-slate-200 border border-slate-700 rounded-lg px-2 sm:px-2.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 font-medium cursor-pointer max-w-[130px] sm:max-w-none truncate"
          >
            <option value="python">Python 3.10</option>
            <option value="javascript">JavaScript (Node 18)</option>
            <option value="typescript">TypeScript 5.0</option>
            <option value="java">Java 17</option>
            <option value="cpp">C++ (GCC)</option>
            <option value="c">C (GCC)</option>
            <option value="go">Go 1.23</option>
            <option value="rust">Rust</option>
            <option value="sql">SQL (SQLite)</option>
          </select>

          {/* Toggle between Monaco and Fast Text mode */}
          <button
            onClick={() => setEditorMode((m) => (m === "monaco" ? "text" : "monaco"))}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] border border-slate-700 transition-colors"
            title="Switch editor mode"
          >
            <SlidersHorizontal className="w-3 h-3 text-indigo-400" />
            <span>{editorMode === "monaco" ? "Monaco Mode" : "Fast Editor"}</span>
          </button>

          {/* Policy badge */}
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-mono border border-slate-700 bg-slate-800/80">
            {pastePolicy === "STRICT" ? (
              <>
                <Lock className="w-3 h-3 text-rose-400" />
                <span className="text-rose-300 font-semibold">Strict Anti-Paste</span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-3 h-3 text-amber-400" />
                <span className="text-slate-300">Supervised Code</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {confirmingReset ? (
            <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-[10px]">
              <span className="text-rose-200 font-semibold hidden sm:inline">Reset code?</span>
              <button
                type="button"
                onClick={() => {
                  const resetText = resolveStarter(language, problem);
                  setCode(resetText);
                  lastCodeLengthRef.current = resetText.length;
                  onDraftChange?.(resetText, language, problem?.id);
                  onCodeContextUpdate?.({
                    problemId: problem?.id,
                    problemTitle: problem?.title,
                    language,
                    code: resetText,
                    action: "reset",
                  });
      setOutputResult(null);
                  setSubmittedNotice(false);
                  setConfirmingReset(false);
                }}
                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmingReset(false)}
                className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingReset(true)}
              className="p-1.5 sm:px-2.5 sm:py-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer flex items-center"
              title="Reset to starter problem"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline ml-1">Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRunCode}
            disabled={isRunning || !code.trim()}
            className="flex items-center gap-1 sm:gap-1.5 px-3 sm:px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-sm shadow-emerald-600/30 text-xs"
          >
            {isRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>{isRunning ? "Running" : "Run"}</span>
          </button>

          <button
            type="button"
            onClick={handleSubmitAndReviewCode}
            disabled={isRunning || !code.trim()}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-lg transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-sm shadow-indigo-600/30 text-xs"
            title="Submit code, run verification, and notify the interviewer"
          >
            <Send className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">{submittedNotice ? "Submitted" : "Submit"}</span>
          </button>
        </div>
      </div>

      {/* Role-Specific Coding Problem Brief (Statement, Constraints & Examples) */}
      {problem && (
        <div className="bg-slate-900/80 border-b border-slate-800 px-3 sm:px-4 py-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-[10px] font-bold uppercase tracking-wider shrink-0">
                <Sparkles className="w-2.5 h-2.5" />
                {problem.difficulty || "MEDIUM"}
              </span>
              <h4 className="font-bold text-slate-100 truncate text-xs sm:text-sm">
                {problem.title}
              </h4>
              <span className="hidden md:inline text-[10px] text-slate-400 truncate">
                • {problem.focusArea}
              </span>
              {problem.generatedByModel && (
                <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-300 shrink-0">
                  AI · {problem.generatedByModel}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onRequestNewProblem && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={onRequestNewProblem}
                  className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 hover:text-white border border-slate-700 text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isGenerating ? "Generating..." : "New Problem"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsProblemCollapsed((prev) => !prev)}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-semibold cursor-pointer whitespace-nowrap"
              >
                {isProblemCollapsed ? "Show Brief" : "Hide Brief"}
              </button>
            </div>
          </div>

          {generationError && (
            <div className="mt-1.5 px-2.5 py-1 rounded-lg bg-rose-950/70 border border-rose-500/40 text-[11px] text-rose-200">
              {generationError}
            </div>
          )}

          {!isProblemCollapsed && (
            <div className="mt-2 space-y-2 max-h-28 sm:max-h-32 overflow-y-auto pr-1 select-text">
              <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed whitespace-pre-wrap break-words">
                {problem.statement}
              </p>
              {(problem.inputFormat || problem.outputFormat || problem.expectedTimeComplexity || problem.hiddenTestCount) && (
                <div className="flex flex-wrap gap-1.5 text-[10px] text-slate-300">
                  {problem.expectedTimeComplexity && (
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-indigo-300">
                      Target Time: {problem.expectedTimeComplexity}
                    </span>
                  )}
                  {problem.expectedSpaceComplexity && (
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-indigo-300">
                      Space: {problem.expectedSpaceComplexity}
                    </span>
                  )}
                  {typeof problem.hiddenTestCount === "number" && problem.hiddenTestCount > 0 && (
                    <span className="px-2 py-0.5 rounded bg-emerald-950/50 border border-emerald-500/30 font-mono text-emerald-300">
                      +{problem.hiddenTestCount} server hidden tests
                    </span>
                  )}
                  {problem.inputFormat && (
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300 break-words">
                      In: {problem.inputFormat}
                    </span>
                  )}
                  {problem.outputFormat && (
                    <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300 break-words">
                      Out: {problem.outputFormat}
                    </span>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {problem.constraints.length > 0 && (
                  <div className="rounded-lg bg-slate-950/70 border border-slate-800/90 p-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Constraints
                    </div>
                    <ul className="space-y-0.5 text-[11px] text-slate-300 list-disc pl-4">
                      {problem.constraints.map((c, idx) => (
                        <li key={idx} className="break-words">{c}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {problem.examples.length > 0 && (
                  <div className="rounded-lg bg-slate-950/70 border border-slate-800/90 p-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Examples
                    </div>
                    <div className="space-y-1.5 font-mono text-[10px] text-slate-300">
                      {problem.examples.slice(0, 2).map((ex, idx) => (
                        <div key={idx} className="whitespace-pre-wrap break-words leading-snug">
                          <div>
                            <span className="text-slate-400">In:</span> {ex.input}{" "}
                            <span className="text-emerald-400">Out:</span> {ex.output}
                          </div>
                          {ex.explanation && (
                            <div className="text-[10px] font-sans text-slate-400 mt-0.5">
                              {ex.explanation}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mobile-First Segmented Workspace Tabs (< md) */}
      <div className="flex md:hidden items-center bg-slate-900 border-b border-slate-800 p-1 gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab("editor")}
          className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mobileTab === "editor"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-400 hover:text-slate-200 bg-slate-950/60"
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>Code Editor</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("output")}
          className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
            mobileTab === "output"
              ? "bg-indigo-600 text-white shadow-sm"
              : "text-slate-400 hover:text-slate-200 bg-slate-950/60"
          }`}
        >
          <Terminal className="w-3.5 h-3.5" />
          <span>Execution Output</span>
          {outputResult && (
            <span
              className={`w-2 h-2 rounded-full ${
                outputResult.exitCode === 0 ? "bg-emerald-400 animate-pulse" : "bg-rose-400 animate-pulse"
              }`}
            />
          )}
        </button>
      </div>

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

      {/* Floating Paste Warning Alert Banner */}
      {pasteAlertMessage && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 max-w-md w-[92%] flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-200 text-xs shadow-xl backdrop-blur-md animate-in fade-in slide-in-from-top-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-400" />
          <span className="flex-1 font-medium">{pasteAlertMessage}</span>
          <button
            onClick={() => setPasteAlertMessage(null)}
            className="p-1 hover:text-white text-amber-300 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Code Editor Body */}
      <div
        ref={containerRef}
        className={`relative flex-1 min-h-[120px] w-full bg-[#1e1e1e] overflow-hidden ${
          mobileTab === "editor" ? "flex" : "hidden md:flex"
        }`}
      >
        {editorMode === "monaco" ? (
          <>
            <div className="absolute inset-0">
              <MonacoEditor
                height="100%"
                width="100%"
                language={monacoLang}
                theme="vs-dark"
                value={code}
                onChange={(val) => handleCodeChange(val || "", "typing")}
                onMount={handleEditorDidMount}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: "JetBrains Mono, Menlo, Monaco, 'Courier New', monospace",
                  lineNumbers: "on",
                  lineNumbersMinChars: 3,
                  glyphMargin: false,
                  folding: false,
                  scrollBeyondLastLine: false,
                  automaticLayout: true,
                  tabSize: 4,
                  wordWrap: "on",
                  readOnly: false,
                  formatOnPaste: true,
                  scrollbar: {
                    verticalScrollbarSize: 6,
                    horizontalScrollbarSize: 6,
                  },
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
                    onChange={(e) => handleCodeChange(e.target.value, "typing")}
                    onKeyDown={handleTextareaKeyDown}
                    onPaste={handleTextareaPaste}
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
              onChange={(e) => handleCodeChange(e.target.value, "typing")}
              onKeyDown={handleTextareaKeyDown}
              onPaste={handleTextareaPaste}
              className="flex-1 bg-transparent text-slate-100 p-3 outline-none resize-none font-mono text-xs leading-6 selection:bg-indigo-600/40"
              spellCheck={false}
            />
          </div>
        )}
      </div>

      {/* Output Console / Test Results - Dedicated Tab on Mobile (< md), Flexible Drawer on Desktop (md+) */}
      <div
        className={`bg-slate-900 border-t border-slate-800 flex-col transition-all duration-200 ${
          mobileTab === "output" ? "flex flex-1 min-h-[220px] h-full" : "hidden md:flex md:shrink-0"
        } ${
          outputMode === "collapsed"
            ? "md:h-9"
            : outputMode === "expanded"
            ? "md:h-72 md:max-h-[55%]"
            : outputResult
            ? "md:h-44 lg:h-48 md:max-h-[42%]"
            : "md:h-28 lg:h-32 md:max-h-[30%]"
        }`}
      >
        <div className="flex items-center justify-between px-3 py-1.5 bg-slate-950/80 border-b border-slate-800 text-[11px] text-slate-400 shrink-0 select-none">
          {/* Left: Title & Accurate Status */}
          <div className="flex items-center gap-2 min-w-0">
            <Terminal className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="font-semibold text-slate-300">Execution Output</span>
            {outputResult && (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono ${
                  isExecutionCleanPass
                    ? "bg-emerald-950 text-emerald-300 border border-emerald-700/70"
                    : outputResult.exitCode !== 0
                    ? "bg-rose-950 text-rose-300 border border-rose-700/70"
                    : "bg-amber-950 text-amber-300 border border-amber-700/70"
                }`}
              >
                {isExecutionCleanPass ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <XCircle className="w-3 h-3" />
                )}
                <span>
                  {outputResult.exitCode !== 0
                    ? `Error (Exit ${outputResult.exitCode})`
                    : publicTests.length > 0
                    ? `Tests: ${passedPublicCount}/${publicTests.length} Passed`
                    : `Exit ${outputResult.exitCode}`}
                </span>
                {outputResult.executionTimeMs > 0 && (
                  <span>• {outputResult.executionTimeMs}ms</span>
                )}
              </span>
            )}
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1">
            {outputResult && (
              <>
                <button
                  type="button"
                  onClick={handleCopyOutput}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors flex items-center gap-1 text-[10px] cursor-pointer"
                  title="Copy output"
                >
                  {isCopied ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span className="hidden sm:inline">{isCopied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOutputResult(null)}
                  className="px-1.5 py-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors text-[10px] cursor-pointer"
                  title="Clear output"
                >
                  Clear
                </button>
              </>
            )}

            {/* Desktop Expand / Collapse Toggles */}
            <button
              type="button"
              onClick={() =>
                setOutputMode((m) =>
                  m === "expanded" ? "normal" : m === "normal" ? "collapsed" : "normal"
                )
              }
              className="hidden md:inline-flex p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
              title="Toggle output height"
            >
              {outputMode === "collapsed" ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : outputMode === "expanded" ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Console Content */}
        <div className="flex-1 p-3 overflow-y-auto overflow-x-auto font-mono text-xs leading-relaxed min-h-0 bg-slate-950/60 select-text">
          {isRunning ? (
            <div className="flex items-center gap-2 text-indigo-400 animate-pulse py-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Executing solution in isolated Piston sandbox...</span>
            </div>
          ) : outputResult ? (
            <div className="space-y-3">
              {outputResult.stdout && (
                <div>
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Standard Output (stdout):
                  </div>
                  <pre className="text-emerald-300 whitespace-pre-wrap font-mono bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/80 overflow-x-auto">
                    {outputResult.stdout}
                  </pre>
                </div>
              )}

              {outputResult.stderr && (
                <div>
                  <div className="text-[10px] font-bold text-rose-400 uppercase tracking-wider mb-1">
                    Standard Error (stderr):
                  </div>
                  <pre className="text-rose-300 whitespace-pre-wrap font-mono bg-rose-950/30 p-2.5 rounded-lg border border-rose-800/50 overflow-x-auto">
                    {outputResult.stderr}
                  </pre>
                </div>
              )}

              {/* Automated Test Cases Summary with Input / Expected / Actual Details */}
              {outputResult.testResults && outputResult.testResults.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    <span>Automated Test Verification</span>
                    <span className={failedPublicCount === 0 ? "text-emerald-400" : "text-amber-300"}>
                      {passedPublicCount}/{publicTests.length} Passed
                      {failedPublicCount > 0 ? ` · ${failedPublicCount} Failed` : ""}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {outputResult.testResults.map((tc, idx) => (
                      <div
                        key={idx}
                        className={`p-2 rounded-lg border text-xs flex flex-col gap-1 ${
                          tc.passed
                            ? "bg-emerald-950/30 border-emerald-800/50 text-emerald-300"
                            : "bg-rose-950/30 border-rose-800/50 text-rose-300"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {tc.passed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span className="font-semibold truncate">{tc.testName}</span>
                          </div>
                          <span className="font-mono text-[10px] shrink-0 font-bold">
                            {tc.passed ? "PASSED" : "FAILED"}
                          </span>
                        </div>
                        {!tc.isHidden && (tc.input || tc.expected !== undefined || tc.actual !== undefined) && (
                          <div className="text-[10px] font-mono bg-slate-950/60 rounded p-1.5 space-y-0.5 text-slate-300 break-words">
                            {tc.input && (
                              <div><span className="text-slate-500">In:</span> {tc.input}</div>
                            )}
                            <div><span className="text-slate-500">Expected:</span> {tc.expected}</div>
                            {tc.actual !== undefined && (
                              <div className={tc.passed ? "text-emerald-300" : "text-rose-300"}>
                                <span className="text-slate-500">Actual:</span> {tc.actual || "(empty)"}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* Hidden Server Verification Summary (never reveals hidden inputs/outputs) */}
              {outputResult.hiddenTestsSummary && outputResult.hiddenTestsSummary.total > 0 && (
                <div
                  className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                    outputResult.hiddenTestsSummary.allPassed
                      ? "bg-emerald-950/40 border-emerald-700/60 text-emerald-200"
                      : "bg-amber-950/40 border-amber-700/60 text-amber-200"
                  }`}
                >
                  <span className="font-semibold">
                    Server Hidden Test Cases ({outputResult.hiddenTestsSummary.passed}/
                    {outputResult.hiddenTestsSummary.total} passed)
                  </span>
                  <span className="font-mono text-[10px]">
                    {outputResult.hiddenTestsSummary.allPassed ? "ALL HIDDEN PASSED" : "PARTIAL"}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="text-slate-500 py-4 text-center">
              Click &ldquo;Run&rdquo; to execute your solution in the live Piston sandbox.
            </div>
          )}
        </div>

        {/* Mobile "Back to Editor" Docked Button (< md) */}
        {mobileTab === "output" && (
          <div className="md:hidden p-2 bg-slate-900 border-t border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setMobileTab("editor")}
              className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Code Editor</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
