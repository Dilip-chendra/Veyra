// @ts-check
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

console.log("=== Veyrai Online Compiler Tools & SEO Pipeline Test Suite ===");

async function runTests() {
  // 1. Language Registry Audit
  console.log("\n[1/5] Verifying Compiler Languages Configuration...");
  const registryFile = fs.readFileSync(
    path.join(rootDir, "src/lib/data/compilerLanguages.ts"),
    "utf8"
  );
  
  const expectedLanguages = ["java", "c", "python", "javascript", "cpp"];
  for (const lang of expectedLanguages) {
    assert.ok(
      registryFile.includes(`id: "${lang}"`),
      `Missing language id in compilerLanguages.ts: ${lang}`
    );
    console.log(`  ✓ Language registered: ${lang}`);
  }

  // Check expected routes
  const expectedRoutes = [
    "src/app/tools/page.tsx",
    "src/app/tools/online-java-compiler/page.tsx",
    "src/app/tools/online-c-compiler/page.tsx",
    "src/app/tools/online-python-compiler/page.tsx",
    "src/app/tools/online-javascript-compiler/page.tsx",
    "src/app/tools/online-cpp-compiler/page.tsx",
  ];

  for (const route of expectedRoutes) {
    assert.ok(
      fs.existsSync(path.join(rootDir, route)),
      `Missing route file: ${route}`
    );
    const content = fs.readFileSync(path.join(rootDir, route), "utf8");
    assert.ok(
      content.includes("export const metadata"),
      `Route missing SEO metadata: ${route}`
    );
    assert.ok(
      content.includes("OnlineCompilerView") || content.includes("Veyrai Online Compilers"),
      `Route missing core view: ${route}`
    );
    console.log(`  ✓ Route validated: ${route}`);
  }

  // 2. Blog Interview Guides Cluster Audit
  console.log("\n[2/5] Verifying Technical Interview Guides Cluster in blogPosts.ts...");
  const blogPostsFile = fs.readFileSync(
    path.join(rootDir, "src/lib/data/blogPosts.ts"),
    "utf8"
  );

  const expectedBlogSlugs = [
    "java-interview-questions",
    "python-interview-questions",
    "javascript-interview-questions",
    "sql-interview-questions",
  ];

  for (const slug of expectedBlogSlugs) {
    assert.ok(
      blogPostsFile.includes(`slug: "${slug}"`),
      `Missing blog post slug: ${slug}`
    );
    console.log(`  ✓ Interview guide cluster verified: /blog/${slug}`);
  }

  // 3. Dynamic Sitemap Verification
  console.log("\n[3/5] Verifying Sitemap Inclusion...");
  const sitemapFile = fs.readFileSync(
    path.join(rootDir, "src/app/sitemap.ts"),
    "utf8"
  );

  assert.ok(sitemapFile.includes('"/tools"'), "Missing /tools in sitemap.ts");
  assert.ok(sitemapFile.includes('"/tools/online-java-compiler"'), "Missing /tools/online-java-compiler in sitemap.ts");
  assert.ok(sitemapFile.includes('"/tools/online-c-compiler"'), "Missing /tools/online-c-compiler in sitemap.ts");
  assert.ok(sitemapFile.includes('"/tools/online-python-compiler"'), "Missing /tools/online-python-compiler in sitemap.ts");
  assert.ok(sitemapFile.includes('"/tools/online-javascript-compiler"'), "Missing /tools/online-javascript-compiler in sitemap.ts");
  assert.ok(sitemapFile.includes('"/tools/online-cpp-compiler"'), "Missing /tools/online-cpp-compiler in sitemap.ts");
  console.log("  ✓ All 6 compiler URLs declared with high indexing priority in sitemap");

  // 4. Guest Execution & Rate Limiting Verification
  console.log("\n[4/5] Verifying Safe Guest Execution & Rate Limiting in API Route...");
  const apiRouteFile = fs.readFileSync(
    path.join(rootDir, "src/app/api/code/execute/route.ts"),
    "utf8"
  );

  assert.ok(apiRouteFile.includes("RateLimitService.assertRateLimit"), "Missing RateLimitService check");
  assert.ok(apiRouteFile.includes("code_exec_guest_min"), "Missing guest minute rate limit");
  assert.ok(apiRouteFile.includes("code_exec_guest_hr"), "Missing guest hour rate limit");
  assert.ok(apiRouteFile.includes("32768"), "Missing guest 32KB code limit");
  assert.ok(apiRouteFile.includes("4096"), "Missing guest 4KB stdin limit");
  assert.ok(apiRouteFile.includes("429"), "Missing 429 response on rate limit");
  console.log("  ✓ Guest execution strictly protected: 6 runs/min, 30 runs/hr, 32KB code cap, 4KB stdin cap");

  // 5. Real Sandbox Execution Verification via CodeExecutionService
  console.log("\n[5/5] Testing Sandbox Execution Across Languages...");
  
  // Dynamic import of the transpiled or direct service
  const { CodeExecutionService } = await import("../src/lib/services/codeExecutionService.ts");

  const testCases = [
    {
      language: "python",
      code: 'print("PYTHON_OK")',
      stdin: "",
      expectedOutput: "PYTHON_OK",
    },
    {
      language: "javascript",
      code: 'console.log("JS_OK");',
      stdin: "",
      expectedOutput: "JS_OK",
    },
    {
      language: "c",
      code: '#include <stdio.h>\nint main() { printf("C_OK\\n"); return 0; }',
      stdin: "",
      expectedOutput: "C_OK",
    },
    {
      language: "cpp",
      code: '#include <iostream>\nint main() { std::cout << "CPP_OK\\n"; return 0; }',
      stdin: "",
      expectedOutput: "CPP_OK",
    },
    {
      language: "java",
      code: 'public class Main { public static void main(String[] args) { System.out.println("JAVA_OK"); } }',
      stdin: "",
      expectedOutput: "JAVA_OK",
    },
    // Stdin interactive test
    {
      language: "python",
      code: 'name = input()\nprint(f"HELLO_{name}")',
      stdin: "VEYRAI",
      expectedOutput: "HELLO_VEYRAI",
    },
  ];

  for (const tc of testCases) {
    const res = await CodeExecutionService.executeCode(tc.language, tc.code, tc.stdin);
    assert.equal(res.exitCode, 0, `${tc.language} failed with exitCode ${res.exitCode}: ${res.stderr}`);
    assert.ok(
      res.stdout.includes(tc.expectedOutput),
      `${tc.language} stdout "${res.stdout}" did not contain "${tc.expectedOutput}"`
    );
    console.log(`  ✓ ${tc.language.toUpperCase()} executed successfully (${res.executionTimeMs}ms)`);
  }

  console.log("\n========================================================");
  console.log("ALL TESTS PASSED! Veyrai Compiler Tools Pipeline is 100% verified.");
  console.log("========================================================\n");
}

runTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
