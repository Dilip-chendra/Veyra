import assert from "node:assert/strict";
import test from "node:test";
import { GitHubService } from "../src/lib/services/githubService.ts";
import { resolveCanonicalRole } from "../src/lib/knowledge-bank/roleCatalog.ts";
import { getKnowledgeBankV2Summary } from "../src/lib/knowledge-bank/specializedV2.ts";

test("GitHubService.parseGitHubInput normalizes usernames, profile URLs, repo URLs, and blocks non-GitHub SSRF hosts", () => {
  assert.deepEqual(GitHubService.parseGitHubInput("https://github.com/Dilip-chendra"), {
    kind: "user",
    owner: "Dilip-chendra",
    normalizedUrl: "https://github.com/Dilip-chendra",
  });
  assert.deepEqual(GitHubService.parseGitHubInput("https://github.com/Dilip-chendra?tab=repositories"), {
    kind: "user",
    owner: "Dilip-chendra",
    normalizedUrl: "https://github.com/Dilip-chendra",
  });
  assert.deepEqual(GitHubService.parseGitHubInput("@Dilip-chendra"), {
    kind: "user",
    owner: "Dilip-chendra",
    normalizedUrl: "https://github.com/Dilip-chendra",
  });
  assert.deepEqual(GitHubService.parseGitHubInput("https://github.com/Dilip-chendra/AI-Business-Builder"), {
    kind: "repo",
    owner: "Dilip-chendra",
    repo: "AI-Business-Builder",
    normalizedUrl: "https://github.com/Dilip-chendra/AI-Business-Builder",
  });
  assert.deepEqual(GitHubService.parseGitHubInput("Dilip-chendra/AI-Business-Builder.git"), {
    kind: "repo",
    owner: "Dilip-chendra",
    repo: "AI-Business-Builder",
    normalizedUrl: "https://github.com/Dilip-chendra/AI-Business-Builder",
  });

  // SSRF / arbitrary external hosts & path traversals return null safely
  assert.equal(GitHubService.parseGitHubInput("https://evil.internal/Dilip-chendra/AI-Business-Builder"), null);
  assert.equal(GitHubService.parseGitHubInput("http://169.254.169.254/latest/meta-data"), null);
  assert.equal(GitHubService.parseGitHubInput("http://127.0.0.1:8080/owner/repo"), null);
  assert.equal(GitHubService.parseGitHubInput("https://github.com/../../etc/passwd"), null);
});

test("resolveCanonicalRole differentiates engineering, AI, frontend, and product management tracks", () => {
  const ai = resolveCanonicalRole("AI Engineer");
  const fe = resolveCanonicalRole("Frontend Developer");
  const pm = resolveCanonicalRole("Product Manager");
  assert.notEqual(ai.slug, fe.slug);
  assert.notEqual(ai.slug, pm.slug);
  assert.equal(ai.isCodingRole, true);
  assert.equal(fe.isCodingRole, true);
  assert.equal(pm.isCodingRole, false);
});

test("Knowledge Infrastructure V2 inventory enforces commercial-safe licensing across all 5 engines", () => {
  const v2 = getKnowledgeBankV2Summary();
  assert.equal(v2.allSourcesCommercialPermitted, true);
  assert.ok(v2.v2SpecializedCount >= 9);
  assert.ok(v2.v2ByEngine.CORE >= 1);
  assert.ok(v2.v2ByEngine.RECALL >= 1);
  assert.ok(v2.v2ByEngine.SHIFT >= 1);
  assert.ok(v2.v2ByEngine.FORK >= 1);
  assert.ok(v2.v2ByEngine.INTEGRITY >= 1);
});
