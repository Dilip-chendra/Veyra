import type { CodeRunResult } from "../../types/index.ts";

interface TestCase {
  name: string;
  input: string;
  expected: string;
  hidden?: boolean;
  isHidden?: boolean;
}

export class CodeExecutionService {
  private static PISTON_URL = process.env.PISTON_API_URL || "https://emkc.org/api/v2/piston";
  private static JUDGE0_URL = (process.env.JUDGE0_API_URL || "https://ce.judge0.com").replace(/\/+$/, "");

  public static readonly ALLOWED_LANGUAGES = new Set([
    "python",
    "javascript",
    "typescript",
    "java",
    "cpp",
    "c",
    "go",
    "rust",
    "sql",
  ]);

  private static LANGUAGE_MAP: Record<string, { language: string; version: string }> = {
    python: { language: "python", version: "3.10.0" },
    javascript: { language: "javascript", version: "18.15.0" },
    typescript: { language: "typescript", version: "5.0.3" },
    java: { language: "java", version: "15.0.2" },
    cpp: { language: "c++", version: "10.2.0" },
    c: { language: "c", version: "10.2.0" },
    go: { language: "go", version: "1.16.2" },
    rust: { language: "rust", version: "1.68.2" },
    sql: { language: "sqlite3", version: "3.36.0" },
  };

  private static JUDGE0_LANGUAGE_IDS: Record<string, number> = {
    python: 100, // Python 3.12.5
    javascript: 102, // Node.js 22.08.0
    typescript: 101, // TypeScript 5.6.2
    java: 91, // OpenJDK 17.0.6
    cpp: 105, // GCC 14.1.0
    c: 103, // GCC 14.1.0
    go: 107, // Go 1.23.5
    rust: 108, // Rust 1.85.0
    sql: 82, // SQLite 3.27.2
  };

  private static WANDBOX_COMPILER_MAP: Record<string, string> = {
    python: "cpython-3.12.16",
    javascript: "nodejs-20.17.0",
    typescript: "typescript-5.6.2",
    java: "openjdk-jdk-22+36",
    cpp: "gcc-13.2.0",
    c: "gcc-13.2.0-c",
    go: "go-1.23.12",
    rust: "rust-1.85.1",
    sql: "sqlite-3.46.1",
  };

  private static WANDBOX_MATCHERS: Record<string, RegExp[]> = {
    python: [/^cpython-3\.12\.\d+$/, /^cpython-3\.10\.\d+$/, /^cpython-3\.\d+\.\d+$/, /^cpython-head$/],
    javascript: [/^nodejs-20\./, /^nodejs-\d+/],
    typescript: [/^typescript-\d+/],
    java: [/^openjdk-jdk-22/, /^openjdk-jdk-/],
    cpp: [/^gcc-13\./, /^gcc-\d+\.\d+\.\d+$/, /^gcc-head$/],
    c: [/^gcc-13\..*-c$/, /^gcc-\d+\.\d+\.\d+-c$/, /^gcc-head-c$/],
    go: [/^go-1\.\d+\.\d+$/],
    rust: [/^rust-1\.\d+\.\d+$/],
    sql: [/^sqlite-3\./, /^sqlite-/],
  };

  private static wandboxListCache: { names: string[]; fetchedAt: number } | null = null;
  private static WANDBOX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

  /**
   * Executes code in an isolated remote sandbox.
   * PHASE 2 GUARANTEE: Never executes untrusted candidate code inside the application process.
   * Multi-Tier Architecture:
   * 1. Custom Piston server (if PISTON_API_URL is configured to a non-default host)
   * 2. Judge0 CE remote isolated sandbox (primary zero-auth multi-language runner)
   * 3. Wandbox remote isolated sandbox with dynamic compiler discovery failover
   * 4. Public Piston fallback (if whitelisted/configured)
   * 5. Strict SANDBOX_UNAVAILABLE if all remote sandboxes fail
   */
  private static normalizeLanguage(lang: string): string {
    const raw = (lang || "").toLowerCase().trim();
    if (raw === "c++") return "cpp";
    if (raw === "py") return "python";
    if (raw === "js") return "javascript";
    if (raw === "ts") return "typescript";
    if (raw === "golang") return "go";
    if (raw === "rs") return "rust";
    return raw;
  }

  public static async executeCode(
    language: string,
    sourceCode: string,
    stdin: string = "",
    testCases?: TestCase[]
  ): Promise<CodeRunResult> {
    const langKey = this.normalizeLanguage(language);
    if (!this.ALLOWED_LANGUAGES.has(langKey)) {
      return {
        stdout: "",
        stderr: `Language "${language}" is not permitted. Allowed: ${Array.from(this.ALLOWED_LANGUAGES).join(", ")}`,
        exitCode: 1,
        executionTimeMs: 0,
      };
    }

    const startTime = Date.now();
    let codeToExecute = sourceCode;

    // Intelligent test harness injection only when explicit inputs exist or target function takes 0 params
    if (testCases && testCases.length > 0) {
      if (langKey === "python") {
        const fnMatch = sourceCode.match(/def\s+([a-zA-Z0-9_]+)\s*\(([^)]*)\)/);
        const fnName = fnMatch ? fnMatch[1] : null;
        const fnTakesZeroParams = Boolean(fnMatch && !fnMatch[2].trim());
        const hasAnyInput = testCases.some((tc) => Boolean((tc.input || "").trim()));
        if (fnName && (hasAnyInput || fnTakesZeroParams)) {
          codeToExecute += "\n\n# --- Veyrai Automated Test Harness ---\n";
          testCases.forEach((tc, idx) => {
            const rawIn = (tc.input || "").trim();
            if (!rawIn && !fnTakesZeroParams) return;
            const callExpr = rawIn.includes("(") ? rawIn : `${fnName}(${rawIn})`;
            codeToExecute += `try:\n    import json as _veyra_json\n    _res = ${callExpr}\n    print(f"__TC_${idx}__:{_veyra_json.dumps(_res) if isinstance(_res, (list, dict, tuple, bool)) or _res is None else _res}")\nexcept Exception as _e:\n    print("__TC_${idx}__:ERROR:", _e)\n`;
          });
        }
      } else if (langKey === "javascript" || langKey === "typescript") {
        const fnMatch =
          sourceCode.match(/function\s+([a-zA-Z0-9_]+)\s*\(([^)]*)\)/) ||
          sourceCode.match(/(?:const|let|var)\s+([a-zA-Z0-9_]+)\s*=\s*(?:async\s+)?\(([^)]*)\)\s*=>/);
        const fnName = fnMatch ? fnMatch[1] : null;
        const fnTakesZeroParams = Boolean(fnMatch && !(fnMatch[2] || "").trim());
        const hasAnyInput = testCases.some((tc) => Boolean((tc.input || "").trim()));
        if (fnName && (hasAnyInput || fnTakesZeroParams)) {
          codeToExecute += "\n\n// --- Veyrai Automated Test Harness ---\n";
          testCases.forEach((tc, idx) => {
            const rawIn = (tc.input || "").trim();
            if (!rawIn && !fnTakesZeroParams) return;
            const callExpr = rawIn.includes("(") ? rawIn : `${fnName}(${rawIn})`;
            codeToExecute += `try {\n  const _res_${idx} = ${callExpr};\n  console.log("__TC_${idx}__:" + (typeof _res_${idx} === "object" && _res_${idx} !== null ? JSON.stringify(_res_${idx}) : String(_res_${idx})));\n} catch (_e) {\n  console.log("__TC_${idx}__:ERROR:" + (_e?.message || String(_e)));\n}\n`;
          });
        }
      }
    }

    let timeoutObserved = false;
    const checkTimeoutErr = (err: any) => {
      if (
        err?.name === "AbortError" ||
        err?.name === "TimeoutError" ||
        /timeout|timed out|time limit|aborted/i.test(String(err?.message || ""))
      ) {
        timeoutObserved = true;
      }
    };

    // Tier 1: Try custom Piston URL if explicitly configured to a custom non-default server
    if (process.env.PISTON_API_URL && !process.env.PISTON_API_URL.includes("emkc.org")) {
      try {
        return await this.executeWithPiston(langKey, codeToExecute, stdin, testCases, startTime);
      } catch (err: any) {
        checkTimeoutErr(err);
        console.warn("[CodeExecutionService] Custom Piston failed, failing over to Judge0 sandbox:", err.message);
      }
    }

    // Tier 2: Isolated remote Judge0 CE Sandbox (reliable, high-availability across all 9 languages)
    try {
      return await this.executeWithJudge0(langKey, codeToExecute, stdin, testCases, startTime);
    } catch (err: any) {
      checkTimeoutErr(err);
      console.warn("[CodeExecutionService] Judge0 sandbox error, failing over to Codapi/Wandbox:", err.message);
    }

    // Tier 3: Isolated remote Codapi Sandbox (when no stdin needed) & Wandbox failover
    if (!stdin) {
      try {
        return await this.executeWithCodapi(langKey, codeToExecute, testCases, startTime);
      } catch (err: any) {
        checkTimeoutErr(err);
        console.warn("[CodeExecutionService] Codapi sandbox error, failing over to Wandbox:", err.message);
      }
    }

    // Tier 4: Isolated remote Wandbox Sandbox (dynamic compiler resolution on stale compiler versions)
    try {
      return await this.executeWithWandbox(langKey, codeToExecute, stdin, testCases, startTime);
    } catch (err: any) {
      checkTimeoutErr(err);
      console.warn("[CodeExecutionService] Wandbox sandbox invocation error:", err.message);
    }

    // Tier 5: If Wandbox also failed and Piston auth/endpoint is configured, try Piston as last fallback
    if (process.env.PISTON_API_URL || process.env.PISTON_API_KEY) {
      try {
        return await this.executeWithPiston(langKey, codeToExecute, stdin, testCases, startTime);
      } catch (err: any) {
        checkTimeoutErr(err);
        console.warn("[CodeExecutionService] Piston fallback error:", err.message);
      }
    }

    if (timeoutObserved) {
      return this.buildExecutionResult(
        "",
        "Time Limit Exceeded: Execution exceeded the isolated sandbox time limit.",
        124,
        testCases,
        startTime
      );
    }

    // Strict Security Boundary: Return SANDBOX_UNAVAILABLE if all external isolated sandboxes are unreachable
    return {
      stdout: "",
      stderr: "SANDBOX_UNAVAILABLE: Isolated execution sandbox is currently unavailable. Untrusted code execution is prohibited from running locally.",
      exitCode: 1,
      executionTimeMs: Date.now() - startTime,
    };
  }

  private static decodeBase64Utf8(value: string | null | undefined): string {
    if (!value) return "";
    try {
      return Buffer.from(value, "base64").toString("utf8");
    } catch {
      return String(value);
    }
  }

  private static buildExecutionResult(
    rawStdout: string,
    stderr: string,
    exitCode: number,
    testCases: TestCase[] | undefined,
    startTime: number
  ): CodeRunResult {
    const cleanRawStdout = rawStdout.slice(0, 65536);
    const cleanStderr = stderr.slice(0, 65536);

    const normVal = (s: string) =>
      String(s || "")
        .replace(/\s+/g, "")
        .replace(/^True$/, "true")
        .replace(/^False$/, "false")
        .replace(/^None$/, "null")
        .toLowerCase();

    const testResults = testCases?.map((tc, idx) => {
      const marker = `__TC_${idx}__:`;
      let actual = "";
      let passed = false;

      if (exitCode !== 0) {
        actual = cleanStderr.trim() || cleanRawStdout.trim() || `Exited with status ${exitCode}`;
        passed = false;
      } else if (cleanRawStdout.includes(marker)) {
        const line = cleanRawStdout.split("\n").find((l: string) => l.includes(marker));
        actual = line ? line.slice(line.indexOf(marker) + marker.length).trim() : "";
        passed =
          !actual.startsWith("ERROR:") &&
          (actual === tc.expected.trim() ||
            actual.replace(/\s+/g, "") === tc.expected.replace(/\s+/g, "") ||
            normVal(actual) === normVal(tc.expected));
      } else {
        actual = cleanRawStdout.trim();
        passed = Boolean(actual) && normVal(actual).includes(normVal(tc.expected));
      }

      const hiddenCase = Boolean(tc.hidden || tc.isHidden);
      return {
        testName: hiddenCase ? tc.name || `Hidden Test Case #${idx + 1}` : tc.name,
        passed,
        input: hiddenCase ? "[Hidden Test Input]" : tc.input,
        expected: hiddenCase ? "[Hidden Expected Output]" : tc.expected,
        actual: hiddenCase ? (passed ? "[Matched Hidden Case]" : "[Hidden Output Mismatch]") : actual,
        isHidden: hiddenCase,
      };
    });

    const stdout = cleanRawStdout
      .split("\n")
      .filter((l: string) => !l.startsWith("__TC_"))
      .join("\n");

    return {
      stdout,
      stderr: cleanStderr,
      exitCode,
      executionTimeMs: Date.now() - startTime,
      testResults,
    };
  }

  private static normalizeJavaForJudge0(code: string): string {
    if (/\bclass\s+Main\b/.test(code)) {
      return code;
    }
    const pubClassMatch = code.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
    if (pubClassMatch && pubClassMatch[1] !== "Main" && /\bpublic\s+static\s+void\s+main\b/.test(code)) {
      return code.replace(new RegExp(`\\bpublic\\s+class\\s+${pubClassMatch[1]}\\b`), "public class Main");
    }
    return code;
  }

  private static async executeWithJudge0(
    langKey: string,
    code: string,
    stdin: string,
    testCases: TestCase[] | undefined,
    startTime: number
  ): Promise<CodeRunResult> {
    const languageId = this.JUDGE0_LANGUAGE_IDS[langKey];
    if (!languageId) {
      throw new Error(`No Judge0 language mapped for ${langKey}`);
    }

    const codeToExecute = langKey === "java" ? this.normalizeJavaForJudge0(code) : code;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (process.env.JUDGE0_AUTH_TOKEN) {
      headers["X-Auth-Token"] = process.env.JUDGE0_AUTH_TOKEN;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch(`${this.JUDGE0_URL}/submissions?base64_encoded=true&wait=true`, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          language_id: languageId,
          source_code: Buffer.from(codeToExecute, "utf8").toString("base64"),
          stdin: Buffer.from(stdin || "", "utf8").toString("base64"),
        }),
      });

      if (!response.ok) {
        throw new Error(`Judge0 responded with status ${response.status}`);
      }

      let data = await response.json();

      // If Judge0 returned In Queue (1) or Processing (2), poll briefly before giving up
      if (data?.token && (data?.status?.id === 1 || data?.status?.id === 2)) {
        for (let attempt = 0; attempt < 6; attempt++) {
          await new Promise((r) => setTimeout(r, 450));
          const pollRes = await fetch(
            `${this.JUDGE0_URL}/submissions/${encodeURIComponent(data.token)}?base64_encoded=true`,
            { headers, signal: controller.signal }
          );
          if (!pollRes.ok) break;
          data = await pollRes.json();
          if (data?.status?.id && data.status.id > 2) break;
        }
      }

      const statusId: number = data?.status?.id ?? 0;
      // Status 13 = Internal Error, 14 = Exec Format Error -> treat as sandbox failure so next tier runs
      if (statusId === 0 || statusId === 1 || statusId === 2 || statusId === 13 || statusId === 14) {
        throw new Error(`Judge0 internal/incomplete status ${statusId}: ${data?.status?.description || "unknown"}`);
      }

      const rawStdout = this.decodeBase64Utf8(data.stdout);
      const decodedStderr = this.decodeBase64Utf8(data.stderr);
      const decodedCompile = this.decodeBase64Utf8(data.compile_output);
      const decodedMessage = this.decodeBase64Utf8(data.message);

      let combinedStderr = [decodedCompile, decodedStderr, statusId !== 3 ? decodedMessage : ""]
        .filter((part) => Boolean(part && part.trim()))
        .join("\n");

      let exitCode = 0;
      if (statusId === 3) {
        exitCode = combinedStderr && !rawStdout ? 1 : 0;
      } else if (statusId === 5) {
        exitCode = 124;
        combinedStderr = combinedStderr || "Time Limit Exceeded";
      } else {
        exitCode = 1;
        if (!combinedStderr) {
          combinedStderr = data?.status?.description || "Execution Error";
        }
      }

      return this.buildExecutionResult(rawStdout, combinedStderr, exitCode, testCases, startTime);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private static async executeWithCodapi(
    langKey: string,
    code: string,
    testCases: TestCase[] | undefined,
    startTime: number
  ): Promise<CodeRunResult> {
    const codapiMap: Record<string, string> = {
      python: "python",
      javascript: "typescript",
      typescript: "typescript",
      go: "go",
      rust: "rust",
      java: "java",
      cpp: "cpp",
      c: "gcc",
      sql: "sqlite",
    };
    const sandbox = codapiMap[langKey];
    if (!sandbox) throw new Error(`No Codapi sandbox mapped for ${langKey}`);
    const response = await fetch("https://api.codapi.org/v1/exec", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sandbox, command: "run", files: { "": code } }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      throw new Error(`Codapi HTTP ${response.status}`);
    }
    const data: any = await response.json();
    if (typeof data?.ok !== "boolean") {
      throw new Error("Malformed Codapi response");
    }
    const rawStdout = String(data.stdout || "");
    const stderr = String(data.stderr || "");
    const timedOut = /timeout|timed out|time limit/i.test(stderr);
    const exitCode = timedOut
      ? 124
      : data.ok && !(stderr.trim() && !rawStdout.trim())
        ? 0
        : 1;
    return this.buildExecutionResult(rawStdout, stderr, exitCode, testCases, startTime);
  }

  private static async resolveWandboxCompiler(langKey: string, forceRefresh = false): Promise<string> {
    const defaultCompiler = this.WANDBOX_COMPILER_MAP[langKey];
    if (!defaultCompiler) {
      throw new Error(`No Wandbox compiler mapped for ${langKey}`);
    }

    const now = Date.now();
    if (!forceRefresh && this.wandboxListCache && now - this.wandboxListCache.fetchedAt < this.WANDBOX_CACHE_TTL_MS) {
      const cachedMatch = this.pickMatchingWandboxCompiler(langKey, this.wandboxListCache.names, defaultCompiler);
      if (cachedMatch) return cachedMatch;
    }

    if (!forceRefresh) {
      return defaultCompiler;
    }

    const listRes = await fetch("https://wandbox.org/api/list.json", {
      signal: AbortSignal.timeout(8000),
    });
    if (!listRes.ok) {
      return defaultCompiler;
    }
    const listData = (await listRes.json()) as Array<{ name?: string }>;
    const names = listData.map((x) => String(x?.name || "")).filter(Boolean);
    this.wandboxListCache = { names, fetchedAt: Date.now() };
    return this.pickMatchingWandboxCompiler(langKey, names, defaultCompiler) || defaultCompiler;
  }

  private static pickMatchingWandboxCompiler(
    langKey: string,
    availableNames: string[],
    preferred: string
  ): string | null {
    if (availableNames.includes(preferred)) {
      return preferred;
    }
    const patterns = this.WANDBOX_MATCHERS[langKey] || [];
    for (const pattern of patterns) {
      const match = availableNames.find((n) => pattern.test(n));
      if (match) return match;
    }
    return null;
  }

  private static async executeWithWandbox(
    langKey: string,
    code: string,
    stdin: string,
    testCases: TestCase[] | undefined,
    startTime: number
  ): Promise<CodeRunResult> {
    let compiler = await this.resolveWandboxCompiler(langKey, false);

    let codeToExecute = code;
    if (langKey === "java") {
      codeToExecute = codeToExecute.replace(/\bpublic\s+class\b/g, "class");
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);

      try {
        const response = await fetch("https://wandbox.org/api/compile.json", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            compiler,
            code: codeToExecute,
            stdin: stdin || "",
          }),
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errText = await response.text().catch(() => "");
          if (attempt === 0 && /unknown compiler/i.test(errText)) {
            compiler = await this.resolveWandboxCompiler(langKey, true);
            continue;
          }
          throw new Error(`Wandbox responded with status ${response.status}${errText ? `: ${errText.slice(0, 120)}` : ""}`);
        }

        const data = await response.json();
        const rawStdout = data.program_output ?? data.run?.stdout ?? "";
        const stderr =
          (data.compiler_error || "") +
          (data.program_error || "") +
          (data.run?.stderr || "") +
          (data.compile?.stderr || "");

        // Detect host container runtime crash (e.g. OCI crun clone failure) so caller triggers failover
        if (/OCI runtime error|crun:\s*clone/i.test(stderr) && !rawStdout) {
          throw new Error(`Wandbox sandbox runtime failure: ${stderr.slice(0, 140)}`);
        }

        const statusNum =
          data.status !== undefined
            ? parseInt(data.status || "0", 10)
            : data.run?.code ?? (stderr ? 1 : 0);
        const exitCode = isNaN(statusNum)
          ? stderr && !rawStdout
            ? 1
            : 0
          : statusNum !== 0
          ? statusNum
          : stderr && !rawStdout
          ? 1
          : 0;

        return this.buildExecutionResult(rawStdout, stderr, exitCode, testCases, startTime);
      } finally {
        clearTimeout(timeoutId);
      }
    }

    throw new Error("Wandbox execution exhausted retry attempts");
  }

  private static async executeWithPiston(
    langKey: string,
    codeToExecute: string,
    stdin: string,
    testCases: TestCase[] | undefined,
    startTime: number
  ): Promise<CodeRunResult> {
    const config = this.LANGUAGE_MAP[langKey] || { language: langKey, version: "*" };
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (process.env.PISTON_API_KEY) {
        headers["Authorization"] = process.env.PISTON_API_KEY;
      }

      const response = await fetch(`${this.PISTON_URL}/execute`, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          language: config.language,
          version: config.version,
          files: [
            {
              name: `solution.${this.getFileExtension(langKey)}`,
              content: codeToExecute,
            },
          ],
          stdin: stdin,
          run_timeout: 5000,
          compile_timeout: 8000,
        }),
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Piston responded with status ${response.status}`);
      }

      const data = await response.json();
      const rawStdout = data.run?.stdout || "";
      const stderr = data.run?.stderr || data.compile?.stderr || "";
      const exitCode = data.run?.code ?? (stderr ? 1 : 0);

      return this.buildExecutionResult(rawStdout, stderr, exitCode, testCases, startTime);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private static getFileExtension(language: string): string {
    const extMap: Record<string, string> = {
      python: "py",
      javascript: "js",
      typescript: "ts",
      java: "java",
      cpp: "cpp",
      c: "c",
      go: "go",
      rust: "rs",
      sql: "sql",
    };
    return extMap[language] || "txt";
  }

  public static analyzeComplexity(code: string): {
    estimatedTimeComplexity: string;
    estimatedSpaceComplexity: string;
    identifiedPatterns: string[];
    potentialProbes: string[];
  } {
    const identifiedPatterns: string[] = [];
    const potentialProbes: string[] = [];

    // Nested loops
    const nestedLoopMatch = /for\s*\(.*?\)\s*\{[\s\S]*?for\s*\(|while\s*\(.*?\)\s*\{[\s\S]*?while\s*\(|for\s+\w+\s+in\s+.*?:[\s\S]*?for\s+\w+\s+in/g.test(code);
    const singleLoopMatch = /for\s*\(|while\s*\(|for\s+\w+\s+in\s+/.test(code);
    const recursionMatch = /function\s+(\w+)[\s\S]*?\1\s*\(|def\s+(\w+)[\s\S]*?\2\s*\(/.test(code);
    const mapOrSetMatch = /new\s+(Map|Set)|dict\(|\{|\bset\(/.test(code);

    let estimatedTimeComplexity = "O(1)";
    let estimatedSpaceComplexity = "O(1)";

    if (nestedLoopMatch) {
      estimatedTimeComplexity = "O(N^2)";
      identifiedPatterns.push("Nested loops detected");
      potentialProbes.push("I see nested iteration here. Can we reduce the quadratic runtime to O(N) or O(N log N) using sorting or a hash index?");
    } else if (recursionMatch) {
      estimatedTimeComplexity = "O(2^N) or O(log N)";
      identifiedPatterns.push("Recursive calls detected");
      potentialProbes.push("Walk me through the recursion stack depth. What prevents stack overflow on large inputs?");
    } else if (singleLoopMatch) {
      estimatedTimeComplexity = "O(N)";
      identifiedPatterns.push("Linear iteration detected");
      potentialProbes.push("Your pass is linear. What happens if the input has 10 million items and doesn't fit in memory?");
    }

    if (mapOrSetMatch) {
      estimatedSpaceComplexity = "O(N)";
      identifiedPatterns.push("Auxiliary hash map/set storage detected");
      potentialProbes.push("You're trading memory for speed with that hash table. Can this be solved in-place with O(1) auxiliary space?");
    }

    if (potentialProbes.length === 0) {
      potentialProbes.push("Walk me through the time and space complexity of this solution step by step.");
    }

    return {
      estimatedTimeComplexity,
      estimatedSpaceComplexity,
      identifiedPatterns,
      potentialProbes,
    };
  }
}
