'use server';

import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';

import { DEMO_ROLE_COOKIE } from '@/lib/auth';
import { isDemoMode } from '@/lib/config';
import { resetDemoDb } from '@/lib/data/demo-store';
import { ROLES, type Role } from '@/lib/types';

/**
 * Demo Role Switcher.
 *
 * Guarded twice: this action refuses to write the cookie unless
 * NEXT_PUBLIC_DEMO_MODE === 'true', and `getActor` ignores the cookie under the
 * same condition. Flip the env flag off and the switcher is inert, not merely
 * hidden. It is also a no-op once a real session cookie exists, because a
 * genuine session takes precedence in getActor.
 */
export async function setDemoRole(role: Role): Promise<{ ok: boolean }> {
  if (!isDemoMode) return { ok: false };
  if (!(ROLES as readonly string[]).includes(role)) return { ok: false };

  const store = await cookies();
  store.set(DEMO_ROLE_COOKIE, role, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 60 * 60 * 8,
  });

  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function resetDemoData(): Promise<{ ok: boolean }> {
  if (!isDemoMode) return { ok: false };
  resetDemoDb();
  revalidatePath('/', 'layout');
  return { ok: true };
}
