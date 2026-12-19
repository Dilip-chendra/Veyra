const PRIVATE_HOST_NAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "169.254.169.254",
  "100.100.100.200",
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // Multicast / reserved
  return false;
}

function isPrivateOrReservedIpv6(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (!clean.includes(":")) return false;
  if (clean === "::1" || clean === "::") return true;
  if (clean.startsWith("fe80:") || clean.startsWith("fc") || clean.startsWith("fd")) return true;
  if (clean.startsWith("::ffff:")) {
    const v4 = clean.slice(7);
    return isPrivateOrReservedIpv4(v4);
  }
  return false;
}

export function validateWebhookEndpointUrl(
  rawUrl: string
): { valid: true; normalizedUrl: string } | { valid: false; reason: string } {
  const trimmed = String(rawUrl || "").trim();
  if (!trimmed || trimmed.length > 512) {
    return { valid: false, reason: "Webhook URL must be 1–512 characters." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: "Invalid URL format." };
  }
  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "Webhook endpoints must use HTTPS." };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: "Embedded URL credentials are forbidden." };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    PRIVATE_HOST_NAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".localhost") ||
    host.endsWith(".arpa") ||
    isPrivateOrReservedIpv4(host) ||
    isPrivateOrReservedIpv6(host)
  ) {
    return { valid: false, reason: "Webhook hostname resolves to a disallowed private/loopback network." };
  }
  if (parsed.port && !["", "443"].includes(parsed.port)) {
    return { valid: false, reason: "Webhook endpoints must use standard HTTPS port 443." };
  }
  return { valid: true, normalizedUrl: parsed.toString() };
}

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < arr.length; i++) {
    out += arr[i].toString(16).padStart(2, "0");
  }
  return out;
}

export async function sha256HexEdge(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toHex(digest);
}

export async function signWebhookPayload(
  secret: string,
  payloadJson: string,
  timestampUnix = Math.floor(Date.now() / 1000)
): Promise<{ timestamp: number; signature: string; headerValue: string }> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signedPayload = `${timestampUnix}.${payloadJson}`;
  const sigBuf = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signedPayload));
  const signature = toHex(sigBuf);
  return {
    timestamp: timestampUnix,
    signature,
    headerValue: `t=${timestampUnix},v1=${signature}`,
  };
}

export async function verifyWebhookSignature(
  secret: string,
  payloadJson: string,
  headerValue: string,
  maxAgeSeconds = 300,
  nowUnix = Math.floor(Date.now() / 1000)
): Promise<boolean> {
  const parts = String(headerValue || "").split(",").map((s) => s.trim());
  let ts = 0;
  let v1 = "";
  for (const p of parts) {
    if (p.startsWith("t=")) ts = Number(p.slice(2));
    else if (p.startsWith("v1=")) v1 = p.slice(3).toLowerCase();
  }
  if (!Number.isFinite(ts) || ts <= 0 || !v1 || v1.length !== 64) return false;
  if (Math.abs(nowUnix - ts) > maxAgeSeconds) return false;

  const expected = await signWebhookPayload(secret, payloadJson, ts);
  if (expected.signature.length !== v1.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.signature.length; i++) {
    diff |= expected.signature.charCodeAt(i) ^ v1.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveAesKeyFromSecret(appSecret: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`veyrai-wh-key:${appSecret}`));
  return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptWebhookSigningSecret(
  rawSecret: string,
  appSecret: string
): Promise<string> {
  const key = await deriveAesKeyFromSecret(appSecret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(rawSecret)
  );
  return `v1:${toHex(iv)}:${toHex(encrypted)}`;
}

export async function decryptWebhookSigningSecret(
  packed: string,
  appSecret: string
): Promise<string | null> {
  if (!packed || !packed.startsWith("v1:")) return null;
  const parts = packed.split(":");
  if (parts.length !== 3) return null;
  const fromHex = (hex: string) => {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  };
  try {
    const key = await deriveAesKeyFromSecret(appSecret);
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromHex(parts[1]) },
      key,
      fromHex(parts[2])
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return null;
  }
}
