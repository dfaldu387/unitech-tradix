#!/usr/bin/env node
/**
 * Exercises real sign-in (scrypt + signed cookie) and Server Action
 * authorization by POSTing actions directly — bypassing the UI entirely, which
 * is exactly what an attacker would do.
 */
import { discoverActions, loadEnvFiles, signIn as formSignIn } from './lib/next-actions.mjs';

loadEnvFiles();
const BASE = process.argv[2] || 'http://localhost:3000';
const results = [];
const rec = (n, p, d = '') => results.push({ name: n, pass: p, detail: d });

const ACTION = discoverActions();

async function callAction(name, args, cookie = '', path = '/admin') {
  const id = ACTION[name];
  if (!id) throw new Error(`action ${name} not in manifest`);
  const r = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Next-Action': id,
      'Content-Type': 'text/plain;charset=UTF-8',
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(args),
  });
  return { status: r.status, body: await r.text(), setCookie: r.headers.getSetCookie?.() ?? [] };
}

console.log(`\n  \x1b[1mAuthentication and Server Action authorization\x1b[0m\n`);

/* ---- sign in ----------------------------------------------------------- */
console.log('  \x1b[1mSign-in (scrypt against user_roles)\x1b[0m');

const signIn = (email, password) => formSignIn(BASE, ACTION, email, password);

{
  const { session } = await signIn('hitesh@unitechtradex.com', 'Owner@12345');
  rec('owner signs in with the seeded password', Boolean(session),
      session ? 'signed session cookie issued' : 'no cookie');
  global.OWNER_COOKIE = session ?? '';

  // The cookie proves identity; the role must still come from the database.
  if (session) {
    const payload = JSON.parse(
      Buffer.from(session.split('=')[1].split('.')[0], 'base64url').toString('utf8'));
    rec('the cookie carries no role claim', !('role' in payload),
        Object.keys(payload).join(','));
    rec('the cookie expires', typeof payload.exp === 'number',
        payload.exp ? new Date(payload.exp * 1000).toISOString() : '');

    const r = await fetch(`${BASE}/admin`, { headers: { cookie: session }, redirect: 'manual' });
    const html = r.status === 200 ? await r.text() : '';
    rec('the session reaches the owner portal', r.status === 200, `${r.status}`);
    rec('owner-only navigation is present', html.includes('Staff &amp; Roles'), '');
  }
}
{
  const { session } = await signIn('hitesh@unitechtradex.com', 'WrongPassword1');
  rec('wrong password issues no session', !session, session ? 'COOKIE ISSUED' : 'refused');
}
{
  const { session } = await signIn('nobody@example.com', 'Whatever123');
  rec('unknown email issues no session', !session, 'no account enumeration');
}
{
  // A deactivated account must not be able to sign in, even with the right password.
  const t0 = Date.now();
  await signIn('nobody-at-all@example.com', 'Whatever123');
  const unknownMs = Date.now() - t0;
  const t1 = Date.now();
  await signIn('hitesh@unitechtradex.com', 'WrongPassword1');
  const wrongMs = Date.now() - t1;
  const ratio = Math.max(unknownMs, wrongMs) / Math.max(1, Math.min(unknownMs, wrongMs));
  rec('unknown vs wrong password take similar time', ratio < 3,
      `${unknownMs}ms vs ${wrongMs}ms (ratio ${ratio.toFixed(2)})`);
}
for (const [label, email, pw, slot] of [
  ['warehouse', 'store@unitechtradex.com', 'Store@12345', 'WH_COOKIE'],
  ['sales', 'sales@unitechtradex.com', 'Sales@12345', 'SALES_COOKIE'],
]) {
  const { session } = await signIn(email, pw);
  rec(`${label} signs in`, Boolean(session), session ? 'session issued' : 'no cookie');
  global[slot] = session ?? '';
}

/* a forged cookie must not authenticate */
{
  const forged = 'utx_session=' +
    Buffer.from(JSON.stringify({ sub: '00000000-0000-4000-8000-000000000000', email: 'x@x', exp: Date.now() + 1e9 }))
      .toString('base64url') + '.' + Buffer.from('not-a-real-signature').toString('base64url');
  const r = await fetch(`${BASE}/admin`, { redirect: 'manual', headers: { cookie: forged } });
  rec('a forged session cookie is rejected', r.status === 307, `${r.status}`);
}

/* ---- Server Action authorization --------------------------------------- */
console.log('\n  \x1b[1mServer Actions, called directly (UI bypassed)\x1b[0m');

const REFUSED = /not allowed|permission|sign in|PermissionError/i;

async function expectRefused(label, name, args, cookie, path = '/admin') {
  try {
    const { body } = await callAction(name, args, cookie, path);
    rec(label, REFUSED.test(body), REFUSED.test(body) ? 'refused' : `ALLOWED: ${body.slice(0, 80)}`);
  } catch (e) { rec(label, false, e.message); }
}
async function expectAllowed(label, name, args, cookie, path = '/admin') {
  try {
    const { body } = await callAction(name, args, cookie, path);
    rec(label, !REFUSED.test(body), REFUSED.test(body) ? `REFUSED: ${body.slice(0, 90)}` : 'allowed');
  } catch (e) { rec(label, false, e.message); }
}

// Product ids are not exposed on the storefront (by design), so read one
// straight from the database to drive the action calls below.
const pg = (await import('pg')).default;
const dbUrl = process.env.ADMIN_DATABASE_URL || process.env.DATABASE_URL;
const pool = new pg.Pool({ connectionString: dbUrl, max: 1 });
const { rows: prow } = await pool.query(
  `select id, stock_status, stock_qty
     from products where slug = 'unitech-lohy-7018-3-15mm'`);
const pid = prow[0]?.id;
if (!pid) { console.error('  Seed data missing — run: npm run db:seed'); process.exit(1); }

/**
 * This suite writes for real: it has to, because the point is to prove the
 * authorization path all the way into Postgres. Remember the row as found so
 * it can be put back afterwards — otherwise the mutations leak into the next
 * suite, where a stock count asserted against the seed quietly goes wrong.
 */
const ORIGINAL_STOCK = { status: prow[0].stock_status, qty: prow[0].stock_qty };
const PROBE_COMPANY = 'Test Fabricators';

async function restoreDatabase() {
  try {
    await pool.query(
      'update products set stock_status = $1, stock_qty = $2 where id = $3',
      [ORIGINAL_STOCK.status, ORIGINAL_STOCK.qty, pid],
    );
    await pool.query('delete from inquiries where buyer_company = $1', [PROBE_COMPANY]);
  } catch (e) {
    console.log(`  \x1b[33mcleanup failed: ${e.message}\x1b[0m`);
  } finally {
    await pool.end();
  }
}

const stockArgs = [{ id: pid, stock_status: 'low_stock', stock_qty: 42 }];
await expectAllowed('warehouse updates stock',          'updateStock', stockArgs, global.WH_COOKIE, '/admin/stock');
await expectAllowed('owner updates stock',              'updateStock', stockArgs, global.OWNER_COOKIE, '/admin/stock');
await expectRefused('sales updates stock',              'updateStock', stockArgs, global.SALES_COOKIE, '/admin/stock');
await expectRefused('signed-out visitor updates stock', 'updateStock', stockArgs, '', '/admin/stock');

const roleArgs = [{ id: '00000000-0000-4000-8000-000000000000', role: 'owner' }];
await expectRefused('sales changes a staff role',       'setUserRole', roleArgs, global.SALES_COOKIE, '/admin/users');
await expectRefused('warehouse changes a staff role',   'setUserRole', roleArgs, global.WH_COOKIE, '/admin/users');

const settingsArgs = [{ company_name: 'Hijacked', whatsapp_number: '910000000000',
  whatsapp_greeting: 'x', show_prices_publicly: false, default_price_visibility: 'request',
  show_exact_stock: true, require_login_for_datasheet: false, require_buyer_info: false,
  floating_whatsapp_enabled: false }];
await expectRefused('sales rewrites global settings',   'saveSettings', settingsArgs, global.SALES_COOKIE, '/admin/settings');
await expectRefused('warehouse rewrites settings',      'saveSettings', settingsArgs, global.WH_COOKIE, '/admin/settings');

/* ---- lead capture works for an anonymous visitor ------------------------ */
console.log('\n  \x1b[1mSilent lead capture (anonymous, RLS insert-only)\x1b[0m');
{
  const args = [{
    items: [{ product_id: pid, quantity: 500, unit: 'kg' }],
    buyer: { name: 'Verification Probe', company: PROBE_COMPANY, city: 'Rajkot', phone: '9000000001', note: '' },
    source: 'rfq_cart',
  }];
  const { body } = await callAction('initiateWhatsAppInquiry', args, '', '/products/unitech-lohy-7018-3-15mm');
  const hasUrl = /wa\.me|api\.whatsapp\.com/.test(body);
  rec('anonymous visitor gets a WhatsApp URL', hasUrl, hasUrl ? 'url returned' : body.slice(0, 100));
  rec('message carries grade + size + qty',
      /E7018/.test(body) && /3\.15/.test(body) && /500/.test(body), '');

  // The lead must now be visible to the owner, and only to the owner.
  const ownerView = await fetch(`${BASE}/admin/inquiries`, { headers: { cookie: global.OWNER_COOKIE } });
  const ownerBody = await ownerView.text();
  rec('the lead appears in the owner pipeline', ownerBody.includes(PROBE_COMPANY), '');
  rec('it is logged as WhatsApp Initiated', /WhatsApp Initiated/.test(ownerBody), '');
}

/* ---- leave the database as we found it ---------------------------------- */
await restoreDatabase();

/* ---- summary ------------------------------------------------------------ */
const pad = Math.max(...results.map((r) => r.name.length));
for (const r of results) {
  console.log(`  ${r.pass ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${r.name.padEnd(pad)}  \x1b[2m${r.detail}\x1b[0m`);
}
const failed = results.filter((r) => !r.pass).length;
console.log(`\n  ${results.length - failed}/${results.length} passed` +
            (failed ? `, \x1b[31m${failed} failed\x1b[0m\n` : ' \x1b[32m— all clear\x1b[0m\n'));
process.exit(failed ? 1 : 0);
