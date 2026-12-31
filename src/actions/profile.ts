'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getActor, toDbActor } from '@/lib/auth';
import { setSessionCookie } from '@/lib/auth/session';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { assertCan } from '@/lib/permissions';
import { getPasswordHash, updateUser } from '@/lib/data';
import { isDbConfigured } from '@/lib/config';
import type { ActionResult, UserRecord } from '@/lib/types';
import { run } from './_helpers';

/**
 * Self-service account management.
 *
 * Everything here acts on the caller's own row and nothing else: the id comes
 * from the session, never from the request, so there is no id to tamper with.
 * Postgres enforces the same thing from below — `user_roles_touch_login`
 * limits the rows and `guard_self_user_update` (0004_profile.sql) limits the
 * columns, so a hand-rolled request cannot promote its own role either.
 */

/** Shared preconditions for every action in this file. */
async function requireRealUser() {
  const actor = await getActor();
  assertCan(actor.role, 'profile.manage');

  if (!actor.userId) {
    throw new Error('You need to be signed in to change your account.');
  }

  // The Demo Role Switcher borrows a real staff member's identity so the
  // portal looks lived-in. It must never be able to change that person's
  // password — a visitor to a demo would own the account.
  if (actor.simulated) {
    throw new Error(
      'This is a simulated role from the demo switcher. Sign in properly to change an account.',
    );
  }

  if (!isDbConfigured) {
    throw new Error('Account changes need a Postgres database. This build runs on demo data.');
  }

  return actor;
}

/** Postgres unique_violation — the only way to learn an email is taken. */
function isDuplicateEmail(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === '23505';
}

const detailsSchema = z.object({
  full_name: z.string().trim().min(2, 'Enter your name.').max(120),
  email: z.email('Enter a valid email address.').max(160),
  current_password: z.string().optional(),
});

/**
 * Name and email.
 *
 * The email address is the sign-in identity, so changing it is treated as a
 * credential change and costs the current password. Changing only the display
 * name does not — asking for a password to fix a typo in "Rakesh" teaches
 * people to type their password into any box that asks.
 */
export async function updateMyProfile(
  input: z.input<typeof detailsSchema>,
): Promise<ActionResult<UserRecord>> {
  return run(async () => {
    const actor = await requireRealUser();
    const parsed = detailsSchema.parse(input);
    const db = toDbActor(actor);

    const emailChanged =
      parsed.email.toLowerCase() !== (actor.email ?? '').toLowerCase();

    if (emailChanged) {
      const hash = await getPasswordHash(db, actor.userId!);
      if (!hash) {
        throw new Error('This account has no password set, so its email cannot be changed here.');
      }
      if (!parsed.current_password) {
        throw new Error('Enter your current password to change your email address.');
      }
      const valid = await verifyPassword(parsed.current_password, hash);
      if (!valid) throw new Error('That is not your current password.');
    }

    let saved: UserRecord;
    try {
      saved = await updateUser(db, actor.userId!, {
        full_name: parsed.full_name,
        email: parsed.email,
      });
    } catch (err) {
      if (isDuplicateEmail(err)) {
        throw new Error('Another account already uses that email address.');
      }
      throw err;
    }

    // The session cookie carries the email, so reissue it or the old address
    // travels with every subsequent request.
    if (emailChanged) await setSessionCookie(saved.id, saved.email);

    revalidatePath('/admin', 'layout');
    revalidatePath('/admin/users');
    return saved;
  });
}

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password.'),
    new_password: z
      .string()
      .min(10, 'Use at least 10 characters.')
      .max(200, 'That is longer than 200 characters.'),
    confirm_password: z.string(),
  })
  .refine((v) => v.new_password === v.confirm_password, {
    path: ['confirm_password'],
    message: 'The two passwords do not match.',
  })
  .refine((v) => v.new_password !== v.current_password, {
    path: ['new_password'],
    message: 'Choose a password you have not used here before.',
  });

/**
 * Change your own password.
 *
 * Requires the current one, so possession of a stolen session is not enough to
 * take the account over. Stamping `password_changed_at` ends every session
 * issued before this moment — including the thief's — and the fresh cookie set
 * here keeps this browser signed in.
 */
export async function changeMyPassword(
  input: z.input<typeof passwordSchema>,
): Promise<ActionResult<{ changed: true }>> {
  return run(async () => {
    const actor = await requireRealUser();
    const parsed = passwordSchema.parse(input);
    const db = toDbActor(actor);

    const hash = await getPasswordHash(db, actor.userId!);
    if (!hash) {
      throw new Error('This account has no password set. Ask the owner to set one for you.');
    }

    const valid = await verifyPassword(parsed.current_password, hash);
    if (!valid) throw new Error('That is not your current password.');

    await updateUser(db, actor.userId!, {
      password_hash: await hashPassword(parsed.new_password),
      password_changed_at: new Date(),
    });

    // Must come after the stamp, or this browser signs itself out.
    await setSessionCookie(actor.userId!, actor.email ?? '');

    revalidatePath('/admin', 'layout');
    return { changed: true as const };
  });
}
