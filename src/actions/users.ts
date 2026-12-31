'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getActor, toDbActor } from '@/lib/auth';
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
