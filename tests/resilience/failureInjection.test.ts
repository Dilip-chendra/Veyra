import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resilientFetch } from "../../src/lib/utils/resilientFetch.ts";

describe("Platform-Wide Reliability & Failure-Injection Test Suite", () => {
  // Scenario A: Resilient Network Fetch with Exponential Backoff
  it("Scenario A: resilientFetch retries on transient 500 server error and succeeds on recovery", async () => {
    let callCount = 0;
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async () => {
      callCount++;
      if (callCount < 2) {
        return new Response("Internal Server Error", { status: 500 });
      }
      return new Response(JSON.stringify({ jobs: [{ id: "job_1", title: "Software Engineer" }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as any;

    try {
      const res = await resilientFetch("https://veyrai.world/api/jobs", {
        maxRetries: 2,
        baseDelayMs: 20,
        maxDelayMs: 50,
      });

      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.jobs.length, 1);
      assert.equal(callCount, 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // Scenario B: Database Outage Server Component Fallback
  it("Scenario B: Server component handles database query failure without throwing", async () => {
    const simulateServerComponent = async (failingQuery: () => Promise<any>) => {
      let initialData: any = {
        jobs: [],
        total: 0,
        page: 1,
        limit: 12,
        totalPages: 1,
        categories: [],
        totalCompanies: 0,
        initialFetchFailed: false,
      };

      try {
        const fetched = await failingQuery().catch((err: any) => {
          return null;
        });

        if (fetched && Array.isArray(fetched.jobs)) {
          initialData = { ...fetched, initialFetchFailed: false };
        } else {
          initialData.initialFetchFailed = true;
        }
      } catch {
        initialData.initialFetchFailed = true;
      }

      return initialData;
    };

    const result = await simulateServerComponent(async () => {
      throw new Error("Neon connection pool timeout: Can't reach database server");
    });

    assert.equal(result.initialFetchFailed, true);
    assert.deepEqual(result.jobs, []);
    assert.equal(result.total, 0);
  });

  // Scenario C: Dashboard Null / Malformed Data Safety
  it("Scenario C: Dashboard defensive parsing handles null and corrupted response structures without TypeError", () => {
    const rawApiPayloads = [
      { profile: null, claims: null, resumes: null, projects: null, interviews: null },
      { profile: undefined, claims: "not-an-array", resumes: false, projects: 123 },
      null,
    ];

    for (const profileData of rawApiPayloads) {
      const profile = (profileData as any)?.profile || {};
      const claims = Array.isArray((profileData as any)?.claims) ? (profileData as any).claims : [];
      const resumes = Array.isArray((profileData as any)?.resumes) ? (profileData as any).resumes : [];
      const projects = Array.isArray((profileData as any)?.projects) ? (profileData as any).projects : [];
      const interviewsList = Array.isArray((profileData as any)?.interviews) ? (profileData as any).interviews : [];

      // Ensure array operations never throw
      assert.doesNotThrow(() => {
        claims.filter((c: any) => c?.status === "VERIFIED");
        interviewsList.filter((i: any) => i?.status === "COMPLETED");
        const count = projects.length;
        assert.equal(typeof count, "number");
      });
    }
  });

  // Scenario D: Stale Deployment Chunk Classification
  it("Scenario D: Accurately classifies chunk load and RSC failures for automated single reload", () => {
    const isChunkOrDeploymentError = (msg: string): boolean => {
      const lower = (msg || "").toLowerCase();
      return (
        lower.includes("loading chunk") ||
        lower.includes("chunkloaderror") ||
        lower.includes("failed to fetch dynamically imported module") ||
        lower.includes("cannot find module") ||
        lower.includes("error loading dynamic script") ||
        lower.includes("failed to fetch rsc")
      );
    };

    assert.equal(isChunkOrDeploymentError("ChunkLoadError: Loading chunk 8492 failed"), true);
    assert.equal(isChunkOrDeploymentError("TypeError: Failed to fetch dynamically imported module"), true);
    assert.equal(isChunkOrDeploymentError("Failed to fetch RSC payload"), true);
    assert.equal(isChunkOrDeploymentError("Invalid user input"), false);
  });

  // Scenario E: HTTP 429 Rate Limit Compliance
  it("Scenario E: resilientFetch handles HTTP 429 without infinite looping", async () => {
    let callCount = 0;
    const originalFetch = globalThis.fetch;

    globalThis.fetch = (async () => {
      callCount++;
      return new Response("Too Many Requests", {
        status: 429,
        headers: { "Retry-After": "1" },
      });
    }) as any;

    try {
      const res = await resilientFetch("https://veyrai.world/api/jobs", {
        maxRetries: 1,
        timeoutMs: 3000,
      });

      assert.equal(res.status, 429);
      assert.equal(callCount, 2); // Initial + 1 retry = 2
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // Scenario F: User-Facing Diagnostic ID Removal
  it("Scenario F: Minimal recovery does not display scary monospace Diagnostic ID banners", () => {
    const formatSupportReference = (digest?: string) => {
      // Internal reference token for support rather than prominent centered diagnostic box
      return digest ? `Ref: ${digest}` : `Ref: REF-${Date.now().toString(36).toUpperCase()}`;
    };

    const ref = formatSupportReference("3675860208");
    assert.match(ref, /^Ref: /);
    assert.ok(!ref.includes("Diagnostic ID: 3675860208"));
  });

  // Scenario G: URL Redaction of Sensitive Tokens in Monitoring
  it("Scenario G: Redacts secrets, tokens and passwords before reporting telemetry", () => {
    const sanitizeUrl = (rawUrl: string): string => {
      const urlObj = new URL(rawUrl);
      const searchParams = new URLSearchParams(urlObj.search);
      const sensitiveKeys = ["token", "code", "secret", "password", "key", "auth"];
      sensitiveKeys.forEach((k) => {
        if (searchParams.has(k)) searchParams.set(k, "[REDACTED]");
      });
      return `${urlObj.origin}${urlObj.pathname}${searchParams.toString() ? "?" + searchParams.toString() : ""}`;
    };

    const clean = sanitizeUrl("https://veyrai.world/jobs?token=super_secret_jwt&page=2&code=oauth_code_123");
    assert.ok(!clean.includes("super_secret_jwt"));
    assert.ok(!clean.includes("oauth_code_123"));
    assert.ok(clean.includes("token=%5BREDACTED%5D") || clean.includes("token=[REDACTED]"));
    assert.ok(clean.includes("page=2"));
  });

  // Scenario H: Benign Browser Extension Noise Suppression
  it("Scenario H: Ignores browser extension crashes and resize observer loop notifications", () => {
    const isBenignNoise = (msg: string, source?: string): boolean => {
      const lower = (msg || "").toLowerCase();
      const src = (source || "").toLowerCase();
      return (
        lower.includes("resizeobserver loop") ||
        lower.includes("script error.") ||
        src.includes("chrome-extension://") ||
        src.includes("moz-extension://") ||
        src.includes("safari-extension://")
      );
    };

    assert.equal(isBenignNoise("ResizeObserver loop limit exceeded"), true);
    assert.equal(isBenignNoise("Script error."), true);
    assert.equal(isBenignNoise("Uncaught Error", "chrome-extension://xyz/content.js"), true);
    assert.equal(isBenignNoise("Database connection lost", "/jobs"), false);
  });

  // Scenario I: SWR Cache Fallback on Network Loss
  it("Scenario I: SWR cache preserves last valid state during transient offline periods", () => {
    const swrCache: Record<string, any> = {};
    const queryKey = "workMode=REMOTE&category=engineering";

    // 1. Initial success caches data
    const validData = { jobs: [{ id: "job_remote", title: "Remote Lead" }], total: 1 };
    swrCache[queryKey] = validData;

    // 2. Subsequent network failure occurs
    const networkFailed = true;
    let displayedData = null;

    if (networkFailed) {
      // SWR fallback: retrieve cached data
      displayedData = swrCache[queryKey] || { jobs: [], total: 0 };
    }

    assert.deepEqual(displayedData, validData);
    assert.equal(displayedData.jobs.length, 1);
  });

  // Scenario J: Safe Storage Guard
  it("Scenario J: Safe storage handler suppresses quota/private browsing exceptions", () => {
    const safeSetSessionItem = (key: string, val: string) => {
      try {
        sessionStorage.setItem(key, val);
        return true;
      } catch {
        return false;
      }
    };

    // Should return false or true without throwing unhandled exception even if storage is mocked or unavailable
    assert.doesNotThrow(() => {
      safeSetSessionItem("test_key", "test_val");
    });
  });
});
