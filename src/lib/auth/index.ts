import 'server-only';

import { cookies } from 'next/headers';

import { isDbConfigured, isDemoMode } from '@/lib/config';
import { queryOne } from '@/lib/db';
import { demoDb } from '@/lib/data/demo-store';
import { ROLES, type Role } from '@/lib/types';
import { readSession } from './session';

export const DEMO_ROLE_COOKIE = 'utx_demo_role';

export interface Actor {
  userId: string | null;
  email: string | null;
  fullName: string | null;
  role: Role;
  /** True when the role came from the demo switcher rather than a real session. */
  simulated: boolean;
}

export const GUEST: Actor = {
  userId: null,
  email: null,
  fullName: null,
  role: 'guest',
  simulated: false,
};

function parseRole(value: string | undefined): Role | null {
  if (!value) return null;
  return (ROLES as readonly string[]).includes(value) ? (value as Role) : null;
}

/**
 * Resolves who is acting on this request.
 *
 * Order of precedence:
 *   1. A valid signed session cookie → role read fresh from `user_roles`. The
 *      cookie proves identity only; the database is the authority on role, so
 *      a demotion takes effect on the very next request.
 *   2. Demo mode only → the `utx_demo_role` cookie set by the Demo Role
 *      Switcher. Ignored outright when NEXT_PUBLIC_DEMO_MODE is not "true", so
 *      shipping with the flag off removes the bypass entirely.
 *   3. Guest.
 */
export async function getActor(): Promise<Actor> {
  if (isDbConfigured) {
    const session = await readSession();
    if (session) {
      const row = await queryOne<{
        id: string;
        email: string;
        full_name: string | null;
        role: Role;
        is_active: boolean;
        password_changed_at: Date | string | null;
      }>(
        `select id, email, full_name, role, is_active, password_changed_at
           from user_roles
          where id = $1`,
        [session.sub],
      );

      // A password change ends every session issued before it. Cookies are
      // stateless and signed, so there is nothing to delete; comparing the
      // token's issue time against this column achieves the same thing. The
      // seconds are truncated because `iat` is whole seconds and the column
      // is not — without that, the very cookie issued by a password change
      // would be a fraction of a second too old and log the user straight out.
      const changedAt = row?.password_changed_at
        ? Math.floor(new Date(row.password_changed_at).getTime() / 1000)
        : 0;
      const staleAfterPasswordChange = changedAt > session.iat;

      if (row?.is_active && !staleAfterPasswordChange) {
        return {
          userId: row.id,
          email: row.email,
          fullName: row.full_name,
          role: row.role,
          simulated: false,
        };
      }
      // Deactivated or deleted mid-session: fall through to guest.
    }
  }

  if (isDemoMode) {
    const store = await cookies();
    const role = parseRole(store.get(DEMO_ROLE_COOKIE)?.value);

    if (role && role !== 'guest') {
      if (isDbConfigured) {
        const row = await queryOne<{ id: string; email: string; full_name: string | null }>(
          `select id, email, full_name from user_roles
            where role = $1 and is_active order by created_at limit 1`,
          [role],
        );
        return {
          userId: row?.id ?? null,
          email: row?.email ?? null,
          fullName: row?.full_name ?? null,
          role,
          simulated: true,
        };
      }
      const profile = demoDb().users.find((u) => u.role === role);
      return {
        userId: profile?.id ?? null,
        email: profile?.email ?? null,
        fullName: profile?.full_name ?? null,
        role,
        simulated: true,
      };
    }
    if (role === 'guest') return { ...GUEST, simulated: true };
  }

  return GUEST;
}

/** Shorthand for the many call sites that only need the role. */
export async function getRole(): Promise<Role> {
  return (await getActor()).role;
}

/** The identity handed to Postgres so RLS policies and audit triggers see it. */
export function toDbActor(actor: Actor) {
  return { userId: actor.userId, email: actor.email, role: actor.role };
}

export { SESSION_COOKIE, setSessionCookie, clearSessionCookie, readSession } from './session';
