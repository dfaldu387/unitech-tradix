'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getActor, toDbActor } from '@/lib/auth';
import { hashPassword } from '@/lib/auth/password';
import { assertCan } from '@/lib/permissions';
import { updateUser } from '@/lib/data';
import { ROLES } from '@/lib/types';
import { run } from './_helpers';

const roleSchema = z.object({
  id: z.string().min(1),
  role: z.enum(ROLES),
});

export async function setUserRole(input: z.input<typeof roleSchema>) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'user.manage');
    const { id, role } = roleSchema.parse(input);
    const db = toDbActor(actor);
    // Recorded by the user_roles_audit trigger, which covers role changes made
    // outside this portal too.
    const saved = await updateUser(db, id, { role });

    revalidatePath('/admin/users');
    return saved;
  });
}

const activeSchema = z.object({
  id: z.string().min(1),
  is_active: z.coerce.boolean(),
});

export async function setUserActive(input: z.input<typeof activeSchema>) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'user.manage');
    const { id, is_active } = activeSchema.parse(input);
    const db = toDbActor(actor);
    // Recorded by the user_roles_audit trigger as user.active.update.
    const saved = await updateUser(db, id, { is_active });

    revalidatePath('/admin/users');
    return saved;
  });
}

/* -------------------------------------------------------------------------- */
/* Owner editing someone else's account                                       */
/* -------------------------------------------------------------------------- */

const profileSchema = z.object({
  id: z.string().min(1),
  full_name: z.string().trim().min(2, 'Enter a name.').max(120),
  email: z.email('Enter a valid email address.').max(160),
});

/** Correct a staff member's name or email. Recorded by the user_roles_audit trigger. */
export async function setUserProfile(input: z.input<typeof profileSchema>) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'user.manage');
    const { id, full_name, email } = profileSchema.parse(input);

    let saved;
    try {
      saved = await updateUser(toDbActor(actor), id, { full_name, email });
    } catch (err) {
      if (typeof err === 'object' && err !== null && 'code' in err && err.code === '23505') {
        throw new Error('Another account already uses that email address.');
      }
      throw err;
    }

    revalidatePath('/admin/users');
    revalidatePath('/admin', 'layout');
    return saved;
  });
}

const resetSchema = z.object({
  id: z.string().min(1),
  new_password: z.string().min(10, 'Use at least 10 characters.').max(200),
});

/**
 * Set a staff member's password for them — the recovery path when someone is
 * locked out, replacing a trip to `npm run db:passwd` on the server.
 *
 * Your own password is deliberately not settable here. Changing it from
 * /admin/profile costs the current password, which is what stops a stolen
 * session from taking the account over; allowing the same change from this
 * page without that check would hand the guarantee back.
 *
 * Stamping password_changed_at signs the person out of every device, which is
 * the point when an account is being recovered.
 */
export async function resetUserPassword(input: z.input<typeof resetSchema>) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'user.manage');
    const { id, new_password } = resetSchema.parse(input);

    if (id === actor.userId) {
      throw new Error('Change your own password from Your profile, where it asks for the current one.');
    }

    await updateUser(toDbActor(actor), id, {
      password_hash: await hashPassword(new_password),
      password_changed_at: new Date(),
    });

    revalidatePath('/admin/users');
    return { id };
  });
}
