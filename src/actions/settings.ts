'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getActor, toDbActor } from '@/lib/auth';
import { assertCan } from '@/lib/permissions';
import { updateSettings } from '@/lib/data';
import { isValidWhatsAppNumber, normalisePhone } from '@/lib/whatsapp';
import { PRICE_VISIBILITIES } from '@/lib/types';
import { run } from './_helpers';

const settingsSchema = z.object({
  company_name: z.string().trim().min(2).max(120),
  whatsapp_number: z
    .string()
    .trim()
    .refine((v) => isValidWhatsAppNumber(v), 'Enter a valid WhatsApp number, e.g. +91 94267 37352.')
    .transform(normalisePhone),
  whatsapp_greeting: z.string().trim().min(2).max(300),
  show_prices_publicly: z.coerce.boolean(),
  default_price_visibility: z.enum(PRICE_VISIBILITIES),
  show_exact_stock: z.coerce.boolean(),
  require_login_for_datasheet: z.coerce.boolean(),
  require_buyer_info: z.coerce.boolean(),
  floating_whatsapp_enabled: z.coerce.boolean(),
});

export type SettingsFormInput = z.input<typeof settingsSchema>;

/** Owner-only. The RLS policy `site_settings_update_owner` enforces the same. */
export async function saveSettings(input: SettingsFormInput) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'settings.manage');

    const values = settingsSchema.parse(input);
    const db = toDbActor(actor);
    // The site_settings_audit trigger records this change, including the
    // changed-keys diff, so there is no app-side log to duplicate it.
    const saved = await updateSettings(db, values);

    // Visibility switches change what every public page may render.
    revalidatePath('/', 'layout');
    return saved;
  });
}

