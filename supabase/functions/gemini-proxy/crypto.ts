const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function getEncryptionSecret(): string | null {
  const secret = Deno.env.get("GEMINI_KEY_ENCRYPTION_SECRET");
  if (!secret || secret.trim().length < 16) {
    return null;
  }
  return secret.trim();
}

export function hasEncryptionSecret(): boolean {
  return getEncryptionSecret() !== null;
}

async function deriveAesKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey(
    "raw",
    digest,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) {
    bin += String.fromCharCode(b);
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function encryptApiKey(plaintextKey: string): Promise<{
  encryptedKey: string;
  iv: string;
}> {
  const secret = getEncryptionSecret();
  if (!secret) {
    throw new Error("MISSING_ENCRYPTION_SECRET");
  }
  const key = await deriveAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoder.encode(plaintextKey),
  );
  return {
    encryptedKey: toBase64(new Uint8Array(ciphertext)),
    iv: toBase64(iv),
  };
}

export async function decryptApiKey(
  encryptedKeyB64: string,
  ivB64: string,
): Promise<string> {
  const secret = getEncryptionSecret();
  if (!secret) {
    throw new Error("MISSING_ENCRYPTION_SECRET");
  }
  const key = await deriveAesKey(secret);
  const iv = fromBase64(ivB64);
  const ciphertext = fromBase64(encryptedKeyB64);
  const plainBuf = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext,
  );
  return decoder.decode(plainBuf);
}

export function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}
