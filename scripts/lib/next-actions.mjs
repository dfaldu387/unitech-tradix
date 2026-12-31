/**
 * Shared harness helpers for the HTTP-level suites.
 *
 * Both verify-http and verify-auth need to sign in as a real user against a
 * running server. That used to be duplicated; it lives here so the two suites
 * cannot drift on how a session is obtained.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** Loads .env.local then .env into process.env without overwriting real env. */
export function loadEnvFiles(files = ['.env.local', '.env']) {
  for (const f of files) {
    if (!existsSync(f)) continue;
    for (const raw of readFileSync(f, 'utf8').split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const k = line.slice(0, eq).trim();
      if (!(k in process.env)) {
        process.env[k] = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
      }
    }
  }
}

/**
 * Maps Server Action export names to their ids.
 *
 * Action ids are content hashes; the build manifest lists the ids but not the
 * export names. The client chunks carry both, in the createServerReference call
 * Next emits per action, so the name -> id map is read from there.
 *
 * Returns an empty object when there is no build to read, so a caller can
 * degrade instead of crashing.
 */
export function discoverActions(chunkDir = '.next/static/chunks') {
  const map = {};
  if (!existsSync(chunkDir)) return map;
  for (const file of readdirSync(chunkDir, { recursive: true })) {
    if (typeof file !== 'string' || !file.endsWith('.js')) continue;
    const src = readFileSync(join(chunkDir, file), 'utf8');
    for (const m of src.matchAll(
      /createServerReference\)\("([0-9a-f]{40,42})"[^)]*?,\s*"([A-Za-z_$][\w$]*)"/g,
    )) {
      map[m[2]] = m[1];
    }
  }
  return map;
}

/**
 * Signs in the way a browser does with JavaScript disabled: a multipart form
 * POST carrying the `$ACTION_ID_<id>` field. (The `Next-Action` header belongs
 * to the RSC call path and expects Next's own encoded argument list, not a
 * bare form.)
 *
 * Resolves to `{ status, body, session }`; `session` is the `utx_session=…`
 * cookie pair, or undefined when the credentials were refused.
 */
export async function signIn(base, actions, email, password) {
  const id = actions['signIn'];
  if (!id) throw new Error('signIn action id not found — is the app built?');
  const fd = new FormData();
  fd.set(`$ACTION_ID_${id}`, '');
  fd.set('email', email);
  fd.set('password', password);
  const r = await fetch(`${base}/login`, { method: 'POST', body: fd, redirect: 'manual' });
  const body = await r.text();
  const cookies = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]);
  const session = cookies.find(
    (c) => c.startsWith('utx_session=') && c.length > 'utx_session='.length,
  );
  return { status: r.status, body, session };
}

/** The seeded accounts, by role. Passwords match db/seed.sql. */
export const SEEDED_LOGINS = {
  owner: ['hitesh@unitechtradex.com', 'Owner@12345'],
  sales: ['sales@unitechtradex.com', 'Sales@12345'],
  warehouse: ['store@unitechtradex.com', 'Store@12345'],
  buyer: ['buyer@deccanfab.in', 'Buyer@12345'],
};
