'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { getActor, toDbActor } from '@/lib/auth';
import { assertCan, can } from '@/lib/permissions';
import {
  bulkUpsertProducts,
  createProduct as repoCreate,
  deleteProduct as repoDelete,
  getCategories,
  getProductById,
  logAudit,
  updateProduct as repoUpdate,
} from '@/lib/data';
import { PRICE_VISIBILITIES, STOCK_STATUSES, UNITS } from '@/lib/types';
import { slugify } from '@/lib/utils';
import { run } from './_helpers';

const num = z.union([z.coerce.number(), z.literal('')]).transform((v) => (v === '' ? null : v));
const optNum = num.nullable().optional();
const str = z.string().trim();
const optStr = z
  .union([str, z.literal('')])
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

const productSchema = z.object({
  id: z.string().optional(),
  name: str.min(3, 'Name must be at least 3 characters.').max(200),
  slug: optStr,
  category_id: z.string().min(1, 'Pick a category.'),
  brand: optStr,
  grade: optStr,
  diameter_mm: optNum,
  length_mm: optNum,
  material: optStr,
  flux_type: optStr,
  hsn_code: optStr,
  moq: z.coerce.number().positive().default(1),
  moq_unit: z.enum(UNITS).default('kg'),
  pack_weight_kg: optNum,
  packaging: optStr,
  description: optStr,
  datasheet_url: optStr,
  images: z.array(z.string()).default([]),
  // Pricing — stripped below unless the actor holds price.update
  price: optNum,
  price_min: optNum,
  price_max: optNum,
  price_visibility: z
    .union([z.enum(PRICE_VISIBILITIES), z.literal('inherit'), z.literal('')])
    .transform((v) => (v === 'inherit' || v === '' ? null : v))
    .nullable()
    .optional(),
  // Stock
  stock_status: z.enum(STOCK_STATUSES).default('in_stock'),
  stock_qty: z.coerce.number().min(0).default(0),
  unit: z.enum(UNITS).default('kg'),
  is_published: z.coerce.boolean().default(true),
});

export type ProductFormInput = z.input<typeof productSchema>;

const PRICE_FIELDS = ['price', 'price_min', 'price_max', 'price_visibility'] as const;
const STOCK_FIELDS = ['stock_status', 'stock_qty'] as const;

export async function saveProduct(input: ProductFormInput) {
  return run(async () => {
    const actor = await getActor();
    const isUpdate = Boolean(input.id);
    assertCan(actor.role, isUpdate ? 'product.update' : 'product.create');

    const values = productSchema.parse(input);
    const { id, ...rest } = values;

    const payload: Record<string, unknown> = { ...rest };
    payload.slug = values.slug || slugify(values.name);

    // A role without price.update cannot move a price even by crafting the
    // request — the fields are dropped before they reach the database.
    if (!can(actor.role, 'price.update')) {
      for (const f of PRICE_FIELDS) delete payload[f];
    }
    if (!can(actor.role, 'product.publish')) delete payload.is_published;

    const db = toDbActor(actor);
    const before = isUpdate ? await getProductById(id!, db) : null;
    const saved = isUpdate
      ? await repoUpdate(db, id!, payload)
      : await repoCreate(db, payload);

    await logAudit(db, {
      actor_email: actor.email ?? 'unknown',
      actor_role: actor.role,
      action: isUpdate ? 'product.update' : 'product.create',
      entity: 'product',
      entity_id: saved.id,
      entity_label: saved.name,
      before: before ? { name: before.name, price: before.price, grade: before.grade } : null,
      after: { name: saved.name, price: saved.price ?? null, grade: saved.grade },
    });

    revalidatePath('/admin/products');
    revalidatePath('/products');
    revalidatePath(`/products/${saved.slug}`);
    return saved;
  });
}

const stockSchema = z.object({
  id: z.string().min(1),
  stock_status: z.enum(STOCK_STATUSES),
  stock_qty: z.coerce.number().min(0),
});

/**
 * The warehouse role's one write path. Separate from `saveProduct` so the
 * narrow permission maps to a narrow endpoint: this action can only ever
 * change two columns, whatever is posted to it.
 */
export async function updateStock(input: z.input<typeof stockSchema>) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'stock.update');
    const { id, stock_status, stock_qty } = stockSchema.parse(input);

    const db = toDbActor(actor);
    // No logAudit here: the products_audit trigger in 0001_schema.sql already
    // records stock changes with this actor's identity, and it also catches an
    // edit made directly in psql, which this code path never sees.
    const saved = await repoUpdate(db, id, { stock_status, stock_qty });

    revalidatePath('/admin/products');
    revalidatePath('/admin/stock');
    revalidatePath('/products');
    return saved;
  });
}

export async function togglePublished(id: string, is_published: boolean) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'product.publish');
    const db = toDbActor(actor);
    const saved = await repoUpdate(db, id, { is_published });
    await logAudit(db, {
      actor_email: actor.email ?? 'unknown',
      actor_role: actor.role,
      action: is_published ? 'product.publish' : 'product.unpublish',
      entity: 'product',
      entity_id: id,
      entity_label: saved.name,
      after: { is_published },
    });
    revalidatePath('/admin/products');
    revalidatePath('/products');
    return saved;
  });
}

export async function deleteProduct(id: string) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'product.delete');
    const db = toDbActor(actor);
    const before = await getProductById(id, db);
    await repoDelete(db, id);
    await logAudit(db, {
      actor_email: actor.email ?? 'unknown',
      actor_role: actor.role,
      action: 'product.delete',
      entity: 'product',
      entity_id: id,
      entity_label: before?.name ?? id,
      before: before ? { name: before.name, price: before.price } : null,
    });
    revalidatePath('/admin/products');
    revalidatePath('/products');
    return { id };
  });
}

/* -------------------------------------------------------------------------- */
/* Bulk import                                                                */
/* -------------------------------------------------------------------------- */

export interface ImportRow {
  name: string;
  category: string;
  grade?: string;
  size?: string;
  moq?: string;
  price?: string;
  image_url?: string;
  datasheet_url?: string;
  packaging?: string;
  hsn_code?: string;
  stock_status?: string;
  stock_qty?: string;
  unit?: string;
  description?: string;
}

export interface ImportPreviewRow {
  row: number;
  ok: boolean;
  errors: string[];
  parsed: Record<string, unknown> | null;
  raw: ImportRow;
}

const STOCK_ALIASES: Record<string, string> = {
  'in stock': 'in_stock',
  instock: 'in_stock',
  available: 'in_stock',
  in_stock: 'in_stock',
  'low stock': 'low_stock',
  low: 'low_stock',
  low_stock: 'low_stock',
  'on order': 'on_order',
  on_order: 'on_order',
  backorder: 'on_order',
  'out of stock': 'on_order',
};

/**
 * Validates an uploaded batch without writing anything, so the owner reviews a
 * preview table before committing. Pure function of its input — the same
 * routine runs again inside `commitImport`, which is what keeps the preview
 * honest.
 */
export async function previewImport(rows: ImportRow[]) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'import.run');
    const categories = await getCategories(toDbActor(actor));
    return validateRows(rows, categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug })));
  });
}

function validateRows(
  rows: ImportRow[],
  categories: { id: string; name: string; slug: string }[],
): ImportPreviewRow[] {
  return rows.map((raw, i) => {
    const errors: string[] = [];
    const name = (raw.name ?? '').trim();
    if (name.length < 3) errors.push('Name is missing or too short.');

    const catKey = (raw.category ?? '').trim().toLowerCase();
    const category = categories.find(
      (c) => c.name.toLowerCase() === catKey || c.slug === slugify(catKey),
    );
    if (!category) {
      errors.push(
        `Unknown category "${raw.category ?? ''}". Expected one of: ${categories.map((c) => c.name).join(', ')}.`,
      );
    }

    const priceRaw = (raw.price ?? '').toString().replace(/[₹,\s]/g, '');
    const price = priceRaw === '' ? null : Number(priceRaw);
    if (price != null && !Number.isFinite(price)) errors.push(`Price "${raw.price}" is not a number.`);

    const moqRaw = (raw.moq ?? '').toString().replace(/[^\d.]/g, '');
    const moq = moqRaw === '' ? 1 : Number(moqRaw);

    // "3.15mm", "Ø 1.2 mm", "0.8" all resolve to the diameter.
    const sizeText = (raw.size ?? '').toString();
    const diameterMatch = sizeText.match(/(\d+(?:\.\d+)?)\s*mm/i) ?? sizeText.match(/^(\d+(?:\.\d+)?)$/);
    const diameter = diameterMatch ? Number(diameterMatch[1]) : null;

    const stockKey = (raw.stock_status ?? 'in stock').toString().trim().toLowerCase();
    const stock_status = STOCK_ALIASES[stockKey] ?? 'in_stock';

    const unitKey = (raw.unit ?? 'kg').toString().trim().toLowerCase();
    const unit = (UNITS as readonly string[]).includes(unitKey) ? unitKey : 'kg';

    const parsed = errors.length
      ? null
      : {
          name,
          slug: slugify(`${name}`),
          category_id: category!.id,
          grade: (raw.grade ?? '').trim() || null,
          diameter_mm: diameter,
          packaging: (raw.packaging ?? '').trim() || sizeText.trim() || null,
          hsn_code: (raw.hsn_code ?? '').trim() || null,
          moq: Number.isFinite(moq) && moq > 0 ? moq : 1,
          moq_unit: unit,
          unit,
          price,
          stock_status,
          stock_qty: Number((raw.stock_qty ?? '').toString().replace(/[^\d.]/g, '')) || 0,
          images: (raw.image_url ?? '').trim() ? [raw.image_url!.trim()] : [],
          datasheet_url: (raw.datasheet_url ?? '').trim() || null,
          description: (raw.description ?? '').trim() || null,
          is_published: true,
        };

    return { row: i + 1, ok: errors.length === 0, errors, parsed, raw };
  });
}

export async function commitImport(rows: ImportRow[]) {
  return run(async () => {
    const actor = await getActor();
    assertCan(actor.role, 'import.run');
    const db = toDbActor(actor);
    const categories = await getCategories(db);
    const validated = validateRows(
      rows,
      categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
    );

    const good = validated.filter((r) => r.ok && r.parsed).map((r) => r.parsed!);
    const skipped = validated.length - good.length;
    if (good.length === 0) throw new Error('No valid rows to import.');

    const imported = await bulkUpsertProducts(db, good);

    await logAudit(db, {
      actor_email: actor.email ?? 'unknown',
      actor_role: actor.role,
      action: 'catalog.import',
      entity: 'product',
      entity_label: `${imported} SKUs imported`,
      after: { imported, skipped },
    });

    revalidatePath('/admin/products');
    revalidatePath('/products');
    return { imported, skipped };
  });
}
