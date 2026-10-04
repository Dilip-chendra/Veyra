import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GeminiProvider } from "../src/lib/services/geminiProvider.ts";

test("Veyra AI — SECURITY, SECRET ISOLATION & GEMINI READINESS VALIDATION", async (t) => {

  await t.test("1. Verify No Server Secrets are Exposed via NEXT_PUBLIC_ in Source Code", () => {
    const forbiddenPublicPrefixes = [
      "NEXT_PUBLIC_DATABASE_URL",
      "NEXT_PUBLIC_AUTH_SECRET",
      "NEXT_PUBLIC_CARTESIA_API_KEY",
      "NEXT_PUBLIC_OPENROUTER_API_KEY",
      "NEXT_PUBLIC_GEMINI_API_KEY",
      "NEXT_PUBLIC_GROQ_API_KEY",
      "NEXT_PUBLIC_MISTRAL_API_KEY",
      "NEXT_PUBLIC_CLOUDFLARE_API_KEY",
      "NEXT_PUBLIC_RESEND_API_KEY",
      "NEXT_PUBLIC_GITHUB_TOKEN",
      "NEXT_PUBLIC_SERVICE_ACCOUNT",
    ];

    const srcDir = path.resolve("./src");
    const checkDir = (dir) => {
      const files = fs.readdirSync(dir, { withFileTypes: true });
      for (const file of files) {
        const fullPath = path.join(dir, file.name);
        if (file.isDirectory()) {
          checkDir(fullPath);
        } else if (file.isFile() && /\.(tsx?|jsx?|mjs)$/.test(file.name)) {
          const content = fs.readFileSync(fullPath, "utf-8");
          for (const forbidden of forbiddenPublicPrefixes) {
            assert.ok(
              !content.includes(forbidden),
              `Forbidden public environment variable ${forbidden} found in ${fullPath}`
            );
          }
        }
      }
    };

    checkDir(srcDir);
    console.log("[Security Audit] Verified 0 server secrets leaked with NEXT_PUBLIC_ prefix across src tree.");
  });

  await t.test("2. Verify Client Components Do Not Import Server-Only Auth or Database Engines", () => {
    const clientDir = path.resolve("./src/components");
    const forbiddenImports = [
      "@/lib/db",
      "../lib/db",
      "../../lib/db",
      "bcryptjs",
      "@prisma/client",
    ];

    const checkClientFiles = (dir) => {
      const files = fs.readdirSync(dir, { withFileTypes: true });
      for (const file of files) {
        const fullPath = path.join(dir, file.name);
        if (file.isDirectory()) {
          checkClientFiles(fullPath);
        } else if (file.isFile() && /\.(tsx?|jsx?)$/.test(file.name)) {
          const content = fs.readFileSync(fullPath, "utf-8");
          for (const forbidden of forbiddenImports) {
            assert.ok(
              !content.includes(forbidden),
              `Client component ${fullPath} must not import server engine "${forbidden}"`
            );
          }
        }
      }
    };

    checkClientFiles(clientDir);
    console.log("[Security Audit] Verified client components maintain strict boundary from server engines.");
  });

  await t.test("3. GeminiProvider Policy Governance & Billing Mode Enforcement", async () => {
    // A. Under STRICT_FREE mode, non-free models must be rejected
    const prevMode = process.env.AI_BILLING_MODE;
    const prevFree = process.env.STRICT_FREE_MODE;

    try {
      process.env.AI_BILLING_MODE = "STRICT_FREE";
      process.env.STRICT_FREE_MODE = "true";

      // flash model is allowed
      assert.doesNotThrow(() => {
        GeminiProvider.assertPolicyCompliance("gemini-2.0-flash");
      }, "Free-tier Flash model must be permitted in STRICT_FREE mode");

      // Paid/Ultra model should throw policy violation
      assert.throws(() => {
        GeminiProvider.assertPolicyCompliance("gemini-1.5-pro");
      }, /POLICY_VIOLATION/, "Heavy Pro/Ultra models must be blocked in STRICT_FREE mode");

      // B. Under PROGRAM_CREDITS mode, approved models pass
      process.env.AI_BILLING_MODE = "PROGRAM_CREDITS";
      process.env.STRICT_FREE_MODE = "false";
      process.env.FREE_ONLY = "false";

      assert.doesNotThrow(() => {
        GeminiProvider.assertPolicyCompliance("gemini-1.5-pro");
      }, "Models must be permitted when PROGRAM_CREDITS mode is configured");

      assert.equal(GeminiProvider.getBillingMode(), "PROGRAM_CREDITS");
    } finally {
      process.env.AI_BILLING_MODE = prevMode || "STRICT_FREE";
      process.env.STRICT_FREE_MODE = prevFree || "true";
      process.env.FREE_ONLY = "true";
    }
  });
});
