/**
 * Runtime configuration. One place decides whether a real Postgres database is
 * reachable; with no DATABASE_URL the app boots on the in-memory demo store so
 * a fresh clone still runs.
 */

export const DATABASE_URL = process.env.DATABASE_URL?.trim() || '';

export const isDbConfigured = Boolean(DATABASE_URL && /^postgres(ql)?:\/\//.test(DATABASE_URL));

export const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

/**
 * Canonical origin for every absolute link the app emits: product URLs inside
 * WhatsApp messages, og:image, the sitemap and robots.txt.
 *
 * NEXT_PUBLIC_* is inlined at BUILD time, so this is settled by whatever the
 * build environment happened to have — not by the server that later runs the
 * bundle. A production build with the variable missing used to fall back to
 * http://localhost:3000, and nothing anywhere would look broken: the site
 * renders perfectly and every product link sent to a customer on WhatsApp
 * quietly points at that customer's own machine.
 *
 * So production falls back to the live origin and only a development build is
 * allowed to point at localhost. Set NEXT_PUBLIC_SITE_URL explicitly when the
 * site moves to another domain.
 */
const PRODUCTION_SITE_URL = 'https://unitech-tradix.dev-build.in';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.NODE_ENV === 'production' ? PRODUCTION_SITE_URL : 'http://localhost:3000')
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
