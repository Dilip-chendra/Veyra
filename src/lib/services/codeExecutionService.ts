import type { CodeRunResult } from "../../types/index.ts";

interface TestCase {
  name: string;
  input: string;
  expected: string;
}

export class CodeExecutionService {
  private static PISTON_URL = process.env.PISTON_API_URL || "https://emkc.org/api/v2/piston";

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

  private static WANDBOX_COMPILER_MAP: Record<string, string> = {
    python: "cpython-3.10.15",
    javascript: "nodejs-20.17.0",
    typescript: "typescript-5.6.2",
    java: "openjdk-jdk-22+36",
    cpp: "gcc-13.2.0",
    c: "gcc-13.2.0-c",
    go: "go-1.23.2",
    rust: "rust-1.82.0",
    sql: "sqlite-3.46.1",
  };

  /**
   * Executes code in an isolated remote sandbox.
   * PHASE 2 GUARANTEE: Never executes untrusted candidate code inside the application process.
   * Multi-Tier Architecture:
   * 1. Wandbox remote isolated sandbox (high-availability, zero-auth, supports all 9 languages)
   * 2. Piston remote sandbox (supports custom self-hosted PISTON_API_URL if configured)
   * 3. Fallback to SANDBOX_UNAVAILABLE if all sandboxes are unreachable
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

    // Intelligent test harness injection if test cases provided and not manually invoked
    if (testCases && testCases.length > 0) {
      if (langKey === "python") {
        const fnMatch = sourceCode.match(/def\s+([a-zA-Z0-9_]+)\s*\(/);
        const fnName = fnMatch ? fnMatch[1] : null;
        if (fnName) {
          codeToExecute += "\n\n# --- Veyrai Automated Test Harness ---\n";
          testCases.forEach((tc, idx) => {
            const callExpr = tc.input.includes("(") ? tc.input : `${fnName}(${tc.input})`;
            codeToExecute += `try:\n    print("__TC_${idx}__:", ${callExpr})\nexcept Exception as _e:\n    print("__TC_${idx}__:", _e)\n`;
          });
        }
      } else if (langKey === "javascript" || langKey === "typescript") {
        const fnMatch =
          sourceCode.match(/function\s+([a-zA-Z0-9_]+)\s*\(/) ||
          sourceCode.match(/(?:const|let|var)\s+([a-zA-Z0-9_]+)\s*=\s*\(/);
        const fnName = fnMatch ? fnMatch[1] : null;
        if (fnName) {
          codeToExecute += "\n\n// --- Veyrai Automated Test Harness ---\n";
          testCases.forEach((tc, idx) => {
            const callExpr = tc.input.includes("(") ? tc.input : `${fnName}(${tc.input})`;
            codeToExecute += `try {\n  console.log("__TC_${idx}__:", ${callExpr});\n} catch (_e) {\n  console.log("__TC_${idx}__:", _e);\n}\n`;
          });
        }
      }
    }

    // Tier 1: Try custom Piston URL if explicitly configured to a custom non-default server
    if (process.env.PISTON_API_URL && !process.env.PISTON_API_URL.includes("emkc.org")) {
      try {
        return await this.executeWithPiston(langKey, codeToExecute, stdin, testCases, startTime);
      } catch (err: any) {
        console.warn("[CodeExecutionService] Custom Piston failed, failing over to Wandbox sandbox:", err.message);
      }
    }

    // Tier 2: Isolated remote Wandbox Sandbox (supports Python, JS, TS, Java, C++, C, Go, Rust, SQLite)
    try {
      return await this.executeWithWandbox(langKey, codeToExecute, stdin, testCases, startTime);
    } catch (err: any) {
      console.warn("[CodeExecutionService] Wandbox sandbox invocation error:", err.message);
    }

    // Tier 3: If Wandbox failed, try Piston endpoint as fallback
    try {
      return await this.executeWithPiston(langKey, codeToExecute, stdin, testCases, startTime);
    } catch (err: any) {
      console.warn("[CodeExecutionService] Piston fallback error:", err.message);
    }

    // Strict Security Boundary: Return SANDBOX_UNAVAILABLE if all external isolated sandboxes are unreachable
    return {
      stdout: "",
      stderr: "SANDBOX_UNAVAILABLE: Isolated execution sandbox is currently unavailable. Untrusted code execution is prohibited from running locally.",
      exitCode: 1,
      executionTimeMs: Date.now() - startTime,
    };
  }

  private static async executeWithWandbox(
    langKey: string,
    code: string,
    stdin: string,
    testCases: TestCase[] | undefined,
    startTime: number
  ): Promise<CodeRunResult> {
    const compiler = this.WANDBOX_COMPILER_MAP[langKey];
    if (!compiler) {
      throw new Error(`No Wandbox compiler mapped for ${langKey}`);
    }

    let codeToExecute = code;
    if (langKey === "java") {
      codeToExecute = codeToExecute.replace(/\bpublic\s+class\b/g, "class");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000); // 25s timeout for heavy compilers (Go, Rust)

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
        throw new Error(`Wandbox responded with status ${response.status}`);
      }

      const data = await response.json();
      const executionTimeMs = Date.now() - startTime;

      const rawStdout = (data.program_output ?? data.run?.stdout ?? "").slice(0, 65536);
      const stderr = (
        (data.compiler_error || "") +
        (data.program_error || "") +
        (data.run?.stderr || "") +
        (data.compile?.stderr || "")
      ).slice(0, 65536);
      const statusNum = data.status !== undefined
        ? parseInt(data.status || "0", 10)
        : (data.run?.code ?? (stderr ? 1 : 0));
      const exitCode = isNaN(statusNum)
        ? (stderr && !rawStdout ? 1 : 0)
        : statusNum !== 0
        ? statusNum
        : stderr && !rawStdout
        ? 1
        : 0;

      const testResults = testCases?.map((tc, idx) => {
        const marker = `__TC_${idx}__:`;
        let actual = "";
        let passed = false;

        if (rawStdout.includes(marker)) {
          const line = rawStdout.split("\n").find((l: string) => l.includes(marker));
          actual = line ? line.replace(marker, "").trim() : "";
          passed = actual === tc.expected.trim() || actual.replace(/\s+/g, "") === tc.expected.replace(/\s+/g, "");
        } else {
          actual = rawStdout.trim();
          passed = rawStdout.trim().includes(tc.expected.trim());
        }

        return {
          testName: tc.name,
          passed,
          input: tc.input,
          expected: tc.expected,
          actual,
        };
      });

      const stdout = rawStdout
        .split("\n")
        .filter((l: string) => !l.startsWith("__TC_"))
        .join("\n");

      return {
        stdout,
        stderr,
        exitCode,
        executionTimeMs,
        testResults,
      };
    } finally {
      clearTimeout(timeoutId);
    }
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
      const response = await fetch(`${this.PISTON_URL}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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
      const executionTimeMs = Date.now() - startTime;

      let rawStdout = (data.run?.stdout || "").slice(0, 65536);
      let stderr = (data.run?.stderr || data.compile?.stderr || "").slice(0, 65536);
      const exitCode = data.run?.code ?? (stderr ? 1 : 0);

      const testResults = testCases?.map((tc, idx) => {
        const marker = `__TC_${idx}__:`;
        let actual = "";
        let passed = false;

        if (rawStdout.includes(marker)) {
          const line = rawStdout.split("\n").find((l: string) => l.includes(marker));
          actual = line ? line.replace(marker, "").trim() : "";
          passed = actual === tc.expected.trim() || actual.replace(/\s+/g, "") === tc.expected.replace(/\s+/g, "");
        } else {
          actual = rawStdout.trim();
          passed = rawStdout.trim().includes(tc.expected.trim());
        }

        return {
          testName: tc.name,
          passed,
          input: tc.input,
          expected: tc.expected,
          actual,
        };
      });

      const stdout = rawStdout
        .split("\n")
        .filter((l: string) => !l.startsWith("__TC_"))
        .join("\n");

      return {
        stdout,
        stderr,
        exitCode,
        executionTimeMs,
        testResults,
      };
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
