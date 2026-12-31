'use server';

import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { isDbConfigured, isDemoMode } from '@/lib/config';
import { findUserForLogin, recordLogin } from '@/lib/data';
import { fakeVerify, verifyPassword } from '@/lib/auth/password';
import { clearSessionCookie, setSessionCookie } from '@/lib/auth/session';
import { DEMO_ROLE_COOKIE } from '@/lib/auth';
import { homePathFor } from '@/lib/permissions';
import type { ActionResult } from '@/lib/types';

const credentials = z.object({
  email: z.email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

/**
 * Sign in against `user_roles`.
 *
 * One generic failure message for every reason (unknown email, wrong password,
 * deactivated account), and a decoy hash when the email does not exist, so the
 * response neither says nor times which addresses are registered.
 */
export async function signIn(
  prevOrForm: unknown,
  maybeForm?: FormData,
): Promise<ActionResult<{ redirectTo: string }>> {
  // useActionState calls this as (prevState, formData); a plain <form action>
  // and direct POSTs call it as (formData). Accept either rather than throwing
  // an opaque 500 on `undefined.get`.
  const formData =
    maybeForm instanceof FormData
      ? maybeForm
      : prevOrForm instanceof FormData
        ? prevOrForm
        : null;

  if (!formData) {
    return { ok: false, error: 'No sign-in details were submitted.' };
  }

  const parsed = credentials.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      ok: false,
      error: 'Please check your details.',
      fieldErrors: flat.fieldErrors as Record<string, string[]>,
    };
  }

  if (!isDbConfigured) {
    return {
      ok: false,
      error: isDemoMode
        ? 'Sign-in needs a Postgres database. This build is running on demo data — use the Demo Role Switcher at the bottom of the screen to view the portal as Owner, Sales or Warehouse.'
        : 'Sign-in needs a Postgres database, and none is configured. Set DATABASE_URL and run `npm run setup`.',
    };
  }

  const GENERIC = 'That email and password do not match an active account.';

  try {
    const user = await findUserForLogin(parsed.data.email);

    if (!user || !user.password_hash || !user.is_active) {
      await fakeVerify();
      return { ok: false, error: GENERIC };
    }

    const valid = await verifyPassword(parsed.data.password, user.password_hash);
    if (!valid) return { ok: false, error: GENERIC };

    await setSessionCookie(user.id, user.email);
    await recordLogin(user.id, user.email);

    // A real session supersedes any demo role left over from the switcher.
    if (isDemoMode) {
      const store = await cookies();
      store.delete(DEMO_ROLE_COOKIE);
    }

    revalidatePath('/', 'layout');
    // Role decides the screen, not a generic /admin: sales opens on the
    // inquiry pipeline, warehouse on stock control, owner on the dashboard.
    return { ok: true, data: { redirectTo: homePathFor(user.role) } };
  } catch (err) {
    // Without this the sign-in form shows an opaque 500 and the reason is
    // buried in the server log. Log the cause, show something actionable.
    console.error('[unitech-tradex] sign-in failed', err);
    const message = err instanceof Error ? err.message : String(err);
    if (/ECONNREFUSED|ENOTFOUND|timeout|terminat/i.test(message)) {
      return { ok: false, error: 'Cannot reach the database. Is Postgres running?' };
    }
    return { ok: false, error: 'Sign-in is temporarily unavailable. Please try again.' };
  }
}

export async function signOut() {
  await clearSessionCookie();
  if (isDemoMode) {
    const store = await cookies();
    store.delete(DEMO_ROLE_COOKIE);
  }
  revalidatePath('/', 'layout');
  redirect('/');
}
