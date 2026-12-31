import 'server-only';

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

import { SESSION_SECRET } from '@/lib/config';

export const SESSION_COOKIE = 'utx_session';
const MAX_AGE_SECONDS = 60 * 60 * 12; // one working day

export interface SessionPayload {
  /** user id */
  sub: string;
  email: string;
  /** issued at, seconds */
  iat: number;
  /** expires at, seconds */
  exp: number;
  /** random, so two sessions for the same user differ */
  jti: string;
}

const b64u = (buf: Buffer | string) =>
  Buffer.from(buf).toString('base64url');

function sign(data: string): string {
  return createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
}

/**
 * Stateless signed session: `base64url(payload).base64url(hmac)`.
 *
 * The role is deliberately NOT in the cookie. It is read from `user_roles` on
 * every request, so revoking or changing a role takes effect immediately
 * rather than when a token happens to expire.
 */
export function encodeSession(userId: string, email: string): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: userId,
    email,
    iat: now,
    exp: now + MAX_AGE_SECONDS,
    jti: randomBytes(9).toString('base64url'),
  };
  const body = b64u(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}

export function decodeSession(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;

  const body = token.slice(0, dot);
  const provided = Buffer.from(token.slice(dot + 1));
  const expected = Buffer.from(sign(body));

  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload.sub || typeof payload.exp !== 'number') return null;
    if (payload.exp * 1000 < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string, email: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, encodeSession(userId, email), {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}

export async function readSession(): Promise<SessionPayload | null> {
  const store = await cookies();
  return decodeSession(store.get(SESSION_COOKIE)?.value);
}
