#!/usr/bin/env node
/**
 * Proves the row-level security policies in db/migrations/0002_rls.sql actually
 * refuse what the UI hides — connecting as the UNPRIVILEGED role, because a
 * superuser bypasses RLS and would make every one of these pass vacuously.
 *
 *   APP_DATABASE_URL=postgresql://unitech_app:...@localhost:55432/unitech_tradex \
 *     node scripts/verify-rls.mjs
 *
 * Every check runs inside a transaction that is rolled back, so the catalogue
 * is left exactly as it was.
 */
import { readFileSync, existsSync } from 'node:fs';
import pg from 'pg';

for (const f of ['.env.local', '.env']) {
  if (!existsSync(f)) continue;
  for (const raw of readFileSync(f, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    if (!(k in process.env)) process.env[k] = line.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
  }
}

const URL = process.env.APP_DATABASE_URL || process.env.DATABASE_URL;
if (!URL) { console.error('Set APP_DATABASE_URL (the unitech_app role).'); process.exit(1); }

const pool = new pg.Pool({ connectionString: URL, max: 2, connectionTimeoutMillis: 5000 });
const results = [];
const rec = (name, pass, detail = '') => results.push({ name, pass, detail });

async function asRole(role, fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query(
      `select set_config('app.user_role',$1,true), set_config('app.user_email',$2,true)`,
      [role, `${role}@test.local`],
    );
    return await fn(c);
  } finally {
    try { await c.query('ROLLBACK'); } catch {}
    c.release();
  }
}

async function denied(label, role, sql, params = []) {
  try {
    const r = await asRole(role, (c) => c.query(sql, params));
    const n = r.rowCount ?? 0;
    rec(label, n === 0, n === 0 ? 'blocked (0 rows affected)' : `LEAKED ${n} row(s)`);
  } catch (e) { rec(label, true, `blocked: ${e.message.slice(0, 55)}`); }
}

async function allowed(label, role, sql, params = []) {
  try {
    const r = await asRole(role, (c) => c.query(sql, params));
    rec(label, (r.rowCount ?? 0) > 0, `${r.rowCount ?? 0} row(s)`);
  } catch (e) { rec(label, false, `REFUSED: ${e.message.slice(0, 65)}`); }
}

const { rows } = await pool.query(
  "select id from products where slug = 'unitech-lohy-7018-3-15mm'",
);
const pid = rows[0]?.id;
if (!pid) { console.error('Seed data missing — run: npm run db:seed'); process.exit(1); }

const { rows: su } = await pool.query(
  'select rolsuper from pg_roles where rolname = current_user',
);
if (su[0]?.rolsuper) {
  console.error('\n  \x1b[31mConnected as a SUPERUSER — RLS is bypassed and these checks would be meaningless.\x1b[0m');
  console.error('  Run npm run db:approle and use the unitech_app connection string.\n');
  process.exit(1);
}

console.log('\n  \x1b[1mRow-level security — enforced by Postgres, not by the UI\x1b[0m');
console.log('  \x1b[2mconnected as a non-superuser; every check rolls back\x1b[0m\n');

/* catalogue ------------------------------------------------------------- */
await allowed('guest reads the published catalogue',   'guest', 'select id from products');
await denied ('guest inserts a product',               'guest', "insert into products (slug,name,category_id) select 'x','X',id from categories limit 1 returning id");
await denied ('guest deletes a product',               'guest', 'delete from products where id=$1 returning id', [pid]);
await denied ('sales deletes a product',               'sales', 'delete from products where id=$1 returning id', [pid]);
await allowed('owner deletes a product',               'owner', 'delete from products where id=$1 returning id', [pid]);
await allowed('sales renames a product',               'sales', "update products set name='Sales Edit' where id=$1 returning id", [pid]);
await denied ('warehouse renames a product',           'warehouse', "update products set name='Hacked' where id=$1 returning id", [pid]);
await denied ('warehouse changes a price',             'warehouse', 'update products set price_max=1 where id=$1 returning id', [pid]);
await denied ('warehouse unpublishes a product',       'warehouse', 'update products set is_published=false where id=$1 returning id', [pid]);
await allowed('warehouse updates stock',               'warehouse', "update products set stock_status='low_stock', stock_qty=5 where id=$1 returning id", [pid]);

/* inquiries -------------------------------------------------------------- */
// No RETURNING: the SELECT policy denies guests reading inquiries back, and
// Postgres applies that policy to a RETURNING clause. See createInquiry().
await (async () => {
  try {
    const r = await asRole('guest', (c) => c.query(
      "insert into inquiries (items,buyer_name,source,status) values ('[]'::jsonb,'Walk-in','product','whatsapp_initiated')"));
    rec('anonymous visitor logs an inquiry', (r.rowCount ?? 0) === 1, `${r.rowCount} row(s) written`);
  } catch (e) { rec('anonymous visitor logs an inquiry', false, `REFUSED: ${e.message.slice(0, 60)}`); }
})();
await denied ('…but cannot read it back',              'guest', "insert into inquiries (items,source,status) values ('[]'::jsonb,'product','new') returning id");
await denied ('guest reads the lead pipeline',         'guest', 'select id from inquiries');
await denied ('warehouse reads the lead pipeline',     'warehouse', 'select id from inquiries');
await allowed('sales reads the lead pipeline',         'sales', 'select id from inquiries');
await allowed('owner reads the lead pipeline',         'owner', 'select id from inquiries');

/* settings --------------------------------------------------------------- */
await allowed('storefront reads settings',             'guest', 'select whatsapp_number from site_settings');
await denied ('sales changes the WhatsApp number',     'sales', "update site_settings set whatsapp_number='910000000000' where id=1 returning id");
await denied ('warehouse hides prices globally',       'warehouse', 'update site_settings set show_prices_publicly=false where id=1 returning id');
await allowed('owner changes settings',                'owner', "update site_settings set whatsapp_greeting='Hi' where id=1 returning id");

/* roles ------------------------------------------------------------------ */
await denied ('sales promotes itself to owner',        'sales', "update user_roles set role='owner' where email='sales@unitechtradex.com' returning id");
await denied ('warehouse promotes itself to owner',    'warehouse', "update user_roles set role='owner' where email='store@unitechtradex.com' returning id");
await allowed('owner changes a role',                  'owner', "update user_roles set role='sales' where email='buyer@deccanfab.in' returning id");

try {
  await asRole('owner', (c) =>
    c.query("update user_roles set role='sales' where email='hitesh@unitechtradex.com'"));
  rec('the last owner cannot be demoted', false, 'DEMOTION SUCCEEDED');
} catch (e) {
  rec('the last owner cannot be demoted', /last active owner/.test(e.message), e.message.slice(0, 45));
}

/* audit ------------------------------------------------------------------ */
// Seeded on the spot so this does not depend on earlier suites having left
// rows behind; the transaction is rolled back either way.
await asRole('owner', async (c) => {
  await c.query(
    `insert into audit_logs (actor_email, actor_role, action, entity, entity_label)
     values ('hitesh@unitechtradex.com','owner','test.read','product','RLS probe')`);
  const r = await c.query('select id from audit_logs');
  rec('owner reads the audit log', (r.rowCount ?? 0) > 0, `${r.rowCount} row(s)`);
});
await denied ('sales reads the audit log',             'sales', 'select id from audit_logs');
await denied ('warehouse reads the audit log',         'warehouse', 'select id from audit_logs');

for (const [label, sql] of [
  ['the audit log cannot be deleted', 'delete from audit_logs'],
  ['the audit log cannot be rewritten', "update audit_logs set action='tampered'"],
]) {
  try {
    const r = await asRole('owner', async (c) => {
      await c.query(
        `insert into audit_logs (actor_email, actor_role, action, entity, entity_label)
         values ('hitesh@unitechtradex.com','owner','test.tamper','product','RLS probe')`);
      return c.query(sql);
    });
    rec(label, (r.rowCount ?? 0) === 0, `${r.rowCount ?? 0} row(s) affected`);
  } catch { rec(label, true, 'blocked'); }
}

/* self-service profile ----------------------------------------------------
 *
 * user_roles_touch_login lets any signed-in user UPDATE their own row, and a
 * policy chooses rows rather than columns. guard_self_user_update is what
 * keeps "change your own name" from also meaning "make yourself the owner",
 * so it is checked here rather than trusted.
 */
async function asUser(role, email, fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const { rows } = await c.query(
      'select id from user_roles where email = $1', [email]);
    if (!rows[0]) throw new Error(`seed user ${email} missing`);
    await c.query(
      `select set_config('app.user_role',$1,true),
              set_config('app.user_email',$2,true),
              set_config('app.user_id',$3,true)`,
      [role, email, rows[0].id],
    );
    return await fn(c, rows[0].id);
  } finally {
    try { await c.query('ROLLBACK'); } catch {}
    c.release();
  }
}

async function selfUpdate(label, column, value, expect) {
  try {
    const r = await asUser('warehouse', 'store@unitechtradex.com', (c, id) =>
      c.query(`update user_roles set ${column} = $1 where id = $2`, [value, id]));
    const n = r.rowCount ?? 0;
    const ok = expect === 'allowed' ? n === 1 : n === 0;
    rec(label, ok, `${n} row(s) affected`);
  } catch (e) {
    rec(label, expect === 'denied', `blocked: ${e.message.slice(0, 50)}`);
  }
}

await selfUpdate('warehouse may rename itself',            'full_name', 'Renamed', 'allowed');
await selfUpdate('warehouse may change its own email',     'email', 'new-store@unitechtradex.com', 'allowed');
await selfUpdate('warehouse may change its own password',  'password_hash', 'scrypt$1$1$1$a$b', 'allowed');
await selfUpdate('warehouse may NOT promote itself',       'role', 'owner', 'denied');
await selfUpdate('warehouse may NOT reactivate itself',    'is_active', false, 'denied');

try {
  const r = await asUser('warehouse', 'store@unitechtradex.com', (c) =>
    c.query("update user_roles set full_name = 'Hijacked' where email = 'hitesh@unitechtradex.com'"));
  rec('warehouse may NOT edit another account', (r.rowCount ?? 0) === 0, `${r.rowCount ?? 0} row(s)`);
} catch (e) { rec('warehouse may NOT edit another account', true, `blocked: ${e.message.slice(0, 40)}`); }

try {
  const r = await asUser('owner', 'hitesh@unitechtradex.com', (c) =>
    c.query("update user_roles set full_name = 'Set by owner' where email = 'store@unitechtradex.com'"));
  rec('owner may edit another account', (r.rowCount ?? 0) === 1, `${r.rowCount ?? 0} row(s)`);
} catch (e) { rec('owner may edit another account', false, e.message.slice(0, 50)); }

/* drafts ----------------------------------------------------------------- */
await asRole('owner', async (c) => {
  await c.query("update products set is_published=false where slug='unitech-tig-er316l-2-00mm'");
  const seen = await c.query("select 1 from products where slug='unitech-tig-er316l-2-00mm'");
  rec('staff see unpublished drafts', seen.rowCount === 1, `${seen.rowCount} row(s)`);
});

const pad = Math.max(...results.map((r) => r.name.length));
for (const r of results) {
  console.log(`  ${r.pass ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${r.name.padEnd(pad)}  \x1b[2m${r.detail}\x1b[0m`);
}
const failed = results.filter((r) => !r.pass).length;
console.log(
  `\n  ${results.length - failed}/${results.length} passed` +
  (failed ? `, \x1b[31m${failed} failed\x1b[0m\n` : '\n'),
);

await pool.end();
process.exit(failed ? 1 : 0);
