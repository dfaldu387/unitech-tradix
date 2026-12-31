import 'server-only';

import { Pool, type PoolClient, type QueryResultRow } from 'pg';

import { DATABASE_URL, isDbConfigured } from '@/lib/config';
import type { Role } from '@/lib/types';

/**
 * Postgres access layer (node-postgres).
 *
 * One pool per Node process, pinned to globalThis so Next's dev-mode module
 * reloading does not open a new pool on every edit and exhaust max_connections.
 */

const globalRef = globalThis as typeof globalThis & { __utxPool?: Pool };

export function getPool(): Pool {
  if (!isDbConfigured) {
    throw new Error('DATABASE_URL is not configured.');
  }
  if (!globalRef.__utxPool) {
    globalRef.__utxPool = new Pool({
      connectionString: DATABASE_URL,
      max: Number(process.env.PGPOOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      // Managed providers (Neon, RDS, Railway…) terminate plain connections.
      ssl: /\bsslmode=require\b/.test(DATABASE_URL) ? { rejectUnauthorized: false } : undefined,
    });
    globalRef.__utxPool.on('error', (err) => {
      console.error('[unitech-tradex] idle postgres client error', err);
    });
  }
  return globalRef.__utxPool;
}

/* -------------------------------------------------------------------------- */
/* Query helpers                                                              */
/* -------------------------------------------------------------------------- */

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const result = await getPool().query<T>(text, params as never[]);
  return result.rows;
}

export async function queryOne<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

/* -------------------------------------------------------------------------- */
/* RLS context                                                                */
/* -------------------------------------------------------------------------- */

export interface DbActor {
  userId: string | null;
  email: string | null;
  role: Role;
}

/**
 * Runs `fn` inside a transaction that carries the caller's identity, so the
 * row-level security policies in 0002_rls.sql can see who is asking.
 *
 * Plain Postgres has no `auth.uid()`. We set two transaction-local GUCs
 * instead — `app.user_id` and `app.user_role` — and the SQL helper functions
 * `app_user_id()` / `app_role()` read them. `SET LOCAL` means the values are
 * discarded when the transaction ends, so a pooled connection can never carry
 * one caller's identity into the next request.
 *
 * The audit triggers read the same GUCs, which is why a price change made
 * through this portal records the right actor.
 */
export async function withActor<T>(
  actor: DbActor,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `select
         set_config('app.user_id',    $1, true),
         set_config('app.user_email', $2, true),
         set_config('app.user_role',  $3, true)`,
      [actor.userId ?? '', actor.email ?? '', actor.role],
    );
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      /* the connection is already broken; the pool will discard it */
    }
    throw err;
  } finally {
    client.release();
  }
}

/** Convenience: a single statement run with the actor's identity attached. */
export async function queryAs<T extends QueryResultRow = QueryResultRow>(
  actor: DbActor,
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  return withActor(actor, async (client) => {
    const result = await client.query<T>(text, params as never[]);
    return result.rows;
  });
}

export async function queryOneAs<T extends QueryResultRow = QueryResultRow>(
  actor: DbActor,
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await queryAs<T>(actor, text, params);
  return rows[0] ?? null;
}

/** Used by the health check and the migration runner. */
export async function ping(): Promise<boolean> {
  try {
    await query('select 1');
    return true;
  } catch {
    return false;
  }
}
