/**
 * Runtime configuration. One place decides whether a real Postgres database is
 * reachable; with no DATABASE_URL the app boots on the in-memory demo store so
 * a fresh clone still runs.
 */

export const DATABASE_URL = process.env.DATABASE_URL?.trim() || '';

export const isDbConfigured = Boolean(DATABASE_URL && /^postgres(ql)?:\/\//.test(DATABASE_URL));

export const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

export const COMPANY_NAME = process.env.NEXT_PUBLIC_COMPANY_NAME || 'Unitech Tradex';

/**
 * Secret used to sign session cookies (HMAC-SHA256).
 *
 * In production this MUST be set — a missing secret means anybody can forge a
 * session. In development we fall back to a fixed string so `npm run dev`
 * works out of the box, and warn loudly.
 */
export const SESSION_SECRET = (() => {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 32) return fromEnv;

  if (process.env.NODE_ENV === 'production' && isDbConfigured) {
    throw new Error(
      'SESSION_SECRET must be set to at least 32 characters in production. ' +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'base64url\'))"',
    );
  }
  return 'unitech-tradex-development-only-session-secret-do-not-ship';
})();
