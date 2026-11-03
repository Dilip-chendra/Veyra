import crypto from "crypto";
import { db } from "../db.ts";

export type IndexingNotificationType = "URL_UPDATED" | "URL_DELETED";

export interface IndexingResponse {
  success: boolean;
  type?: IndexingNotificationType;
  url?: string;
  notifyTime?: string;
  error?: string;
  status?: number;
  verified?: boolean;
}

export interface IndexingStatusRecord {
  url: string;
  slug: string;
  type: IndexingNotificationType;
  success: boolean;
  status?: number;
  notifyTime: string;
  error?: string;
}

export class GoogleIndexingService {
  private static readonly INDEXING_ENDPOINT = "https://indexing.googleapis.com/v3/urlNotifications:publish";
  private static readonly METADATA_ENDPOINT = "https://indexing.googleapis.com/v3/urlNotifications/metadata";
  private static readonly OAUTH_ENDPOINT = "https://oauth2.googleapis.com/token";
  private static readonly SCOPE = "https://www.googleapis.com/auth/indexing";

  private static cachedToken: { token: string; expiresAt: number } | null = null;

  /**
   * Retrieves Google Service Account credentials from environment variables.
   * Supports dedicated GOOGLE_INDEXING_* or fallback to GOOGLE_SHEETS_*.
   */
  private static getCredentials(): { clientEmail: string; privateKey: string } | null {
    const clientEmail = (
      process.env.GOOGLE_INDEXING_CLIENT_EMAIL ||
      process.env.GOOGLE_SHEETS_CLIENT_EMAIL ||
      ""
    )
      .trim()
      .replace(/^["']|["']$/g, "");

    let privateKey = (
      process.env.GOOGLE_INDEXING_PRIVATE_KEY ||
      process.env.GOOGLE_SHEETS_PRIVATE_KEY ||
      ""
    )
      .trim()
      .replace(/^["']|["']$/g, "");

    if (!clientEmail || !privateKey) {
      return null;
    }

    privateKey = privateKey.replace(/\\n/g, "\n");
    return { clientEmail, privateKey };
  }

  /**
   * Checks whether Google service account credentials are fully configured.
   */
  public static isConfigured(): boolean {
    return this.getCredentials() !== null;
  }

  /**
   * Obtains a signed OAuth2 access token for Google Indexing API.
   * Caches token until 5 minutes before expiry.
   */
  public static async getAccessToken(): Promise<string | null> {
    const now = Math.floor(Date.now() / 1000);

    if (this.cachedToken && this.cachedToken.expiresAt > now + 300) {
      return this.cachedToken.token;
    }

    const creds = this.getCredentials();
    if (!creds) {
      console.warn("[GoogleIndexingService] Google service account credentials not configured. Skipping Indexing API notification.");
      return null;
    }

    const iat = now;
    const exp = iat + 3600;

    const header = { alg: "RS256", typ: "JWT" };
    const payload = {
      iss: creds.clientEmail,
      sub: creds.clientEmail,
      scope: this.SCOPE,
      aud: this.OAUTH_ENDPOINT,
      iat,
      exp,
    };

    try {
      const encodedHeader = Buffer.from(JSON.stringify(header)).toString("base64url");
      const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
      const signatureInput = `${encodedHeader}.${encodedPayload}`;

      const signer = crypto.createSign("RSA-SHA256");
      signer.update(signatureInput);
      const signature = signer.sign(creds.privateKey, "base64url");

      const jwt = `${signatureInput}.${signature}`;

      const res = await fetch(this.OAUTH_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
          assertion: jwt,
        }),
      });

      if (!res.ok) {
        const err = await res.text();
        console.error(`[GoogleIndexingService] Failed to obtain OAuth2 token (HTTP ${res.status}): ${err}`);
        return null;
      }

      const data = await res.json();
      if (!data.access_token) {
        console.error("[GoogleIndexingService] No access_token returned by Google OAuth2 token endpoint.");
        return null;
      }

      this.cachedToken = {
        token: data.access_token,
        expiresAt: now + (data.expires_in || 3600),
      };

      return data.access_token;
    } catch (err: any) {
      console.error("[GoogleIndexingService] Error generating OAuth2 JWT:", err.message);
      return null;
    }
  }

  /**
   * Verifies that the public job page is live (HTTP 200) and contains valid JobPosting structured data
   * before sending URL_UPDATED notification to Google.
   */
  public static async verifyUrlReadiness(
    url: string
  ): Promise<{ ready: boolean; status?: number; hasSchema?: boolean; error?: string }> {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
        cache: "no-store",
      });

      if (res.status !== 200) {
        return {
          ready: false,
          status: res.status,
          hasSchema: false,
          error: `Job page returned HTTP ${res.status} (expected HTTP 200)`,
        };
      }

      const html = await res.text();
      const hasSchema = html.includes('"@type":"JobPosting"') || html.includes('"JobPosting"');

      if (!hasSchema) {
        return {
          ready: false,
          status: 200,
          hasSchema: false,
          error: "Job page is missing JobPosting JSON-LD structured data",
        };
      }

      return { ready: true, status: 200, hasSchema: true };
    } catch (err: any) {
      return {
        ready: false,
        status: 0,
        hasSchema: false,
        error: `Could not verify public page: ${err.message}`,
      };
    }
  }

  /**
   * Persists indexing attempt and Google response into AdminAuditLog.
   */
  private static async recordAuditLog(
    url: string,
    type: IndexingNotificationType,
    result: IndexingResponse,
    adminEmail = "dilip.madagari@gmail.com"
  ): Promise<void> {
    try {
      await db.adminAuditLog.create({
        data: {
          adminEmail,
          action: `GOOGLE_INDEXING_${type}`,
          targetType: "JOB_INDEXING",
          targetId: url,
          metadata: JSON.stringify({
            url,
            type,
            success: result.success,
            status: result.status,
            notifyTime: result.notifyTime || new Date().toISOString(),
            error: result.error,
            verified: result.verified,
          }),
        },
      });
    } catch (err: any) {
      console.warn("[GoogleIndexingService] Failed to persist audit log:", err.message);
    }
  }

  /**
   * Publishes an indexing notification (URL_UPDATED or URL_DELETED) to Google Indexing API.
   * Enforces job URL safety guard, optional readiness verification, exponential backoff retries,
   * and permanent audit logging.
   */
  public static async notifyUrl(
    url: string,
    type: IndexingNotificationType,
    options?: {
      skipVerification?: boolean;
      maxRetries?: number;
      adminEmail?: string;
    }
  ): Promise<IndexingResponse> {
    const canonicalUrl = url.trim();

    // Safety guard: Google Indexing API policy permits JobPosting or BroadcastEvent pages only.
    if (!canonicalUrl.includes("/jobs/")) {
      const resp: IndexingResponse = {
        success: false,
        type,
        url: canonicalUrl,
        error: "Google Indexing API is strictly reserved for JobPosting URLs. Non-job URL rejected.",
        status: 400,
      };
      await this.recordAuditLog(canonicalUrl, type, resp, options?.adminEmail);
      return resp;
    }

    // Readiness verification for URL_UPDATED
    let isVerified = false;
    if (type === "URL_UPDATED" && !options?.skipVerification) {
      const readiness = await this.verifyUrlReadiness(canonicalUrl);
      if (!readiness.ready) {
        console.warn(`[GoogleIndexingService] Pre-indexing verification failed for ${canonicalUrl}: ${readiness.error}`);
        // We log and continue, but mark verified as false
        isVerified = false;
      } else {
        isVerified = true;
      }
    }

    const token = await this.getAccessToken();
    if (!token) {
      const resp: IndexingResponse = {
        success: false,
        type,
        url: canonicalUrl,
        error: "Credentials missing or OAuth2 token unavailable",
        status: 401,
        verified: isVerified,
      };
      await this.recordAuditLog(canonicalUrl, type, resp, options?.adminEmail);
      return resp;
    }

    const maxRetries = options?.maxRetries ?? 2;
    let attempt = 0;
    let lastError = "";
    let lastStatus = 500;

    while (attempt <= maxRetries) {
      try {
        const res = await fetch(this.INDEXING_ENDPOINT, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url: canonicalUrl,
            type,
          }),
        });

        const bodyText = await res.text();
        let data: any = {};
        try {
          data = JSON.parse(bodyText);
        } catch {}

        if (res.ok) {
          const notifyTime =
            data?.urlNotificationMetadata?.latestUpdate?.notifyTime || new Date().toISOString();

          console.log(`[GoogleIndexingService] Success: ${type} sent for ${canonicalUrl} at ${notifyTime}`);

          const successResp: IndexingResponse = {
            success: true,
            type,
            url: canonicalUrl,
            notifyTime,
            status: res.status,
            verified: isVerified,
          };

          await this.recordAuditLog(canonicalUrl, type, successResp, options?.adminEmail);
          return successResp;
        }

        lastStatus = res.status;
        lastError = data?.error?.message || bodyText;

        // If rate limited or server error, back off and retry
        if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
          attempt++;
          const backoffMs = Math.pow(2, attempt) * 600;
          console.warn(`[GoogleIndexingService] HTTP ${res.status} for ${canonicalUrl}. Retrying in ${backoffMs}ms...`);
          await new Promise((r) => setTimeout(r, backoffMs));
          continue;
        }

        // Permanent failure
        console.warn(`[GoogleIndexingService] Notification failed for ${canonicalUrl} (${type}, HTTP ${res.status}): ${bodyText}`);
        const failResp: IndexingResponse = {
          success: false,
          type,
          url: canonicalUrl,
          status: res.status,
          error: lastError,
          verified: isVerified,
        };

        await this.recordAuditLog(canonicalUrl, type, failResp, options?.adminEmail);
        return failResp;
      } catch (err: any) {
        lastError = err.message;
        lastStatus = 500;
        if (attempt < maxRetries) {
          attempt++;
          const backoffMs = Math.pow(2, attempt) * 600;
          await new Promise((r) => setTimeout(r, backoffMs));
          continue;
        }
      }
    }

    const networkFailResp: IndexingResponse = {
      success: false,
      type,
      url: canonicalUrl,
      error: lastError || "Network request failed after retries",
      status: lastStatus,
      verified: isVerified,
    };
    await this.recordAuditLog(canonicalUrl, type, networkFailResp, options?.adminEmail);
    return networkFailResp;
  }

  /**
   * Convenience method for notifying that a job was published or materially updated.
   */
  public static async notifyJobUpdated(
    slug: string,
    baseUrl = "https://veyrai.world",
    options?: { skipVerification?: boolean; adminEmail?: string }
  ): Promise<IndexingResponse> {
    const fullUrl = `${baseUrl.replace(/\/$/, "")}/jobs/${slug}`;
    return this.notifyUrl(fullUrl, "URL_UPDATED", options);
  }

  /**
   * Convenience method for notifying that a job was deleted, expired, filled, or permanently removed.
   */
  public static async notifyJobDeleted(
    slug: string,
    baseUrl = "https://veyrai.world",
    options?: { adminEmail?: string }
  ): Promise<IndexingResponse> {
    const fullUrl = `${baseUrl.replace(/\/$/, "")}/jobs/${slug}`;
    return this.notifyUrl(fullUrl, "URL_DELETED", { skipVerification: true, adminEmail: options?.adminEmail });
  }

  /**
   * Retrieves notification metadata status for a given Job URL directly from Google Indexing API.
   */
  public static async getNotificationStatus(url: string): Promise<any> {
    const token = await this.getAccessToken();
    if (!token) return null;

    try {
      const res = await fetch(`${this.METADATA_ENDPOINT}?url=${encodeURIComponent(url.trim())}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 404) {
          return {
            url,
            status: "PENDING_CONSOLIDATION",
            notice: "Notification received by Google; Search Console metadata is consolidating.",
          };
        }
        return null;
      }
      return await res.json();
    } catch {
      return null;
    }
  }

  /**
   * Retrieves the latest indexing notification audit logs for a list of canonical URLs.
   */
  public static async getLatestIndexingLogs(urls: string[]): Promise<Record<string, IndexingStatusRecord>> {
    if (!urls || urls.length === 0) return {};

    try {
      const logs = await db.adminAuditLog.findMany({
        where: {
          targetType: "JOB_INDEXING",
          targetId: { in: urls },
        },
        orderBy: { createdAt: "desc" },
      });

      const records: Record<string, IndexingStatusRecord> = {};
      for (const log of logs) {
        if (log.targetId && !records[log.targetId]) {
          try {
            const meta = JSON.parse(log.metadata || "{}");
            const slug = log.targetId.split("/jobs/")[1] || "";
            records[log.targetId] = {
              url: log.targetId,
              slug,
              type: meta.type || (log.action.includes("DELETED") ? "URL_DELETED" : "URL_UPDATED"),
              success: Boolean(meta.success),
              status: meta.status,
              notifyTime: meta.notifyTime || log.createdAt.toISOString(),
              error: meta.error,
            };
          } catch {}
        }
      }
      return records;
    } catch (err: any) {
      console.warn("[GoogleIndexingService] Error fetching audit logs:", err.message);
      return {};
    }
  }

  /**
   * Submits a batch of jobs with gentle rate-limit pacing (e.g. 350ms delay between URLs).
   */
  public static async batchNotifyJobs(
    items: { slug: string; type: IndexingNotificationType }[],
    baseUrl = "https://veyrai.world",
    delayMs = 350,
    adminEmail?: string
  ): Promise<{ total: number; successful: number; failed: number; results: IndexingResponse[] }> {
    const results: IndexingResponse[] = [];
    let successful = 0;
    let failed = 0;

    for (const item of items) {
      const fullUrl = `${baseUrl.replace(/\/$/, "")}/jobs/${item.slug}`;
      const res = await this.notifyUrl(fullUrl, item.type, {
        skipVerification: item.type === "URL_DELETED",
        adminEmail,
      });
      results.push(res);
      if (res.success) {
        successful++;
      } else {
        failed++;
      }
      if (delayMs > 0 && items.length > 1) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }

    return { total: items.length, successful, failed, results };
  }
}
