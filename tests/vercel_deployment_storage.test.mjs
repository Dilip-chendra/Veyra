import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

test("Vercel Deployment Storage Optimization Verification", () => {
  // 1. Verify .vercelignore exists and excludes high-volume non-runtime artifacts
  const vercelIgnorePath = path.resolve(".vercelignore");
  assert.ok(fs.existsSync(vercelIgnorePath), ".vercelignore must exist in the root directory");

  const vercelIgnoreContent = fs.readFileSync(vercelIgnorePath, "utf-8");

  // Verify tests and screenshots exclusion
  assert.match(vercelIgnoreContent, /^tests\//m, "Must ignore tests/ directory");
  assert.match(vercelIgnoreContent, /^\*\.test\.\*/m, "Must ignore *.test.* files");

  // Verify documentation and audit reports exclusion
  assert.match(vercelIgnoreContent, /^\*\.md/m, "Must ignore *.md documentation");
  assert.match(vercelIgnoreContent, /^docs\//m, "Must ignore docs/ directory");
  assert.match(vercelIgnoreContent, /^SEO\//m, "Must ignore SEO/ directory");

  // Verify non-runtime assets exclusion
  assert.match(vercelIgnoreContent, /^assets\//m, "Must ignore assets/ master references");
  assert.match(vercelIgnoreContent, /^scripts\//m, "Must ignore local maintenance scripts/");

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
