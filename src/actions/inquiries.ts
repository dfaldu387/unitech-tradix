'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getActor, toDbActor } from '@/lib/auth';
import { assertCan } from '@/lib/permissions';
import {
  createInquiry,
  deleteInquiry as repoDelete,
  getProductById,
  getSettings,
  logAudit,
  updateInquiry,
} from '@/lib/data';
import { getWhatsAppInquiryUrl, formatSize } from '@/lib/whatsapp';
import { SITE_URL } from '@/lib/config';
import { INQUIRY_STATUSES, UNITS, type ActionResult, type InquiryItem } from '@/lib/types';
import { run } from './_helpers';

const buyerSchema = z.object({
  name: z.string().trim().max(120).optional().or(z.literal('')),
  company: z.string().trim().max(160).optional().or(z.literal('')),
  phone: z.string().trim().max(24).optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  note: z.string().trim().max(500).optional().or(z.literal('')),
});

const lineSchema = z.object({
  product_id: z.string().min(1),
  quantity: z.coerce.number().positive().max(1_000_000).default(1),
  unit: z.enum(UNITS).default('kg'),
});

const initiateSchema = z.object({
  items: z.array(lineSchema).min(1, 'Add at least one product.'),
  buyer: buyerSchema.default({}),
  source: z.enum(['product', 'rfq_cart', 'floating']).default('product'),
});

export interface InitiateResult {
  url: string;
  inquiryId: string;
}

/**
 * The core conversion flow.
 *
 * Writes the lead to `inquiries` with status `whatsapp_initiated` BEFORE
 * handing the buyer to WhatsApp, so the owner keeps the lead even when the
 * buyer never presses send. The item snapshot (name, grade, size) is stored on
 * the row rather than joined later — a quote must show what was asked for at
 * the time, not what the SKU says after the next price revision.
 *
 * Open to anonymous visitors by design; `inquiries_insert_anyone` is the only
 * public-write policy in the schema, and it grants INSERT alone.
 */
export async function initiateWhatsAppInquiry(
  input: z.input<typeof initiateSchema>,
): Promise<ActionResult<InitiateResult>> {
  return run(async () => {
    const parsed = initiateSchema.parse(input);
    // Anonymous visitors reach this action; the RLS policy
    // `inquiries_insert_anyone` is the only public-write grant in the schema.
    const actor = toDbActor(await getActor());
    const settings = await getSettings(actor);

    const items: InquiryItem[] = [];
    for (const line of parsed.items) {
      const product = await getProductById(line.product_id, actor);
      if (!product || !product.is_published) continue;
      items.push({
        product_id: product.id,
        product_name: product.name,
        slug: product.slug,
        category: product.category?.name ?? '',
        grade: product.grade,
        size: formatSize(product),
        quantity: line.quantity,
        unit: line.unit,
      });
    }

    if (items.length === 0) {
      throw new Error('Those products are no longer available.');
    }

    const buyer = {
      name: parsed.buyer.name || null,
      company: parsed.buyer.company || null,
      phone: parsed.buyer.phone || null,
      city: parsed.buyer.city || null,
    };

    const inquiry = await createInquiry(actor, {
      items,
      buyer_name: buyer.name,
      buyer_company: buyer.company,
      buyer_phone: buyer.phone,
      buyer_city: buyer.city,
      message: parsed.buyer.note || null,
      source: parsed.source,
      status: 'whatsapp_initiated',
    });

    const url = getWhatsAppInquiryUrl(
      settings.whatsapp_number,
      items,
      { ...buyer, note: parsed.buyer.note || null },
      {
        greeting: settings.whatsapp_greeting,
        siteUrl: SITE_URL,
        companyName: settings.company_name,
      },
    );

    revalidatePath('/admin/inquiries');
    return { url, inquiryId: inquiry.id };
  });
}

const statusSchema = z.object({
  id: z.string().min(1),
  status: z.enum(INQUIRY_STATUSES),
});

export async function setInquiryStatus(input: z.input<typeof statusSchema>) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'inquiry.update');
    const { id, status } = statusSchema.parse(input);
    const db = toDbActor(actor);

    const updated = await updateInquiry(db, id, { status });
    await logAudit(db, {
      actor_email: actor.email ?? 'unknown',
      actor_role: actor.role,
      action: 'inquiry.status.update',
      entity: 'inquiry',
      entity_id: id,
      entity_label: updated.buyer_company ?? updated.buyer_name ?? id,
      after: { status },
    });
    revalidatePath('/admin/inquiries');
    return updated;
  });
}

const notesSchema = z.object({
  id: z.string().min(1),
  notes: z.string().trim().max(4000),
});

export async function setInquiryNotes(input: z.input<typeof notesSchema>) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'inquiry.update');
    const { id, notes } = notesSchema.parse(input);
    const updated = await updateInquiry(toDbActor(actor), id, { notes: notes || null });
    revalidatePath('/admin/inquiries');
    return updated;
  });
}

export async function deleteInquiry(id: string) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'inquiry.delete');
    const db = toDbActor(actor);
    await repoDelete(db, id);
    await logAudit(db, {
      actor_email: actor.email ?? 'unknown',
      actor_role: actor.role,
      action: 'inquiry.delete',
      entity: 'inquiry',
      entity_id: id,
    });
    revalidatePath('/admin/inquiries');
    return { id };
  });
}
