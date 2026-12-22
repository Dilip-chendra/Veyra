export type OrganizationDomainStatus =
  | "DRAFT"
  | "PENDING_OWNERSHIP_VERIFICATION"
  | "PENDING_DNS"
  | "PENDING_SSL"
  | "VALIDATING"
  | "ACTIVE"
  | "FAILED"
  | "SUSPENDED"
  | "REMOVED";

export type OrganizationDomainType = "SUBDOMAIN" | "CUSTOM_DOMAIN";

export interface DomainValidationResult {
  valid: boolean;
  hostname?: string;
  domainType?: OrganizationDomainType;
  error?: string;
}

export interface DnsCheckResult {
  hostname: string;
  txtVerified: boolean;
  cnameVerified: boolean;
  aRecordDetected: boolean;
  observedTxtValues: string[];
  observedCnames: string[];
  nextStatus: OrganizationDomainStatus;
  sslStatus: "PENDING" | "ISSUING" | "ACTIVE" | "FAILED";
  failureReason: string | null;
  checkedAt: string;
}

export const DEFAULT_SAAS_CNAME_TARGET = "customers.veyrai.world";
export const PLATFORM_CANONICAL_HOSTS = new Set([
  "veyrai.world",
  "www.veyrai.world",
  "veyra.soultech351.workers.dev",
  "veyra-staging.soultech351.workers.dev",
  "localhost",
  "127.0.0.1",
]);

const RESERVED_VEYRAI_SUBDOMAINS = new Set([
  "www",
  "api",
  "admin",
  "app",
  "auth",
  "cdn",
  "static",
  "assets",
  "customers",
  "staging",
  "dev",
  "mail",
  "smtp",
  "ns1",
  "ns2",
  "billing",
  "docs",
  "status",
]);

const HOSTNAME_RE = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function normalizeRawHostname(input: string): string {
  let clean = String(input || "").trim().toLowerCase();
  clean = clean.replace(/^https?:\/\//i, "");
  clean = clean.split("/")[0]?.split("?")[0]?.split("#")[0] || "";
  clean = clean.split(":")[0] || "";
  clean = clean.replace(/\.+$/, "");
  return clean;
}

export function validateEnterpriseHostname(rawInput: string): DomainValidationResult {
  const host = normalizeRawHostname(rawInput);
  if (!host) {
    return { valid: false, error: "Hostname is required." };
  }
  if (host.includes("*") || host.includes("..") || host.includes(" ") || host.includes("@")) {
    return { valid: false, error: "Wildcard patterns and malformed characters are not allowed." };
  }
  if (IPV4_RE.test(host) || host.includes("[") || host.includes("]") || host === "localhost" || host.endsWith(".local")) {
    return { valid: false, error: "IP addresses and local-only hostnames cannot be bound as tenant domains." };
  }
  if (!HOSTNAME_RE.test(host)) {
    return { valid: false, error: "Provide a valid FQDN hostname (for example: assessments.partner.com)." };
  }
  if (PLATFORM_CANONICAL_HOSTS.has(host) || host.endsWith(".workers.dev")) {
    return { valid: false, error: "Reserved Veyrai platform domains cannot be claimed by an organization." };
  }

  if (host.endsWith(".veyrai.world")) {
    const sub = host.slice(0, -".veyrai.world".length);
    if (!sub || sub.includes(".") || RESERVED_VEYRAI_SUBDOMAINS.has(sub)) {
      return { valid: false, error: "This Veyrai subdomain is reserved or uses invalid multi-level nesting." };
    }
    return { valid: true, hostname: host, domainType: "SUBDOMAIN" };
  }

  return { valid: true, hostname: host, domainType: "CUSTOM_DOMAIN" };
}

export function buildDomainVerificationRecords(params: {
  hostname: string;
  domainType: OrganizationDomainType;
  txtToken: string;
  cnameTarget?: string;
}) {
  const cnameTarget = params.cnameTarget || DEFAULT_SAAS_CNAME_TARGET;
  const txtRecordName = `_veyrai-verify.${params.hostname}`;
  return {
    txtRecordName,
    txtRecordValue: `veyrai-domain-verification=${params.txtToken}`,
    cnameTarget,
    steps:
      params.domainType === "SUBDOMAIN"
        ? [
            `Platform-managed subdomain under *.veyrai.world (${params.hostname}).`,
            `Optional ownership proof TXT at ${txtRecordName} -> veyrai-domain-verification=${params.txtToken}`,
          ]
        : [
            `Add TXT record at ${txtRecordName} with value veyrai-domain-verification=${params.txtToken}`,
            `Add CNAME record on ${params.hostname} pointing to ${cnameTarget}`,
          ],
  };
}

async function queryDoh(name: string, type: "TXT" | "CNAME" | "A"): Promise<string[]> {
  try {
    const res = await fetch(
      `https://1.1.1.1/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
      {
        headers: { accept: "application/dns-json" },
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as { Answer?: Array<{ type: number; data: string }> };
    return (json.Answer || []).map((a) => String(a.data || "").replace(/^"|"$/g, "").replace(/\.$/, "").trim());
  } catch {
    return [];
  }
}

export async function verifyDomainDnsRecords(params: {
  hostname: string;
  domainType: OrganizationDomainType;
  txtRecordName: string;
  txtRecordValue: string;
  cnameTarget?: string;
  saasZoneActive?: boolean;
}): Promise<DnsCheckResult> {
  const cnameTarget = normalizeRawHostname(params.cnameTarget || DEFAULT_SAAS_CNAME_TARGET);
  const checkedAt = new Date().toISOString();

  if (params.domainType === "SUBDOMAIN") {
    const aRecords = await queryDoh(params.hostname, "A");
    const cnames = await queryDoh(params.hostname, "CNAME");
    const wildcardReady = aRecords.length > 0 || cnames.length > 0;
    return {
      hostname: params.hostname,
      txtVerified: true,
      cnameVerified: wildcardReady,
      aRecordDetected: aRecords.length > 0,
      observedTxtValues: [],
      observedCnames: cnames,
      nextStatus: wildcardReady ? "ACTIVE" : "PENDING_DNS",
      sslStatus: wildcardReady ? "ACTIVE" : "PENDING",
      failureReason: wildcardReady
        ? null
        : "Wildcard *.veyrai.world DNS record not yet resolving in Cloudflare DNS.",
      checkedAt,
    };
  }

  const [txtAnswers, cnameAnswers, aAnswers] = await Promise.all([
    queryDoh(params.txtRecordName, "TXT"),
    queryDoh(params.hostname, "CNAME"),
    queryDoh(params.hostname, "A"),
  ]);

  const txtVerified = txtAnswers.some((v) => v === params.txtRecordValue);
  const cnameVerified = cnameAnswers.some((v) => normalizeRawHostname(v) === cnameTarget);
  const aRecordDetected = aAnswers.length > 0;

  let nextStatus: OrganizationDomainStatus = "PENDING_OWNERSHIP_VERIFICATION";
  let sslStatus: "PENDING" | "ISSUING" | "ACTIVE" | "FAILED" = "PENDING";
  let failureReason: string | null = null;

  if (!txtVerified) {
    nextStatus = "PENDING_OWNERSHIP_VERIFICATION";
    failureReason = `Missing TXT record ${params.txtRecordName} matching ${params.txtRecordValue}.`;
  } else if (!cnameVerified) {
    nextStatus = "PENDING_DNS";
    failureReason = `TXT ownership verified. Waiting for CNAME ${params.hostname} -> ${cnameTarget}.`;
  } else if (!params.saasZoneActive) {
    nextStatus = "PENDING_SSL";
    sslStatus = "ISSUING";
    failureReason =
      "TXT and CNAME verified. Enable Cloudflare for SaaS custom hostname & SSL issuance in Cloudflare Dashboard.";
  } else {
    nextStatus = "ACTIVE";
    sslStatus = "ACTIVE";
    failureReason = null;
  }

  return {
    hostname: params.hostname,
    txtVerified,
    cnameVerified,
    aRecordDetected,
    observedTxtValues: txtAnswers,
    observedCnames: cnameAnswers,
    nextStatus,
    sslStatus,
    failureReason,
    checkedAt,
  };
}
