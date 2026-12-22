export type ByokProvider = "CARTESIA" | "OPENAI" | "ANTHROPIC" | "GOOGLE";

export const SUPPORTED_BYOK_PROVIDERS: readonly ByokProvider[] = [
  "CARTESIA",
  "OPENAI",
  "ANTHROPIC",
  "GOOGLE",
];

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveTenantAesKey(masterSecret: string, orgId: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(masterSecret),
    { name: "HKDF" },
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: enc.encode(`veyrai:byok:v1:${orgId}`),
      info: enc.encode("aes-256-gcm"),
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export function maskApiKeyFingerprint(rawKey: string): string {
  const clean = rawKey.trim();
  if (clean.length <= 8) return `${clean.slice(0, 2)}****`;
  return `${clean.slice(0, 6)}••••${clean.slice(-4)}`;
}

export function validateRawByokKey(provider: ByokProvider, rawKey: string): string {
  const clean = String(rawKey || "").trim();
  if (clean.length < 16 || clean.length > 256) {
    throw new Error("API key length must be between 16 and 256 characters.");
  }
  if (/\s/.test(clean)) {
    throw new Error("API key must not contain whitespace.");
  }
  if (provider === "OPENAI" && !clean.startsWith("sk-")) {
    throw new Error("OpenAI keys must start with sk-.");
  }
  if (provider === "ANTHROPIC" && !clean.startsWith("sk-ant-")) {
    throw new Error("Anthropic keys must start with sk-ant-.");
  }
  return clean;
}

export async function encryptByokSecret(params: {
  masterSecret: string;
  orgId: string;
  plaintextKey: string;
}): Promise<{ encryptedKey: string; keyFingerprint: string }> {
  if (!params.masterSecret || params.masterSecret.length < 16) {
    throw new Error("Server encryption master key unavailable.");
  }
  const key = await deriveTenantAesKey(params.masterSecret, params.orgId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(params.orgId);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    key,
    new TextEncoder().encode(params.plaintextKey)
  );
  const packed = `v1.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ciphertext))}`;
  return {
    encryptedKey: packed,
    keyFingerprint: maskApiKeyFingerprint(params.plaintextKey),
  };
}

export async function decryptByokSecret(params: {
  masterSecret: string;
  orgId: string;
  encryptedKey: string;
}): Promise<string> {
  const parts = String(params.encryptedKey || "").split(".");
  if (parts.length !== 3 || parts[0] !== "v1") {
    throw new Error("Unsupported BYOK ciphertext format.");
  }
  const key = await deriveTenantAesKey(params.masterSecret, params.orgId);
  const iv = base64ToBytes(parts[1]);
  const ciphertext = base64ToBytes(parts[2]);
  const aad = new TextEncoder().encode(params.orgId);
  const plainBuf = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: iv as unknown as BufferSource,
      additionalData: aad,
    },
    key,
    ciphertext as unknown as BufferSource
  );
  return new TextDecoder().decode(plainBuf);
}
