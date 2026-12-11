// Shared-password sign-in. One password for the whole team, set in the
// APP_PASSWORD environment variable. Uses Web Crypto only, so it runs in the
// request proxy as well as in route handlers.

export const SESSION_COOKIE = "bidpulse_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

/**
 * protected    - APP_PASSWORD is set; every page and API needs a session.
 * unconfigured - running on Vercel without APP_PASSWORD; nothing is served
 *                until one is set, so a forgotten setting cannot expose data.
 * open         - no password and not on Vercel (laptop use); no sign-in.
 */
export type AuthMode = "protected" | "unconfigured" | "open";

function getPassword(): string {
  return process.env.APP_PASSWORD ?? "";
}

export function getAuthMode(): AuthMode {
  if (getPassword().length > 0) return "protected";
  return process.env.VERCEL ? "unconfigured" : "open";
}

async function hmacHex(key: string, message: string): Promise<string> {
  const encoder = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
  return Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function sessionMessage(expiresAtSeconds: string | number): string {
  return `bidpulse-session-v1:${expiresAtSeconds}`;
}

/** Token is "<expiry>.<signature>", signed with the password, so changing the password signs everyone out. */
export async function createSessionToken(nowMs: number = Date.now()): Promise<string> {
  const expiresAt = Math.floor(nowMs / 1000) + SESSION_MAX_AGE_SECONDS;
  const signature = await hmacHex(getPassword(), sessionMessage(expiresAt));
  return `${expiresAt}.${signature}`;
}

export async function verifySessionToken(
  token: string | null | undefined,
  nowMs: number = Date.now()
): Promise<boolean> {
  if (!token || getAuthMode() !== "protected") return false;
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const expiresAt = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  if (!/^\d{1,12}$/.test(expiresAt)) return false;
  if (Number(expiresAt) * 1000 <= nowMs) return false;
  const expected = await hmacHex(getPassword(), sessionMessage(expiresAt));
  return safeEqual(signature, expected);
}

export async function isCorrectPassword(candidate: string): Promise<boolean> {
  const password = getPassword();
  if (!password) return false;
  // Hash both sides so the comparison does not leak the password length.
  const [a, b] = await Promise.all([
    hmacHex("bidpulse-password-check", candidate),
    hmacHex("bidpulse-password-check", password),
  ]);
  return safeEqual(a, b);
}
