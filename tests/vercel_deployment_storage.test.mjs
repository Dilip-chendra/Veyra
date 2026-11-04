import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Vercel Deployment Storage Optimization Verification", () => {
  // 1. Verify .vercelignore exists and excludes high-volume non-runtime artifacts
  const vercelIgnorePath = path.resolve(".vercelignore");
  assert.ok(fs.existsSync(vercelIgnorePath), ".vercelignore must exist in the root directory");

  const vercelIgnoreContent = fs.readFileSync(vercelIgnorePath, "utf-8");

  // Safeguards for application source directories
  assert.match(vercelIgnoreContent, /!src\/\*\*/, "Must whitelist src/** in .vercelignore");
  assert.match(vercelIgnoreContent, /!public\/\*\*/, "Must whitelist public/** in .vercelignore");
  assert.match(vercelIgnoreContent, /!prisma\/\*\*/, "Must whitelist prisma/** in .vercelignore");

  // Verify rules are anchored to root with leading slashes so they NEVER match src/components/seo or other code
  assert.match(vercelIgnoreContent, /^\/SEO\//m, "SEO rule must be anchored with leading slash /SEO/");
  assert.match(vercelIgnoreContent, /^\/docs\//m, "docs rule must be anchored with leading slash /docs/");
  assert.match(vercelIgnoreContent, /^\/tests\//m, "tests rule must be anchored with leading slash /tests/");

  // Verify JsonLd exists in src/components/seo/
  const jsonLdPath = path.resolve("src/components/seo/JsonLd.tsx");
  assert.ok(fs.existsSync(jsonLdPath), "src/components/seo/JsonLd.tsx must exist");

  // 2. Verify root duplicate video file is removed from git tracking
  const rootMp4Path = path.resolve("gemini_generated_video_26e73ed5.mp4");
  assert.ok(!fs.existsSync(rootMp4Path), "Root duplicate video file must not exist in workspace root");

  // 3. Verify public preview video remains intact
  const publicVideoPath = path.resolve("public/videos/veyra_preview.mp4");
  assert.ok(fs.existsSync(publicVideoPath), "public/videos/veyra_preview.mp4 must remain intact for the landing page");

  // 4. Verify next.config.mjs tracing and compression
  const nextConfigPath = path.resolve("next.config.mjs");
  const nextConfig = fs.readFileSync(nextConfigPath, "utf-8");
  assert.match(nextConfig, /compress:\s*true/, "next.config.mjs must enable compression");
  assert.match(nextConfig, /outputFileTracingExcludes/, "next.config.mjs must configure outputFileTracingExcludes");
  assert.match(nextConfig, /optimizePackageImports/, "next.config.mjs must configure optimizePackageImports");
});
