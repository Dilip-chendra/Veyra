/**
 * Veyrai Resilient Network Client
 *
 * Provides controlled exponential backoff with jitter for transient failures,
 * automatic request deduplication, AbortController cancellation,
 * and rate-limit compliance without infinite loops.
 */

export interface ResilientFetchOptions extends RequestInit {
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryOnStatusCodes?: number[];
}

const INFLIGHT_REQUESTS = new Map<string, Promise<Response>>();

export async function resilientFetch(
  url: string,
  options: ResilientFetchOptions = {}
): Promise<Response> {
  const {
    timeoutMs = 8000,
    maxRetries = 2,
    baseDelayMs = 400,
    maxDelayMs = 3000,
    retryOnStatusCodes = [500, 502, 503, 504],
    ...fetchOptions
  } = options;

  // Deduplicate GET requests currently in flight
  const method = (fetchOptions.method || "GET").toUpperCase();
  const isGet = method === "GET";
  const dedupeKey = isGet ? `${url}__${JSON.stringify(fetchOptions.headers || {})}` : null;

  if (dedupeKey && INFLIGHT_REQUESTS.has(dedupeKey)) {
    return INFLIGHT_REQUESTS.get(dedupeKey)!.then((res) => res.clone());
  }

  const executeRequest = async (): Promise<Response> => {
    let attempt = 0;

    while (true) {
      attempt++;
      const controller = new AbortController();
      let isTimedOut = false;

      const timeoutId = setTimeout(() => {
        isTimedOut = true;
        controller.abort();
      }, timeoutMs);

      // Chain incoming signal if caller provided one
      const callerSignal = fetchOptions.signal;
      const onCallerAbort = () => controller.abort();
      if (callerSignal) {
        if (callerSignal.aborted) {
          clearTimeout(timeoutId);
          controller.abort();
        } else {
          callerSignal.addEventListener("abort", onCallerAbort);
        }
      }

      try {
        const response = await fetch(url, {
          ...fetchOptions,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);
        if (callerSignal) callerSignal.removeEventListener("abort", onCallerAbort);

        // Check if rate limited (HTTP 429)
        if (response.status === 429) {
          const retryAfterSec = Number(response.headers.get("Retry-After")) || 2;
          console.warn(`[resilientFetch] HTTP 429 rate limit encountered for ${url}. Waiting ${retryAfterSec}s...`);
          if (attempt <= maxRetries) {
            await new Promise((r) => setTimeout(r, Math.min(retryAfterSec * 1000, 5000)));
            continue;
          }
          return response;
        }

        // Check if status is a retryable server error
        if (retryOnStatusCodes.includes(response.status) && attempt <= maxRetries) {
          // Calculate jittered exponential backoff: base * 2^attempt ± 20% jitter
          const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
          const jitter = expDelay * (0.8 + Math.random() * 0.4);
          console.warn(`[resilientFetch] Transient HTTP ${response.status} for ${url}. Retrying attempt ${attempt}/${maxRetries} after ${Math.round(jitter)}ms...`);
          await new Promise((r) => setTimeout(r, jitter));
          continue;
        }

        return response;
      } catch (err: any) {
        clearTimeout(timeoutId);
        if (callerSignal) callerSignal.removeEventListener("abort", onCallerAbort);

        // If explicitly aborted by caller (e.g. user typed next character), throw immediately without retries
        if (callerSignal?.aborted) {
          throw err;
        }

        const isNetworkOrTimeout =
          isTimedOut ||
          err.name === "AbortError" ||
          err.name === "TypeError" ||
          err.message?.includes("fetch failed") ||
          err.message?.includes("network");

        if (isNetworkOrTimeout && attempt <= maxRetries) {
          const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
          const jitter = expDelay * (0.8 + Math.random() * 0.4);
          console.warn(`[resilientFetch] Network error "${err.message}" for ${url}. Retrying attempt ${attempt}/${maxRetries} after ${Math.round(jitter)}ms...`);
          await new Promise((r) => setTimeout(r, jitter));
          continue;
        }

        throw err;
      }
    }
  };

  if (dedupeKey) {
    const promise = executeRequest().finally(() => {
      INFLIGHT_REQUESTS.delete(dedupeKey);
    });
    INFLIGHT_REQUESTS.set(dedupeKey, promise);
    return promise.then((res) => res.clone());
  }

  return executeRequest();
}
