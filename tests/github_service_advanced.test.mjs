import test from "node:test";
import assert from "node:assert/strict";
import { GitHubService } from "../src/lib/services/githubService.ts";

test("GitHubService: URL validation accepts legitimate public GitHub URLs", () => {
  const valid1 = GitHubService.validateAndParseUrl("https://github.com/facebook/react");
  assert.deepEqual(valid1, { owner: "facebook", repo: "react" });

  const valid2 = GitHubService.validateAndParseUrl("https://github.com/octocat/Hello-World.git");
  assert.deepEqual(valid2, { owner: "octocat", repo: "Hello-World" });

  const valid3 = GitHubService.validateAndParseUrl("vercel/next.js");
  assert.deepEqual(valid3, { owner: "vercel", repo: "next.js" });
});

test("GitHubService: Rejects SSRF attempts, non-GitHub hosts, and malicious strings", () => {
  // SSRF attempts
  assert.equal(GitHubService.validateAndParseUrl("http://localhost/repo"), null);
  assert.equal(GitHubService.validateAndParseUrl("http://127.0.0.1/admin"), null);
  assert.equal(GitHubService.validateAndParseUrl("http://169.254.169.254/latest/meta-data"), null);
  assert.equal(GitHubService.validateAndParseUrl("https://10.0.0.1/secret"), null);
  assert.equal(GitHubService.validateAndParseUrl("https://192.168.1.1/test"), null);
  assert.equal(GitHubService.validateAndParseUrl("https://evil.com/fake/repo"), null);

  // Path traversal attempts
  assert.equal(GitHubService.validateAndParseUrl("https://github.com/../../etc/passwd"), null);
  assert.equal(GitHubService.validateAndParseUrl(""), null);
  assert.equal(GitHubService.validateAndParseUrl("not-a-repo"), null);
});

test("GitHubService: Gracefully reports private or unavailable repositories without crashing", async () => {
  // Query a non-existent or private repo
  const result = await GitHubService.analyzeRepository("https://github.com/veyrai-internal-tests/nonexistent-private-xyz-999");
  assert.ok(result.isUnavailableOrPrivate);
  assert.ok(result.defenseQuestions.length >= 3);
  assert.ok(result.statusMessage?.includes("private or unavailable"));
});
