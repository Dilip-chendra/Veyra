import crypto from "crypto";

export type IndexingNotificationType = "URL_UPDATED" | "URL_DELETED";

export interface IndexingResponse {
  success: boolean;
  type?: IndexingNotificationType;
  url?: string;
  notifyTime?: string;
  error?: string;
  status?: number;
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
   * Obtains a signed OAuth2 access token for Google Indexing API.
   * Caches token until 5 minutes before expiry.
   */
  private static async getAccessToken(): Promise<string | null> {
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
   * Publishes an indexing notification (URL_UPDATED or URL_DELETED) to Google Indexing API.
   * Google Indexing API policy requires that this API ONLY be used for JobPosting or BroadcastEvent pages.
   */
  public static async notifyUrl(
    url: string,
    type: IndexingNotificationType
  ): Promise<IndexingResponse> {
    const canonicalUrl = url.trim();

    // Safety guard: only allow job URLs
    if (!canonicalUrl.includes("/jobs/")) {
      return {
        success: false,
        error: "Google Indexing API is strictly reserved for JobPosting URLs. Non-job URL rejected.",
      };
    }

    const token = await this.getAccessToken();
    if (!token) {
      return {
        success: false,
        error: "Credentials missing or OAuth2 token unavailable",
      };
    }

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

      if (!res.ok) {
        console.warn(
          `[GoogleIndexingService] Notification failed for ${canonicalUrl} (${type}, HTTP ${res.status}): ${bodyText}`
        );
        return {
          success: false,
          type,
          url: canonicalUrl,
          status: res.status,
          error: data?.error?.message || bodyText,
        };
      }

      console.log(
        `[GoogleIndexingService] Success: ${type} sent for ${canonicalUrl} at ${data?.urlNotificationMetadata?.latestUpdate?.notifyTime || new Date().toISOString()}`
      );

      return {
        success: true,
        type,
        url: canonicalUrl,
        notifyTime: data?.urlNotificationMetadata?.latestUpdate?.notifyTime || new Date().toISOString(),
        status: res.status,
      };
    } catch (err: any) {
      console.error(`[GoogleIndexingService] Network error sending notification for ${canonicalUrl}:`, err.message);
      return {
        success: false,
        type,
        url: canonicalUrl,
        error: err.message,
        status: 500,
      };
    }
  }

  /**
   * Convinience method for notifying that a job was published or materially updated.
   */
  public static async notifyJobUpdated(slug: string, baseUrl = "https://veyrai.world"): Promise<IndexingResponse> {
    const fullUrl = `${baseUrl.replace(/\/$/, "")}/jobs/${slug}`;
    return this.notifyUrl(fullUrl, "URL_UPDATED");
  }

  /**
   * Convinience method for notifying that a job was deleted, filled, or permanently removed.
   */
  public static async notifyJobDeleted(slug: string, baseUrl = "https://veyrai.world"): Promise<IndexingResponse> {
    const fullUrl = `${baseUrl.replace(/\/$/, "")}/jobs/${slug}`;
    return this.notifyUrl(fullUrl, "URL_DELETED");
  }

  /**
   * Retrieves notification metadata status for a given Job URL.
   */
  public static async getNotificationStatus(url: string): Promise<any> {
    const token = await this.getAccessToken();
    if (!token) return null;

    try {
      const res = await fetch(`${this.METADATA_ENDPOINT}?url=${encodeURIComponent(url.trim())}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }
}
