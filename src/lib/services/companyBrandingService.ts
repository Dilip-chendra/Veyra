import crypto from "crypto";

export interface DiscoveredCompanyInfo {
  name?: string;
  domain?: string;
  websiteUrl?: string;
  logoUrl?: string;
  logoSourceType?: "job_structured_data" | "official_website" | "favicon" | "manual";
  logoSourceUrl?: string;
  logoStatus: "FOUND" | "NOT_FOUND";
  description?: string;
  industry?: string;
  headquarters?: string;
  linkedinUrl?: string;
}

export interface BrandingDiscoveryResult {
  success: boolean;
  company: DiscoveredCompanyInfo;
  atsDetected: boolean;
  confidence: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  message: string;
}

const KNOWN_ATS_DOMAINS = [
  "greenhouse.io",
  "lever.co",
  "myworkdayjobs.com",
  "smartrecruiters.com",
  "ashbyhq.com",
  "icims.com",
  "jobvite.com",
  "recruitee.com",
  "bamboohr.com",
  "workable.com",
  "applytojob.com",
  "rippling-ats.com",
  "pinpointhq.com",
  "teamtailor.com",
  "breezy.hr",
  "taleo.net",
  "brassring.com",
  "successfactors.com",
];

const TWO_PART_TLDS = new Set([
  "co.uk", "org.uk", "me.uk", "ltd.uk",
  "com.sg", "edu.sg", "gov.sg", "org.sg",
  "co.in", "org.in", "net.in", "ac.in", "gov.in", "gen.in", "res.in",
  "com.au", "net.au", "org.au", "edu.au",
  "co.nz", "net.nz", "org.nz",
  "co.jp", "ne.jp", "ac.jp", "go.jp",
  "co.kr", "ne.kr", "re.kr",
  "com.br", "net.br", "org.br",
  "com.mx", "org.mx", "edu.mx",
  "co.za", "org.za", "net.za",
  "com.hk", "org.hk", "edu.hk",
  "com.tw", "org.tw", "club.tw",
  "com.my", "org.my", "net.my",
  "co.id", "or.id", "ac.id",
  "com.ph", "org.ph", "net.ph",
]);

const PRIVATE_IP_RANGES = [
  /^127\./, // 127.0.0.0/8
  /^10\./, // 10.0.0.0/8
  /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // 172.16.0.0/12
  /^192\.168\./, // 192.168.0.0/16
  /^169\.254\./, // 169.254.0.0/16 (Link Local / Cloud Metadata)
  /^0\./,
  /^::1$/, // IPv6 loopback
  /^fc00:/i, // IPv6 Unique Local
  /^fe80:/i, // IPv6 Link-Local
];

export function getCompanyInitials(name: string): string {
  if (!name || !name.trim()) return "CO";
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    const single = words[0];
    return single.slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

export class CompanyBrandingService {
  /**
   * SSRF Protection: Checks if an IP is in a private, loopback, or metadata range.
   */
  private static isPrivateIp(ip: string): boolean {
    const trimmed = ip.trim();
    return PRIVATE_IP_RANGES.some((regex) => regex.test(trimmed));
  }

  /**
   * SSRF Protection: Validates the target URL and performs DNS resolution
   * to ensure requests do not access localhost, internal networks, or metadata servers.
   */
  public static async validateSafeUrl(urlString: string): Promise<{ valid: boolean; error?: string; url?: URL }> {
    try {
      const parsed = new URL(urlString.trim());

      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { valid: false, error: "Only HTTP and HTTPS protocols are allowed." };
      }

      const hostname = parsed.hostname.toLowerCase();

      if (
        hostname === "localhost" ||
        hostname.endsWith(".localhost") ||
        hostname === "127.0.0.1" ||
        hostname === "0.0.0.0" ||
        hostname === "::1" ||
        hostname === "169.254.169.254" ||
        hostname.endsWith(".internal") ||
        hostname.endsWith(".local")
      ) {
        return { valid: false, error: "Access to private or local hostnames is strictly prohibited." };
      }

      // Resolve DNS to verify IP address (Node dns/promises with Cloudflare DoH fallback for Workers)
      const addresses: string[] = [];
      let dnsResolved = false;
      let dnsNotFound = false;
      try {
        const dnsMod = await import("dns/promises");
        if (dnsMod && typeof dnsMod.lookup === "function") {
          try {
            const lookupResult = await dnsMod.lookup(hostname, { all: true });
            for (const entry of lookupResult) {
              addresses.push(entry.address);
            }
            dnsResolved = true;
          } catch (lookupErr: any) {
            const code = lookupErr?.code;
            if (code === "ENOTFOUND" || code === "EAI_NONAME" || code === "ENODATA") {
              dnsNotFound = true;
              dnsResolved = true;
            }
          }
        }
      } catch {
        // Cloudflare Workers workerd does not expose full dns.lookup; use DoH below
      }

      if (dnsNotFound) {
        return { valid: false, error: "Target domain could not be resolved in DNS." };
      }

      if (!dnsResolved) {
        try {
          const dohRes = await fetch(
            `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=A`,
            {
              headers: { Accept: "application/dns-json" },
              signal: AbortSignal.timeout(4000),
            }
          );
          if (dohRes.ok) {
            const dohJson = (await dohRes.json()) as { Status?: number; Answer?: Array<{ data?: string; type?: number }> };
            for (const ans of dohJson.Answer || []) {
              if (ans.type === 1 && ans.data) {
                addresses.push(ans.data);
              }
            }
            if (dohJson.Status === 3 || (Array.isArray(dohJson.Answer) && dohJson.Answer.length === 0)) {
              return { valid: false, error: "Target domain could not be resolved in DNS." };
            }
          }
        } catch {
          // If DoH check is unavailable, hostname/IP literal checks above still enforce private-range blocking
        }
      }

      for (const addr of addresses) {
        if (this.isPrivateIp(addr)) {
          return { valid: false, error: "Target host resolves to a private or reserved network IP address." };
        }
      }

      return { valid: true, url: parsed };
    } catch (e: any) {
      return { valid: false, error: `Invalid URL: ${e.message}` };
    }
  }

  /**
   * Fetches public web content safely with timeouts, size limits, and manual redirect validation.
   */
  public static async safeFetch(
    targetUrl: string,
    maxRedirects = 4
  ): Promise<{ ok: boolean; status: number; text: string; finalUrl: string } | null> {
    let currentUrl = targetUrl;
    let redirectsCount = 0;

    while (redirectsCount <= maxRedirects) {
      const validation = await this.validateSafeUrl(currentUrl);
      if (!validation.valid || !validation.url) {
        console.warn(`[safeFetch] SSRF validation rejected URL: ${currentUrl} (${validation.error})`);
        return null;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);

      try {
        const response = await fetch(currentUrl, {
          method: "GET",
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 (compatible; VeyraiBot/1.0)",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
          },
          redirect: "manual",
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        // Handle Redirects
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get("location");
          if (!location) return null;
          currentUrl = new URL(location, currentUrl).toString();
          redirectsCount++;
          continue;
        }

        if (!response.ok) {
          return { ok: false, status: response.status, text: "", finalUrl: currentUrl };
        }

        // Check content size (max 5MB)
        const contentLength = response.headers.get("content-length");
        if (contentLength && parseInt(contentLength, 10) > 5 * 1024 * 1024) {
          console.warn(`[safeFetch] Content-length exceeded 5MB: ${contentLength}`);
          return null;
        }

        const text = await response.text();
        return { ok: true, status: response.status, text, finalUrl: currentUrl };
      } catch (err: any) {
        clearTimeout(timeoutId);
        console.warn(`[safeFetch] Request error for ${currentUrl}:`, err.message);
        return null;
      }
    }

    return null;
  }

  /**
   * Checks if a domain belongs to a third-party ATS / job board platform.
   */
  public static isAtsDomain(hostname: string): boolean {
    const lower = hostname.toLowerCase();
    return KNOWN_ATS_DOMAINS.some((ats) => lower === ats || lower.endsWith(`.${ats}`));
  }

  /**
   * Extracts the root apex domain (e.g. "careers.carousell.com" -> "carousell.com",
   * "jobs.barclays.co.uk" -> "barclays.co.uk", "www.amazon.jobs" -> "amazon.jobs").
   */
  public static extractRootDomain(hostnameOrUrl?: string): string {
    if (!hostnameOrUrl) return "";
    let host = String(hostnameOrUrl).trim().toLowerCase();
    try {
      if (host.includes("://")) {
        host = new URL(host).hostname.toLowerCase();
      }
    } catch {}
    host = host.replace(/^www\./, "");
    const parts = host.split(".").filter(Boolean);
    if (parts.length <= 2) return host;
    const lastTwo = parts.slice(-2).join(".");
    if (TWO_PART_TLDS.has(lastTwo) && parts.length >= 3) {
      return parts.slice(-3).join(".");
    }
    return parts.slice(-2).join(".");
  }

  /**
   * Strips corporate legal suffixes from company names to improve domain guessing
   * (e.g. "Carousell Group" -> "carousell", "Amazon Development Center" -> "amazon").
   */
  public static cleanCompanyNameForDomain(name?: string): string[] {
    if (!name) return [];
    const trimmed = name.trim();
    const cleanFull = trimmed.toLowerCase().replace(/[^a-z0-9]/g, "");
    
    // Strip common legal/entity suffixes
    const stripped = trimmed
      .replace(/\b(group|technologies|technology|software|solutions|services|labs|digital|ventures|holdings|enterprises|corporation|corp|inc|incorporated|llc|ltd|limited|pvt|private|private limited|india|global|hq|co)\b/gi, "")
      .trim();
    const cleanStripped = stripped.toLowerCase().replace(/[^a-z0-9]/g, "");

    const candidates = [cleanStripped, cleanFull].filter((c) => c.length >= 2);
    return Array.from(new Set(candidates));
  }

  /**
   * Sanitizes an SVG string to prevent XSS / script execution.
   */
  public static isSafeSvg(svgContent: string): boolean {
    const lower = svgContent.toLowerCase();
    if (lower.includes("<script") || lower.includes("javascript:") || lower.includes("onload=") || lower.includes("onerror=")) {
      return false;
    }
    return true;
  }

  /**
   * Cleans and unescapes URLs from HTML attributes, unwraps image proxies
   * (e.g. Next.js /_next/image?url=...), and resolves relative URLs against the base URL.
   */
  public static cleanAndResolveUrl(rawUrl: string, baseUrl: string): string {
    if (!rawUrl) return "";
    let cleaned = rawUrl.trim().replace(/&amp;/gi, "&").replace(/&#x2F;/gi, "/").replace(/&quot;/gi, '"');

    // Extract underlying source image if wrapped in Next.js / Nuxt / Cloudinary image proxy
    if (cleaned.includes("/_next/image") || cleaned.includes("/image?url=")) {
      try {
        const match = cleaned.match(/[?&]url=([^&]+)/);
        if (match && match[1]) {
          const decoded = decodeURIComponent(match[1]);
          if (decoded.startsWith("http") || decoded.startsWith("/")) {
            cleaned = decoded;
          }
        }
      } catch {}
    }

    try {
      return new URL(cleaned, baseUrl).toString();
    } catch {
      return cleaned;
    }
  }

  /**
   * Downloads and validates an external image asset.
   * If under 400KB, converts it to a Base64 data URL so it works 100% reliably in Vercel
   * serverless functions without read-only filesystem errors (ENOENT/EROFS),
   * and renders immune to third-party hotlinking blocking or CORS issues.
   */
  public static async cacheImageAsset(imageUrl: string, companySlug: string): Promise<string | null> {
    try {
      const validation = await this.validateSafeUrl(imageUrl);
      if (!validation.valid) return null;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);

      const res = await fetch(imageUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
          Accept: "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) return null;

      const contentType = res.headers.get("content-type") || "";
      let ext = "png";
      let mime = "image/png";

      if (contentType.includes("svg") || imageUrl.toLowerCase().endsWith(".svg")) {
        ext = "svg";
        mime = "image/svg+xml";
      } else if (contentType.includes("webp") || imageUrl.toLowerCase().endsWith(".webp")) {
        ext = "webp";
        mime = "image/webp";
      } else if (contentType.includes("jpeg") || contentType.includes("jpg") || imageUrl.toLowerCase().endsWith(".jpg") || imageUrl.toLowerCase().endsWith(".jpeg")) {
        ext = "jpg";
        mime = "image/jpeg";
      } else if (contentType.includes("ico") || imageUrl.toLowerCase().endsWith(".ico")) {
        ext = "ico";
        mime = "image/x-icon";
      }

      const arrayBuffer = await res.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) return null;

      // Validate SVG safety
      if (ext === "svg") {
        const text = buffer.toString("utf-8");
        if (!this.isSafeSvg(text)) {
          console.warn("[cacheImageAsset] Rejected unsafe SVG containing scripts");
          return null;
        }
      }

      // If buffer is under 400KB, convert to self-contained Base64 data URL:
      // Works 100% on Vercel read-only serverless filesystem, eliminates CORS and hotlink blocks!
      if (buffer.length <= 400 * 1024) {
        return `data:${mime};base64,${buffer.toString("base64")}`;
      }

      return imageUrl;
    } catch (e: any) {
      console.warn(`[cacheImageAsset] Error caching image ${imageUrl}:`, e.message);
      return null;
    }
  }

  /**
   * Priority 1: Extract JobPosting structured data (JSON-LD) from public job page.
   */
  public static extractJobPostingJsonLd(html: string, baseUrl: string) {
    const scripts: string[] = [];
    const regex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(html)) !== null) {
      if (match[1]) scripts.push(match[1]);
    }

    for (const raw of scripts) {
      try {
        const parsed = JSON.parse(raw);
        const candidates = Array.isArray(parsed) ? parsed : parsed["@graph"] ? parsed["@graph"] : [parsed];

        for (const item of candidates) {
          const type = item["@type"];
          const isJobPosting = type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"));

          if (isJobPosting && item.hiringOrganization) {
            const org = item.hiringOrganization;
            const orgName = typeof org === "string" ? org : org.name;
            let orgLogo: string | undefined = undefined;

            if (org.logo) {
              if (typeof org.logo === "string") orgLogo = org.logo;
              else if (typeof org.logo === "object" && org.logo.url) orgLogo = org.logo.url;
            }

            let orgUrl: string | undefined = org.url || org.sameAs;
            if (Array.isArray(orgUrl)) orgUrl = orgUrl[0];

            if (orgLogo) {
              orgLogo = this.cleanAndResolveUrl(orgLogo, baseUrl);
            }
            if (orgUrl) {
              orgUrl = this.cleanAndResolveUrl(orgUrl, baseUrl);
            }

            return {
              name: orgName ? String(orgName).trim() : undefined,
              logoUrl: orgLogo,
              websiteUrl: orgUrl,
              description: item.description,
              title: item.title,
            };
          }
        }
      } catch (err) {
        // Continue to next JSON-LD block
      }
    }

    return null;
  }

  /**
   * Priority 2 & 3: Extract Organization metadata & assets from company official website HTML.
   */
  public static extractWebsiteBranding(html: string, baseUrl: string) {
    let logoUrl: string | undefined = undefined;
    let description: string | undefined = undefined;
    let name: string | undefined = undefined;
    let linkedinUrl: string | undefined = undefined;
    let industry: string | undefined = undefined;
    let headquarters: string | undefined = undefined;

    // 1. Check Organization JSON-LD on company website
    const jsonLdRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let match: RegExpExecArray | null;

    while ((match = jsonLdRegex.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(match[1]);
        const candidates = Array.isArray(parsed) ? parsed : parsed["@graph"] ? parsed["@graph"] : [parsed];

        for (const item of candidates) {
          const type = item["@type"];
          const isOrg = type === "Organization" || type === "Corporation" || (Array.isArray(type) && (type.includes("Organization") || type.includes("Corporation")));

          if (isOrg) {
            if (!name && item.name) name = String(item.name).trim();
            if (!description && item.description) description = String(item.description).trim();

            if (!logoUrl && item.logo) {
              if (typeof item.logo === "string") logoUrl = item.logo;
              else if (typeof item.logo === "object" && item.logo.url) logoUrl = item.logo.url;
            }

            if (item.sameAs) {
              const sameAsList = Array.isArray(item.sameAs) ? item.sameAs : [item.sameAs];
              for (const s of sameAsList) {
                if (typeof s === "string" && s.includes("linkedin.com/company")) {
                  linkedinUrl = s;
                }
              }
            }
          }
        }
      } catch {}
    }

    // 2. OpenGraph & Meta Tags
    if (!logoUrl) {
      const ogLogoMatch = html.match(/<meta\b[^>]*property=["']og:logo["'][^>]*content=["']([^"']+)["']/i) ||
                          html.match(/<meta\b[^>]*name=["']og:logo["'][^>]*content=["']([^"']+)["']/i) ||
                          html.match(/<meta\b[^>]*name=["']logo["'][^>]*content=["']([^"']+)["']/i);
      if (ogLogoMatch && ogLogoMatch[1]) {
        logoUrl = ogLogoMatch[1];
      }
    }

    // Meta Description
    if (!description) {
      const descMatch = html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i) ||
                        html.match(/<meta\b[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i);
      if (descMatch && descMatch[1]) {
        description = descMatch[1].trim();
      }
    }

    // Site Name / Title
    if (!name) {
      const ogSiteName = html.match(/<meta\b[^>]*property=["']og:site_name["'][^>]*content=["']([^"']+)["']/i);
      if (ogSiteName && ogSiteName[1]) {
        name = ogSiteName[1].trim();
      }
    }

    // 3. Apple Touch Icon / High-res App Icon
    if (!logoUrl) {
      const touchIconMatch = html.match(/<link\b[^>]*rel=["']apple-touch-icon(?:-precomposed)?["'][^>]*href=["']([^"']+)["']/i);
      if (touchIconMatch && touchIconMatch[1]) {
        logoUrl = touchIconMatch[1];
      }
    }

    // 4. Header or Nav Logo Image Heuristic
    if (!logoUrl) {
      const imgMatch = html.match(/<img\b[^>]*(?:class|id|alt)=["'][^"']*(?:logo|brand)[^"']*["'][^>]*src=["']([^"']+)["']/i) ||
                       html.match(/<img\b[^>]*src=["']([^"']*(?:logo|brand)[^"']*\.(?:svg|png|webp))["']/i);
      if (imgMatch && imgMatch[1]) {
        logoUrl = imgMatch[1];
      }
    }

    // 5. Favicon Fallback (only on verified employer domain)
    if (!logoUrl) {
      const faviconMatch = html.match(/<link\b[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']+)["']/i);
      if (faviconMatch && faviconMatch[1]) {
        logoUrl = faviconMatch[1];
      }
    }

    // Resolve relative URL & unescape entities
    if (logoUrl) {
      logoUrl = this.cleanAndResolveUrl(logoUrl, baseUrl);
    }

    return {
      name,
      logoUrl,
      description,
      linkedinUrl,
      industry,
      headquarters,
    };
  }

  /**
   * Main Orchestrator: Deterministic Logo & Branding Discovery
   *
   * Priority 1: JobPosting structured data
   * Priority 2: Official company website metadata
   * Priority 3: Official website assets & favicon (employer domain only)
   * Priority 4: Manual fallback
   */
  public static async discoverBranding(params: {
    jobUrl?: string;
    companyName?: string;
    companyId?: string;
    websiteUrl?: string;
  }): Promise<BrandingDiscoveryResult> {
    const { jobUrl, companyName, websiteUrl } = params;

    let candidateName = companyName?.trim();
    let candidateWebsite = websiteUrl?.trim();
    let candidateLogoUrl: string | undefined = undefined;
    let candidateSourceType: "job_structured_data" | "official_website" | "favicon" | "manual" = "manual";
    let candidateSourceUrl: string | undefined = undefined;
    let candidateDescription: string | undefined = undefined;
    let candidateLinkedinUrl: string | undefined = undefined;
    let atsDetected = false;
    let explicitNonAtsJobDomainFailed = false;

    // STEP 1: If official company website is provided, discover branding directly from employer domain!
    if (candidateWebsite && candidateWebsite.trim()) {
      const siteValidation = await this.validateSafeUrl(candidateWebsite);
      if (siteValidation.valid && siteValidation.url) {
        const siteData = await this.safeFetch(siteValidation.url.toString());
        if (siteData && siteData.ok && siteData.text) {
          const siteBranding = this.extractWebsiteBranding(siteData.text, siteData.finalUrl);
          if (siteBranding.logoUrl) {
            candidateLogoUrl = siteBranding.logoUrl;
            candidateSourceType = siteBranding.logoUrl.includes("favicon") ? "favicon" : "official_website";
            candidateSourceUrl = siteData.finalUrl;
          }
          if (siteBranding.description && !candidateDescription) candidateDescription = siteBranding.description;
          if (siteBranding.name && !candidateName) candidateName = siteBranding.name;
          if (siteBranding.linkedinUrl && !candidateLinkedinUrl) candidateLinkedinUrl = siteBranding.linkedinUrl;
          candidateWebsite = siteData.finalUrl;
        }
      }
    }

    // STEP 2: Inspect Job URL if provided and logo still needed
    if (!candidateLogoUrl && jobUrl && jobUrl.trim()) {
      const jobUrlValidation = await this.validateSafeUrl(jobUrl);
      if (!jobUrlValidation.valid) {
        try {
          const parsedHost = new URL(jobUrl.trim()).hostname;
          if (!this.isAtsDomain(parsedHost)) {
            explicitNonAtsJobDomainFailed = true;
          }
        } catch {}
      }
      if (jobUrlValidation.valid && jobUrlValidation.url) {
        const hostname = jobUrlValidation.url.hostname;
        atsDetected = this.isAtsDomain(hostname);

        const pageData = await this.safeFetch(jobUrlValidation.url.toString());
        if (pageData && pageData.ok && pageData.text) {
          // Priority: JobPosting JSON-LD
          const jobStructured = this.extractJobPostingJsonLd(pageData.text, pageData.finalUrl);
          if (jobStructured) {
            if (jobStructured.name && !candidateName) candidateName = jobStructured.name;
            if (jobStructured.websiteUrl && !candidateWebsite) candidateWebsite = jobStructured.websiteUrl;

            if (jobStructured.logoUrl) {
              candidateLogoUrl = jobStructured.logoUrl;
              candidateSourceType = "job_structured_data";
              candidateSourceUrl = jobUrl;
            }
          }

          // If on an ATS page (e.g. Greenhouse, Lever, Ashby) and no JSON-LD logo:
          // Look for employer-specific brand logo elements rendered on the ATS page
          if (atsDetected && !candidateLogoUrl) {
            const atsLogoMatch = pageData.text.match(/<img\b[^>]*(?:class|id)=["'][^"']*(?:company-logo|org-logo|header-logo|brand-logo|app-logo)[^"']*["'][^>]*src=["']([^"']+)["']/i);
            if (atsLogoMatch && atsLogoMatch[1]) {
              try {
                candidateLogoUrl = new URL(atsLogoMatch[1], pageData.finalUrl).toString();
                candidateSourceType = "job_structured_data";
                candidateSourceUrl = pageData.finalUrl;
              } catch {}
            }
          }

          // If NOT on an ATS domain, we can also inspect website branding directly from this page!
          if (!atsDetected && !candidateLogoUrl) {
            const pageBranding = this.extractWebsiteBranding(pageData.text, pageData.finalUrl);
            if (pageBranding.logoUrl) {
              candidateLogoUrl = pageBranding.logoUrl;
              candidateSourceType = "official_website";
              candidateSourceUrl = pageData.finalUrl;
            }
            if (pageBranding.description && !candidateDescription) candidateDescription = pageBranding.description;
            if (pageBranding.name && !candidateName) candidateName = pageBranding.name;
            if (pageBranding.linkedinUrl && !candidateLinkedinUrl) candidateLinkedinUrl = pageBranding.linkedinUrl;
          }
        }
      }
    }

    // STEP 3: Fallback heuristic for company website if name was given without website
    if (!explicitNonAtsJobDomainFailed && (!candidateLogoUrl || !candidateDescription) && !candidateWebsite && candidateName) {
      const cleanName = candidateName.toLowerCase().replace(/[^a-z0-9]/g, "");
      const targetSiteUrl = `https://www.${cleanName}.com`;

      const siteValidation = await this.validateSafeUrl(targetSiteUrl);
      if (siteValidation.valid && siteValidation.url) {
        const siteData = await this.safeFetch(siteValidation.url.toString());

        if (siteData && siteData.ok && siteData.text) {
          const siteBranding = this.extractWebsiteBranding(siteData.text, siteData.finalUrl);

          if (!candidateLogoUrl && siteBranding.logoUrl) {
            candidateLogoUrl = siteBranding.logoUrl;
            candidateSourceType = siteBranding.logoUrl.includes("favicon") ? "favicon" : "official_website";
            candidateSourceUrl = siteData.finalUrl;
          }

          if (!candidateDescription && siteBranding.description) candidateDescription = siteBranding.description;
          if (!candidateName && siteBranding.name) candidateName = siteBranding.name;
          if (!candidateLinkedinUrl && siteBranding.linkedinUrl) candidateLinkedinUrl = siteBranding.linkedinUrl;
          if (!candidateWebsite) candidateWebsite = siteData.finalUrl;
        }
      }
    }

    // Determine domain from website or company name
    let domain: string | undefined = undefined;
    if (candidateWebsite) {
      try {
        domain = new URL(candidateWebsite).hostname.replace(/^www\./, "");
      } catch {}
    } else if (!explicitNonAtsJobDomainFailed && candidateName) {
      const cleanKeywords = this.cleanCompanyNameForDomain(candidateName);
      if (cleanKeywords.length > 0) {
        domain = `${cleanKeywords[0]}.com`;
      }
    }

    // STEP 1.5: If website was a subdomain (e.g. careers.carousell.com) and yielded no logo, inspect root domain
    const rootDomain = this.extractRootDomain(candidateWebsite || domain);
    if (!candidateLogoUrl && rootDomain && rootDomain !== domain && !this.isAtsDomain(rootDomain)) {
      try {
        const rootUrl = `https://${rootDomain}`;
        const rootValidation = await this.validateSafeUrl(rootUrl);
        if (rootValidation.valid && rootValidation.url) {
          const rootData = await this.safeFetch(rootValidation.url.toString());
          if (rootData && rootData.ok && rootData.text) {
            const rootBranding = this.extractWebsiteBranding(rootData.text, rootData.finalUrl);
            if (rootBranding.logoUrl) {
              candidateLogoUrl = rootBranding.logoUrl;
              candidateSourceType = rootBranding.logoUrl.includes("favicon") ? "favicon" : "official_website";
              candidateSourceUrl = rootData.finalUrl;
            }
            if (rootBranding.description && !candidateDescription) candidateDescription = rootBranding.description;
            if (rootBranding.name && !candidateName) candidateName = rootBranding.name;
            if (rootBranding.linkedinUrl && !candidateLinkedinUrl) candidateLinkedinUrl = rootBranding.linkedinUrl;
          }
        }
      } catch {}
    }

    // STEP 2.5: High-resolution Domain Fallback if scraping yielded no direct image or only a brittle .ico
    const isBrittleIco = Boolean(candidateLogoUrl && (candidateLogoUrl.toLowerCase().includes(".ico") || candidateLogoUrl.includes("image/x-icon")));
    if (!candidateLogoUrl || isBrittleIco) {
      // Build prioritised candidate domains list (e.g. subdomain, root domain, stripped company name domains)
      const candidateDomains: string[] = [];
      if (domain) candidateDomains.push(domain);
      if (rootDomain && rootDomain !== domain) candidateDomains.push(rootDomain);

      if (!explicitNonAtsJobDomainFailed && candidateName) {
        const nameKeywords = this.cleanCompanyNameForDomain(candidateName);
        for (const kw of nameKeywords) {
          candidateDomains.push(`${kw}.com`);
          candidateDomains.push(`${kw}.in`);
          candidateDomains.push(`${kw}.io`);
          candidateDomains.push(`${kw}.co`);
        }
      }

      const uniqueDomains = Array.from(new Set(candidateDomains)).filter((d) => d && !this.isAtsDomain(d));

      for (const d of uniqueDomains) {
        const domainCheck = await this.validateSafeUrl(`https://${d}`);
        if (!domainCheck.valid) continue;

        // 1. Google Favicon High-Res (128px)
        const googleFaviconUrl = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=128`;
        const cachedGoogle = await this.cacheImageAsset(googleFaviconUrl, candidateName || d);
        if (cachedGoogle) {
          candidateLogoUrl = cachedGoogle;
          candidateSourceType = "favicon";
          candidateSourceUrl = `https://${d}`;
          if (!domain) domain = d;
          break;
        }

        // 2. DuckDuckGo High-Res Icon
        const ddgUrl = `https://icons.duckduckgo.com/ip3/${encodeURIComponent(d)}.ico`;
        const cachedDdg = await this.cacheImageAsset(ddgUrl, candidateName || d);
        if (cachedDdg) {
          candidateLogoUrl = cachedDdg;
          candidateSourceType = "favicon";
          candidateSourceUrl = `https://${d}`;
          if (!domain) domain = d;
          break;
        }

        // 3. Direct Apple Touch Icon on root site
        const appleIconUrl = `https://${d}/apple-touch-icon.png`;
        const cachedApple = await this.cacheImageAsset(appleIconUrl, candidateName || d);
        if (cachedApple) {
          candidateLogoUrl = cachedApple;
          candidateSourceType = "official_website";
          candidateSourceUrl = `https://${d}`;
          if (!domain) domain = d;
          break;
        }

        // 4. Direct standard favicon.ico
        const directFaviconUrl = `https://${d}/favicon.ico`;
        const cachedFavicon = await this.cacheImageAsset(directFaviconUrl, candidateName || d);
        if (cachedFavicon) {
          candidateLogoUrl = cachedFavicon;
          candidateSourceType = "favicon";
          candidateSourceUrl = `https://${d}`;
          if (!domain) domain = d;
          break;
        }
      }
    }

    // STEP 3: Cache / convert the discovered logo to self-contained Base64 Data URL
    let finalLogoUrl = candidateLogoUrl;
    let logoStatus: "FOUND" | "NOT_FOUND" = candidateLogoUrl ? "FOUND" : "NOT_FOUND";

    if (candidateLogoUrl && candidateName) {
      const cached = await this.cacheImageAsset(candidateLogoUrl, candidateName);
      if (cached) {
        finalLogoUrl = cached;
        logoStatus = "FOUND";
      }
    }

    const confidence: "HIGH" | "MEDIUM" | "LOW" | "NONE" =
      candidateSourceType === "job_structured_data" ? "HIGH" :
      candidateSourceType === "official_website" ? "HIGH" :
      candidateSourceType === "favicon" ? "MEDIUM" :
      candidateLogoUrl ? "LOW" : "NONE";

    const message =
      logoStatus === "FOUND"
        ? `Logo discovered successfully from ${candidateSourceType.replace(/_/g, " ")}.`
        : "Company logo not found. Please upload the official logo or provide the official website.";

    return {
      success: true,
      company: {
        name: candidateName,
        domain,
        websiteUrl: candidateWebsite,
        logoUrl: finalLogoUrl,
        logoSourceType: candidateSourceType,
        logoSourceUrl: candidateSourceUrl,
        logoStatus,
        description: candidateDescription,
        linkedinUrl: candidateLinkedinUrl,
      },
      atsDetected,
      confidence,
      message,
    };
  }
}
