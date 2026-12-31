#!/usr/bin/env node
/**
 * Database CLI — no Supabase, no ORM, just node-postgres.
 *
 *   node scripts/db.mjs migrate        apply db/migrations/*.sql in order
 *   node scripts/db.mjs seed           load the 12 demo SKUs + staff accounts
 *   node scripts/db.mjs reset          drop the public schema, migrate, seed
 *   node scripts/db.mjs status         show what is applied and what is in the tables
 *   node scripts/db.mjs passwd <email> [password]   set or reset a password
 *
 * Reads DATABASE_URL from .env.local, then .env, then the environment.
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash, randomBytes, scrypt as scryptCb } from 'node:crypto';
import { promisify } from 'node:util';
import path from 'node:path';
import pg from 'pg';

const scrypt = promisify(scryptCb);

/* ----------------------------- env loading ------------------------------- */
function loadEnv() {
  for (const file of ['.env.local', '.env']) {
    if (!existsSync(file)) continue;
    for (const raw of readFileSync(file, 'utf8').split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) value = value.slice(1, -1);
      if (!(key in process.env)) process.env[key] = value;
    }
  }
}
loadEnv();

// Migrations create roles and alter RLS, so they use the privileged URL when
// one is configured. The app itself runs on the unprivileged DATABASE_URL.
const DATABASE_URL =
  process.env.ADMIN_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim();
if (!DATABASE_URL) {
  console.error(`
  DATABASE_URL is not set.

  Start a local Postgres with Docker:
    docker run -d --name unitech-postgres -p 55432:5432 \\
      -e POSTGRES_PASSWORD=unitech -e POSTGRES_DB=unitech_tradex postgres:17-alpine

  Then put this in .env.local:
    DATABASE_URL=postgresql://postgres:unitech@localhost:55432/unitech_tradex
`);
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 4 });
const MIGRATIONS_DIR = 'db/migrations';

const c = {
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

/* ------------------------------ migrate ---------------------------------- */
async function ensureMigrationsTable(client) {
  await client.query(`
    create table if not exists schema_migrations (
      filename   text primary key,
      checksum   text not null,
      applied_at timestamptz not null default now()
    )`);
}

function migrationFiles() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

async function migrate({ includeOptional = false } = {}) {
  const client = await pool.connect();
  try {
    await ensureMigrationsTable(client);
    const { rows: applied } = await client.query('select filename, checksum from schema_migrations');
    const seen = new Map(applied.map((r) => [r.filename, r.checksum]));

    let count = 0;
    /**
     * Once one migration is re-applied, every later one must be re-applied too.
     *
     * A later file may redefine something an earlier file created — 0004
     * replaces the audit function from 0001. Re-applying 0001 on its own would
     * silently put the old version back, because 0004's checksum had not
     * changed and it would be skipped. Migrations here are idempotent by
     * design, so replaying the tail is safe and keeps the database equal to
     * the files on disk rather than to the order they happened to be edited in.
     */
    let replayRest = false;
    for (const file of migrationFiles()) {
      // 0003 creates a database role; it needs superuser and is opt-in.
      if (file.startsWith('0003_') && !includeOptional) {
        console.log(c.dim(`  skip  ${file}  (run: npm run db:approle)`));
        continue;
      }
      if (file.startsWith('0003_')) {
        const pw = process.env.APP_DB_PASSWORD?.trim();
        if (!pw) {
          console.error(c.red('\n  APP_DB_PASSWORD is not set.'));
          console.error('  Pick a password for the unprivileged app role, then:');
          console.error(c.dim('    APP_DB_PASSWORD=<secret> npm run db:approle'));
          process.exit(1);
        }
        // Passed as a GUC so the secret never lands in the .sql file.
        await client.query('select set_config($1, $2, false)', ['unitech.app_password', pw]);
      }

      const sql = readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex').slice(0, 16);

      if (seen.has(file)) {
        if (seen.get(file) !== checksum) {
          console.log(c.yellow(`  changed ${file} — re-applying (migrations are idempotent)`));
          replayRest = true;
        } else if (replayRest) {
          console.log(c.yellow(`  replay  ${file} — an earlier migration changed`));
        } else {
          console.log(c.dim(`  ok    ${file}`));
          continue;
        }
      }

      process.stdout.write(`  apply ${file} … `);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          `insert into schema_migrations (filename, checksum) values ($1, $2)
             on conflict (filename) do update set checksum = excluded.checksum, applied_at = now()`,
          [file, checksum],
        );
        await client.query('COMMIT');
        console.log(c.green('done'));
        count += 1;
      } catch (err) {
        await client.query('ROLLBACK');
        console.log(c.red('failed'));
        throw err;
      }
    }
    console.log(count ? c.green(`\n  ${count} migration(s) applied.`) : c.dim('\n  Already up to date.'));
  } finally {
    client.release();
  }
}

/* -------------------------------- seed ----------------------------------- */
async function hashPassword(password) {
  const salt = randomBytes(16);
  const N = 2 ** 16, r = 8, p = 1;
  const derived = await scrypt(password.normalize('NFKC'), salt, 64, {
    N, r, p, maxmem: 192 * 1024 * 1024,
  });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

const STAFF = [
  { email: 'hitesh@unitechtradex.com', full_name: 'Hitesh Shah',   role: 'owner',     password: 'Owner@12345' },
  { email: 'sales@unitechtradex.com', full_name: 'Priya Desai',   role: 'sales',     password: 'Sales@12345' },
  { email: 'store@unitechtradex.com', full_name: 'Mahesh Rathod', role: 'warehouse', password: 'Store@12345' },
  { email: 'buyer@deccanfab.in',      full_name: 'Imran Shaikh',  role: 'buyer',     password: 'Buyer@12345' },
];

async function seed() {
  const sqlPath = 'db/seed.sql';
  if (!existsSync(sqlPath)) {
    console.error(c.red(`  ${sqlPath} is missing. Run: npm run gen:seed`));
    process.exit(1);
  }

  const client = await pool.connect();
  try {
    // The seed writes through RLS, so announce an owner for the transaction.
    process.stdout.write('  catalogue … ');
    await client.query(`select set_config('app.user_role','owner',false),
                               set_config('app.user_email','seed@unitechtradex.com',false)`);
    await client.query(readFileSync(sqlPath, 'utf8'));
    console.log(c.green('done'));

    process.stdout.write('  staff accounts … ');
    for (const u of STAFF) {
      const hash = await hashPassword(u.password);
      await client.query(
        `insert into user_roles (email, full_name, role, password_hash, is_active)
         values ($1, $2, $3::user_role, $4, true)
         on conflict (email) do update
           set full_name = excluded.full_name,
               role = excluded.role,
               password_hash = excluded.password_hash,
               is_active = true`,
        [u.email, u.full_name, u.role, hash],
      );
    }
    console.log(c.green('done'));

    console.log(`\n  ${c.bold('Sign in at /login with:')}`);
    for (const u of STAFF) {
      console.log(`    ${u.role.padEnd(10)} ${u.email.padEnd(30)} ${u.password}`);
    }
    console.log(c.yellow('\n  Demo passwords. Change them before this is reachable from the internet.'));
  } finally {
    client.release();
  }
}

/* -------------------------------- reset ---------------------------------- */
async function reset() {
  console.log(c.yellow('  dropping schema public …'));

  // Dropping the schema also drops every grant on it, so if the unprivileged
  // app role already exists, 0003 has to run again or the app loses access.
  const { rows: existing } = await pool.query(
    "select 1 from pg_roles where rolname = 'unitech_app'",
  );
  const needsAppRole = existing.length > 0;

  const client = await pool.connect();
  try {
    await client.query('drop schema public cascade');
    await client.query('create schema public');
  } finally {
    client.release();
  }

  // The grants are gone with the schema, so 0003 must run again. Its password
  // normally comes from APP_DB_PASSWORD, but when DATABASE_URL already points
  // at unitech_app the same secret is sitting right there — use it, rather
  // than completing a "successful" reset that leaves the app with no access.
  if (needsAppRole && !process.env.APP_DB_PASSWORD) {
    const recovered = appPasswordFromUrl(process.env.DATABASE_URL);
    if (recovered) {
      process.env.APP_DB_PASSWORD = recovered;
      console.log(c.dim('  restoring unitech_app grants (password from DATABASE_URL)'));
    } else {
      console.log(c.yellow('\n  unitech_app exists but APP_DB_PASSWORD is not set,'));
      console.log(c.yellow('  so its grants were NOT restored and the app will fail to read.'));
      console.log(c.dim('    APP_DB_PASSWORD=<secret> npm run db:approle\n'));
    }
  }
  await migrate({ includeOptional: needsAppRole && Boolean(process.env.APP_DB_PASSWORD) });
  await seed();
}

/** The unitech_app password out of a connection URL, when it is that role's. */
function appPasswordFromUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (decodeURIComponent(u.username) !== 'unitech_app') return null;
    return decodeURIComponent(u.password) || null;
  } catch {
    return null;
  }
}

/* -------------------------------- status --------------------------------- */
async function status() {
  const client = await pool.connect();
  try {
    const { rows: v } = await client.query('select version()');
    console.log(`  ${c.bold('server')}   ${v[0].version.split(',')[0]}`);
    console.log(`  ${c.bold('database')} ${DATABASE_URL.replace(/:\/\/([^:]+):[^@]*@/, '://$1:***@')}`);

    const { rows: me } = await client.query(
      'select current_user as name, rolsuper from pg_roles where rolname = current_user',
    );
    console.log(`  ${c.bold('as')}       ${me[0]?.name}${
      me[0]?.rolsuper ? c.dim('  (superuser — correct for migrations)') : ''
    }`);

    // What matters for security is the role the APP connects as, which is a
    // different URL when ADMIN_DATABASE_URL is set.
    const appUrl = process.env.DATABASE_URL?.trim();
    if (appUrl && appUrl !== DATABASE_URL) {
      const appPool = new pg.Pool({ connectionString: appUrl, max: 1, connectionTimeoutMillis: 5000 });
      try {
        const { rows } = await appPool.query(
          'select current_user as name, rolsuper from pg_roles where rolname = current_user',
        );
        const su = rows[0]?.rolsuper;

        // Being a non-superuser is only half the story: `drop schema public
        // cascade` takes every grant with it, leaving a role that looks
        // correct here and cannot read a single row. Prove the access.
        let reads = true;
        let readErr = '';
        try {
          await appPool.query('select 1 from products limit 1');
        } catch (e) {
          reads = false;
          readErr = e.message;
        }

        const verdict = su
          ? c.yellow('SUPERUSER — RLS is BYPASSED; see db/migrations/0003_app_role.sql')
          : reads
            ? c.green('non-superuser — RLS enforced')
            : c.red('non-superuser but has NO GRANTS — run npm run db:approle');
        console.log(`  ${c.bold('app as')}   ${rows[0]?.name}  ${verdict}`);
        if (!reads) console.log(`             ${c.dim(readErr)}`);
      } catch (e) {
        console.log(`  ${c.bold('app as')}   ${c.red('cannot connect: ' + e.message)}`);
      } finally {
        await appPool.end();
      }
    } else if (me[0]?.rolsuper) {
      console.log(`  ${c.bold('app as')}   ${c.yellow(
        'the same superuser — RLS is BYPASSED. Run npm run db:approle and set DATABASE_URL to unitech_app.')}`);
    }

    await ensureMigrationsTable(client);
    const { rows: mig } = await client.query(
      'select filename, applied_at from schema_migrations order by filename',
    );
    console.log(`\n  ${c.bold('migrations')}`);
    if (!mig.length) console.log(c.dim('    none applied'));
    for (const m of mig) {
      console.log(`    ${c.green('✓')} ${m.filename}  ${c.dim(m.applied_at.toISOString())}`);
    }

    console.log(`\n  ${c.bold('rows')}`);
    for (const t of ['categories', 'products', 'inquiries', 'user_roles', 'audit_logs']) {
      try {
        const { rows } = await client.query(`select count(*)::int as n from ${t}`);
        console.log(`    ${t.padEnd(14)} ${rows[0].n}`);
      } catch {
        console.log(`    ${t.padEnd(14)} ${c.dim('(missing)')}`);
      }
    }

    const { rows: rls } = await client.query(`
      select relname, relrowsecurity, relforcerowsecurity
        from pg_class where relname in
        ('categories','products','inquiries','site_settings','user_roles','audit_logs')
        order by relname`);
    console.log(`\n  ${c.bold('row-level security')}`);
    for (const r of rls) {
      const on = r.relrowsecurity ? c.green('enabled') : c.red('OFF');
      const forced = r.relforcerowsecurity ? c.green('forced') : c.yellow('not forced');
      console.log(`    ${r.relname.padEnd(14)} ${on}  ${forced}`);
    }
  } finally {
    client.release();
  }
}

/* -------------------------------- passwd --------------------------------- */
async function passwd(email, password) {
  if (!email) {
    console.error(c.red('  usage: node scripts/db.mjs passwd <email> [password]'));
    process.exit(1);
  }
  const pw = password || randomBytes(9).toString('base64url');
  const hash = await hashPassword(pw);
  const { rowCount } = await pool.query(
    'update user_roles set password_hash = $1 where lower(email) = lower($2)',
    [hash, email],
  );
  if (!rowCount) {
    console.error(c.red(`  no account with email ${email}`));
    process.exit(1);
  }
  console.log(c.green(`  password set for ${email}`));
  if (!password) console.log(`  new password: ${c.bold(pw)}`);
}

/* --------------------------------- main ---------------------------------- */
const [cmd, ...args] = process.argv.slice(2);

try {
  switch (cmd) {
    case 'migrate': await migrate({ includeOptional: args.includes('--with-app-role') }); break;
    case 'seed': await seed(); break;
    case 'reset': await reset(); break;
    case 'status': await status(); break;
    case 'passwd': await passwd(args[0], args[1]); break;
    default:
      console.log(`  usage: node scripts/db.mjs <migrate|seed|reset|status|passwd>`);
      process.exitCode = 1;
  }
} catch (err) {
  console.error(c.red(`\n  ${err.message}`));
  if (err.detail) console.error(c.dim(`  ${err.detail}`));
  if (err.hint) console.error(c.dim(`  hint: ${err.hint}`));
  process.exitCode = 1;
} finally {
  await pool.end();
}
