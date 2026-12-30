import crypto from 'node:crypto';
import type { AstroCookies } from 'astro';

export const SESSION_COOKIE_NAME = 'kb_session';
export const OAUTH_STATE_COOKIE_NAME = 'kb_oauth_state';

export interface SessionUser {
  userId: string;
  username: string;
  avatarUrl: string | null;
  exp: number;
}

function getSecret(): string {
  return process.env.SESSION_SECRET || 'dev-only-insecure-session-secret-change-me';
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf-8');
}

function sign(payloadB64: string): string {
  return crypto.createHmac('sha256', getSecret()).update(payloadB64).digest('base64url');
}

export function createSessionToken(user: Omit<SessionUser, 'exp'>, ttlSeconds = 60 * 60 * 24 * 14): string {
  const payload: SessionUser = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sig = sign(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;

  const expected = sign(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(payloadB64)) as SessionUser;
    if (!parsed.userId || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionUser(cookies: AstroCookies): SessionUser | null {
  return verifySessionToken(cookies.get(SESSION_COOKIE_NAME)?.value);
}

export function setSessionCookie(cookies: AstroCookies, user: Omit<SessionUser, 'exp'>): void {
  const token = createSessionToken(user);
  cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 14,
  });
}

export function clearSessionCookie(cookies: AstroCookies): void {
  cookies.delete(SESSION_COOKIE_NAME, { path: '/' });
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
