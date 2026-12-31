#!/usr/bin/env node
/**
 * End-to-end checks against a running server backed by real Postgres.
 *   node scripts/verify-http.mjs [baseUrl]
 */
import {
  SEEDED_LOGINS, discoverActions, loadEnvFiles, signIn,
} from './lib/next-actions.mjs';

loadEnvFiles();
const BASE = process.argv[2] || 'http://localhost:3000';
const results = [];
const rec = (name, pass, detail = '') => results.push({ name, pass, detail });

/**
 * Cookies that put each role on the wire.
 *
 * Real sign-in first, so this suite exercises the configuration that actually
 * ships. The Demo Role Switcher cookie is only a fallback for a server running
 * with NEXT_PUBLIC_DEMO_MODE=true and no database, where there is no password
 * to verify against — without that fallback the suite could not run at all on
 * the in-memory dataset.
 */
const COOKIE = { guest: '', owner: '', sales: '', warehouse: '', buyer: '' };

async function authenticate() {
  let actions = {};
  try {
    actions = discoverActions();
  } catch {
    /* no build to read; fall through to demo cookies */
  }

  if (actions['signIn']) {
    const got = [];
    for (const [role, [email, password]] of Object.entries(SEEDED_LOGINS)) {
      try {
        const { session } = await signIn(BASE, actions, email, password);
        if (session) {
          COOKIE[role] = session;
          got.push(role);
        }
      } catch {
        /* reported below by the count */
      }
    }
    if (got.length === Object.keys(SEEDED_LOGINS).length) {
      console.log(`  \x1b[2mauth: real sessions for ${got.join(', ')}\x1b[0m`);
      return 'session';
    }
    if (got.length) {
      console.log(`  \x1b[33mauth: only ${got.join(', ')} could sign in\x1b[0m`);
    }
  }

  for (const role of Object.keys(SEEDED_LOGINS)) {
    if (!COOKIE[role]) COOKIE[role] = `utx_demo_role=${role}`;
  }
  console.log('  \x1b[2mauth: Demo Role Switcher cookies (no sign-in available)\x1b[0m');
  return 'demo';
}

async function get(path, role = 'guest') {
  const r = await fetch(`${BASE}${path}`, {
    redirect: 'manual',
    headers: COOKIE[role] ? { cookie: COOKIE[role] } : {},
  });
  return { status: r.status, body: r.status === 200 ? await r.text() : '' };
}

async function statusIs(path, expected, role = 'guest', label) {
  const { status } = await get(path, role);
  rec(label ?? `${role.padEnd(9)} ${path}`, status === expected, `${status} (want ${expected})`);
  return status;
}

async function contains(path, needle, role, want = true) {
  const { body } = await get(path, role);
  const found = body.includes(needle);
  rec(`${role.padEnd(9)} ${want ? 'sees' : 'cannot see'} "${needle}"`, found === want,
      found ? 'present' : 'absent');
}

console.log(`\n  \x1b[1mHTTP suite — ${BASE}\x1b[0m  \x1b[2m(Postgres-backed)\x1b[0m\n`);
const AUTH_MODE = await authenticate();
console.log('');

/* ---- public routes ----------------------------------------------------- */
console.log('  \x1b[1mPublic routes\x1b[0m');
for (const p of ['/', '/products', '/products?category=mig-wire', '/products?q=E7018',
                 '/products?view=table&stock=low_stock', '/products/unitech-mig-er70s-6-1-20mm',
                 '/login', '/robots.txt', '/sitemap.xml',
                 '/datasheets/unitech-lohy-7018.pdf', '/products/e6013.svg']) {
  await statusIs(p, 200, 'guest', `  ${p}`);
}
await statusIs('/nonexistent-page', 404, 'guest', '  /nonexistent-page');

/* ---- catalogue data comes from Postgres -------------------------------- */
console.log('\n  \x1b[1mCatalogue (read from Postgres)\x1b[0m');
const counts = [
  ['/products', 12, 'all SKUs'],
  ['/products?category=tig-wire', 2, 'TIG Wire'],
  ['/products?category=welding-electrodes', 4, 'Welding Electrodes'],
  ['/products?q=E7018', 2, 'search E7018'],
  ['/products?stock=low_stock', 2, 'low stock'],
  ['/products?dia=1.2', 2, 'Ø 1.2 mm'],
];
for (const [path, want, label] of counts) {
  const { body } = await get(path, 'guest');
  const m = body.match(/(\d+)\s*(?:SKU|product)/i) || body.match(/Showing[^0-9]*(\d+)/i);
  const n = m ? Number(m[1]) : null;
  rec(`  ${label.padEnd(22)} = ${want}`, n === want, n === null ? 'count not found in page' : `got ${n}`);
}
{
  const { body } = await get('/products?category=tig-wire&dia=0.8', 'guest');
  rec('  impossible filter → empty state', /No SKUs match/i.test(body), '');
}

/* ---- price visibility -------------------------------------------------- */
console.log('\n  \x1b[1mOwner-controlled price visibility\x1b[0m');
{
  const { body } = await get('/products', 'guest');
  rec('  price ranges render publicly', /₹\s?\d+\s*[–-]\s*₹?\s?\d+/.test(body), '');
  rec('  per-SKU "request" override honoured', /Request Price/i.test(body), '');
  rec('  exact stock qty hidden from public', !/\b1840\b/.test(body), '');
}

/* ---- RBAC route matrix ------------------------------------------------- */
console.log('\n  \x1b[1mRBAC route matrix\x1b[0m  \x1b[2m(200 = allowed, 307 = redirected)\x1b[0m');
const ROUTES = ['/admin', '/admin/products', '/admin/stock', '/admin/inquiries',
                '/admin/users', '/admin/settings', '/admin/audit'];
const EXPECT = {
  owner:     [200, 200, 200, 200, 200, 200, 200],
  sales:     [200, 200, 307, 200, 307, 307, 307],
  warehouse: [200, 307, 200, 307, 307, 307, 307],
  buyer:     [307, 307, 307, 307, 307, 307, 307],
  guest:     [307, 307, 307, 307, 307, 307, 307],
};
const header = '           ' + ROUTES.map((r) => r.replace('/admin', '').replace('/', '') || 'home').map((s) => s.padStart(10)).join('');
console.log('  \x1b[2m' + header + '\x1b[0m');
for (const [role, expected] of Object.entries(EXPECT)) {
  const got = [];
  for (const r of ROUTES) got.push((await get(r, role)).status);
  const ok = got.every((g, i) => g === expected[i]);
  rec(`  matrix: ${role}`, ok, ok ? '' : `got ${got.join(',')} want ${expected.join(',')}`);
  console.log(`  ${ok ? '\x1b[32m✓\x1b[0m' : '\x1b[31m✗\x1b[0m'} ${role.padEnd(9)}` +
              got.map((g, i) => `\x1b[${g === expected[i] ? '2' : '31'}m${String(g).padStart(10)}\x1b[0m`).join(''));
}

/* ---- role landing screens ---------------------------------------------- */
if (AUTH_MODE === 'session') {
  console.log('\n  \x1b[1mRole landing screens\x1b[0m  \x1b[2m(where /login sends a signed-in user)\x1b[0m');
  const LANDING = {
    owner: '/admin',
    sales: '/admin/inquiries',
    warehouse: '/admin/stock',
    buyer: '/',
  };
  for (const [role, want] of Object.entries(LANDING)) {
    const r = await fetch(`${BASE}/login`, {
      headers: { cookie: COOKIE[role] },
      redirect: 'manual',
    });
    // Buyer holds no admin.access, so /login renders the form rather than
    // redirecting — their landing screen is the storefront by definition.
    const got = r.status === 307 || r.status === 302 ? r.headers.get('location') : '/';
    const path = got?.startsWith('http') ? new URL(got).pathname : got;
    rec(`  ${role.padEnd(9)} lands on ${want}`, path === want, `got ${path}`);
  }
}

/* ---- admin content gating ---------------------------------------------- */
console.log('\n  \x1b[1mNavigation and content gating\x1b[0m');
await contains('/admin', 'Staff &amp; Roles', 'owner', true);
await contains('/admin', 'Staff &amp; Roles', 'sales', false);
await contains('/admin', 'Staff &amp; Roles', 'warehouse', false);
await contains('/admin', 'Audit Log', 'owner', true);
await contains('/admin', 'Audit Log', 'sales', false);
await contains('/admin', 'Stock Control', 'warehouse', true);
await contains('/admin', 'Stock Control', 'sales', false);
await contains('/admin/inquiries', 'Shakti Boilers', 'owner', true);
await contains('/admin/settings', 'Bulk import', 'owner', true);
await contains('/admin/stock', 'Unitech LoHy 7018', 'warehouse', true);

/* ---- price redaction in the RSC payload -------------------------------- */
console.log('\n  \x1b[1mPrice redaction (raw RSC flight payload)\x1b[0m');
for (const role of ['warehouse', 'owner']) {
  const { body } = await get('/admin/stock', role);
  const hits = ['price_min', 'price_max', 'price_visibility', '\\"price\\"']
    .filter((t) => body.includes(t));
  if (role === 'warehouse') {
    rec('  warehouse payload carries no price fields', hits.length === 0,
        hits.length ? `LEAKED: ${hits.join(', ')}` : 'clean');
  } else {
    rec('  owner payload still carries prices', hits.length > 0, hits.join(', ') || 'MISSING');
  }
}

/* ---- summary ----------------------------------------------------------- */
const pad = Math.max(...results.map((r) => r.name.length));
console.log('\n  \x1b[1mResults\x1b[0m');
for (const r of results) {
  if (!r.pass) console.log(`  \x1b[31mFAIL\x1b[0m  ${r.name.padEnd(pad)}  \x1b[2m${r.detail}\x1b[0m`);
}
const failed = results.filter((r) => !r.pass).length;
console.log(`\n  ${results.length - failed}/${results.length} passed` +
            (failed ? `, \x1b[31m${failed} failed\x1b[0m\n` : ' \x1b[32m— all clear\x1b[0m\n'));
process.exit(failed ? 1 : 0);
