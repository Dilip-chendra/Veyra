/**
 * IndexNow Service for Veyrai
 * Instantly notifies Bing, Microsoft Copilot, and Yandex when pages are created,
 * updated, or deleted.
 * 
 * Protocol specification: https://www.indexnow.org/documentation
 */

export const INDEXNOW_KEY = "aba0f6d003a7494398d42609ff3e17a7";
export const INDEXNOW_HOST = "veyrai.world";
export const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/IndexNow";

export class IndexNowService {
  /**
   * Submit one or more URLs to IndexNow protocol endpoint.
   */
  public static async submitUrls(urls: string[]): Promise<{
    success: boolean;
    submittedCount: number;
    status: number;
    message: string;
  }> {
    if (!Array.isArray(urls) || urls.length === 0) {
      return { success: false, submittedCount: 0, status: 400, message: "No URLs provided" };
    }

    // Normalize URLs to fully qualified veyrai.world links
    const normalizedUrls = urls.map((u) => {
      if (u.startsWith("http://") || u.startsWith("https://")) {
        return u;
      }
      return `https://${INDEXNOW_HOST}${u.startsWith("/") ? u : `/${u}`}`;
    });

    const payload = {
      host: INDEXNOW_HOST,
      key: INDEXNOW_KEY,
      keyLocation: INDEXNOW_KEY_LOCATION,
      urlList: normalizedUrls,
    };

    try {
      const response = await fetch(INDEXNOW_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/json; charset=utf-8",
        },
        body: JSON.stringify(payload),
      });

      if (response.ok || response.status === 200 || response.status === 202) {
        return {
          success: true,
          submittedCount: normalizedUrls.length,
          status: response.status,
          message: "URLs submitted to IndexNow successfully.",
        };
      }

      const errorText = await response.text().catch(() => "");
      return {
        success: false,
        submittedCount: 0,
        status: response.status,
        message: `IndexNow API returned HTTP ${response.status}: ${errorText}`,
      };
    } catch (error: any) {
      return {
        success: false,
        submittedCount: 0,
        status: 500,
        message: `Network error submitting to IndexNow: ${error?.message || "Unknown error"}`,
      };
    }
  }

  /**
   * Submit a single URL
   */
  public static async submitUrl(url: string) {
    return this.submitUrls([url]);
  }
}
