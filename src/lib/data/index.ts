import 'server-only';

import { randomUUID } from 'node:crypto';

import { isDbConfigured } from '@/lib/config';
import { queryAs, queryOneAs, withActor, type DbActor } from '@/lib/db';
import { demoDb, demoId } from './demo-store';
import type {
  AuditLog,
  Category,
  CategoryWithCount,
  Inquiry,
  InquiryStatus,
  Product,
  ProductWithCategory,
  Role,
  SiteSettings,
  StockStatus,
  UserRecord,
} from '@/lib/types';

/**
 * Repository layer. Every page and Server Action reads through here, so none of
 * them needs to know whether the data came from Postgres or the demo store.
 *
 * Each function takes the caller's `DbActor`. That identity is pushed into the
 * transaction as a GUC (see withActor), which is what the RLS policies in
 * db/migrations/0002_rls.sql and the audit triggers read — so authorisation is
 * applied by the database on every statement, not just by the code above it.
 */

const SYSTEM: DbActor = { userId: null, email: 'system', role: 'guest' };

/** Numerics come back from pg as strings; the app wants numbers. */
const num = (v: unknown): number => (v == null ? 0 : Number(v));
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));

type ProductRow = Omit<
  Product,
  'moq' | 'diameter_mm' | 'length_mm' | 'pack_weight_kg' | 'price' | 'price_min' | 'price_max' | 'stock_qty'
> & {
  moq: string | number;
  diameter_mm: string | number | null;
  length_mm: string | number | null;
  pack_weight_kg: string | number | null;
  price: string | number | null;
  price_min: string | number | null;
  price_max: string | number | null;
  stock_qty: string | number;
  category_slug?: string | null;
  category_name?: string | null;
  category_show_prices?: boolean | null;
};

function mapProduct(r: ProductRow): Product {
  return {
    ...r,
    moq: num(r.moq),
    diameter_mm: numOrNull(r.diameter_mm),
    length_mm: numOrNull(r.length_mm),
    pack_weight_kg: numOrNull(r.pack_weight_kg),
    price: numOrNull(r.price),
    price_min: numOrNull(r.price_min),
    price_max: numOrNull(r.price_max),
    stock_qty: num(r.stock_qty),
    images: r.images ?? [],
  } as Product;
}

function mapProductWithCategory(r: ProductRow): ProductWithCategory {
  return {
    ...mapProduct(r),
    category: {
      id: r.category_id,
      slug: r.category_slug ?? 'uncategorised',
      name: r.category_name ?? 'Uncategorised',
      show_prices: r.category_show_prices ?? null,
    },
  };
}

const PRODUCT_COLUMNS = `
  p.*,
  c.slug        as category_slug,
  c.name        as category_name,
  c.show_prices as category_show_prices
`;

/* ========================================================================== */
/* Settings                                                                   */
/* ========================================================================== */

export async function getSettings(actor: DbActor = SYSTEM): Promise<SiteSettings> {
  if (isDbConfigured) {
    const row = await queryOneAs<SiteSettings>(actor, 'select * from site_settings where id = 1');
    if (row) return row;
  }
  return demoDb().settings;
}

export async function updateSettings(
  actor: DbActor,
  patch: Partial<SiteSettings>,
): Promise<SiteSettings> {
  if (isDbConfigured) {
    const keys = Object.keys(patch).filter((k) => k !== 'id' && k !== 'updated_at');
    if (keys.length === 0) return getSettings(actor);
    const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
    const values = keys.map((k) => (patch as Record<string, unknown>)[k]);

    const row = await queryOneAs<SiteSettings>(
      actor,
      `update site_settings set ${sets} where id = 1 returning *`,
      values,
    );
    if (!row) throw new Error('The database refused this change for your role.');
    return row;
  }
  const db = demoDb();
  db.settings = { ...db.settings, ...patch, updated_at: new Date().toISOString() };
  return db.settings;
}

/* ========================================================================== */
/* Categories                                                                 */
/* ========================================================================== */

export async function getCategories(actor: DbActor = SYSTEM): Promise<CategoryWithCount[]> {
  if (isDbConfigured) {
    const rows = await queryAs<Category & { sku_count: string }>(
      actor,
      `select c.*,
              (select count(*) from products p
                where p.category_id = c.id and p.is_published) as sku_count
         from categories c
        order by c.sort_order, c.name`,
    );
    return rows.map((r) => ({ ...r, sku_count: Number(r.sku_count) }));
  }

  const db = demoDb();
  return db.categories
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => ({
      ...c,
      sku_count: db.products.filter((p) => p.category_id === c.id && p.is_published).length,
    }));
}

export async function getCategoryBySlug(
  slug: string,
  actor: DbActor = SYSTEM,
): Promise<Category | null> {
  if (isDbConfigured) {
    return queryOneAs<Category>(actor, 'select * from categories where slug = $1', [slug]);
  }
  return demoDb().categories.find((c) => c.slug === slug) ?? null;
}

/* ========================================================================== */
/* Products                                                                   */
/* ========================================================================== */

export interface ProductFilters {
  q?: string;
  category?: string;      // category slug
  grades?: string[];
  diameters?: string[];   // stringified mm values
  packaging?: string[];
  stock?: StockStatus[];
  sort?: 'relevance' | 'name' | 'price_asc' | 'price_desc' | 'newest';
  page?: number;
  perPage?: number;
  includeDrafts?: boolean;
}

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

export interface ProductFacets {
  grades: FacetOption[];
  diameters: FacetOption[];
  packaging: FacetOption[];
  stock: FacetOption[];
}

export interface ProductQueryResult {
  items: ProductWithCategory[];
  total: number;
  page: number;
  perPage: number;
  facets: ProductFacets;
}

const DEFAULT_PER_PAGE = 24;

const STOCK_LABEL: Record<StockStatus, string> = {
  in_stock: 'In Stock',
  low_stock: 'Low Stock',
  on_order: 'On Order',
};

function toFacet(values: (string | null)[], labeller?: (v: string) => string): FacetOption[] {
  const tally = new Map<string, number>();
  for (const v of values) {
    if (v == null || v === '') continue;
    tally.set(v, (tally.get(v) ?? 0) + 1);
  }
  return [...tally.entries()]
    .map(([value, count]) => ({ value, label: labeller ? labeller(value) : value, count }))
    .sort((a, b) => {
      const na = Number(a.value);
      const nb = Number(b.value);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
      return a.label.localeCompare(b.label);
    });
}

function buildFacets(pool: Pick<Product, 'grade' | 'diameter_mm' | 'packaging' | 'stock_status'>[]): ProductFacets {
  return {
    grades: toFacet(pool.map((p) => p.grade)),
    diameters: toFacet(
      pool.map((p) => (p.diameter_mm == null ? null : String(p.diameter_mm))),
      (v) => `${v} mm`,
    ),
    packaging: toFacet(pool.map((p) => p.packaging)),
    stock: toFacet(pool.map((p) => p.stock_status), (v) => STOCK_LABEL[v as StockStatus] ?? v),
  };
}

const ORDER_BY: Record<NonNullable<ProductFilters['sort']>, string> = {
  relevance: 'c.sort_order, p.name',
  name: 'p.name',
  price_asc: 'p.price asc nulls last',
  price_desc: 'p.price desc nulls last',
  newest: 'p.created_at desc',
};

/** Demo-store predicate; the SQL path builds the equivalent WHERE clause. */
function matches(p: Product, f: ProductFilters, categoryId: string | null): boolean {
  if (!f.includeDrafts && !p.is_published) return false;
  if (categoryId && p.category_id !== categoryId) return false;

  if (f.q) {
    const needle = f.q.toLowerCase();
    const hay = `${p.name} ${p.grade ?? ''} ${p.brand ?? ''} ${p.material ?? ''} ${p.hsn_code ?? ''} ${p.diameter_mm ?? ''}`.toLowerCase();
    if (!hay.includes(needle)) return false;
  }
  if (f.grades?.length && !f.grades.includes(p.grade ?? '')) return false;
  if (f.diameters?.length && !f.diameters.includes(String(p.diameter_mm ?? ''))) return false;
  if (f.packaging?.length && !f.packaging.includes(p.packaging ?? '')) return false;
  if (f.stock?.length && !f.stock.includes(p.stock_status)) return false;
  return true;
}

function sortProducts<T extends Product>(items: T[], sort: ProductFilters['sort']): T[] {
  const out = items.slice();
  switch (sort) {
    case 'name': return out.sort((a, b) => a.name.localeCompare(b.name));
    case 'price_asc': return out.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    case 'price_desc': return out.sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
    case 'newest': return out.sort((a, b) => b.created_at.localeCompare(a.created_at));
    default:
      return out.sort(
        (a, b) => a.category_id.localeCompare(b.category_id) || a.name.localeCompare(b.name),
      );
  }
}

export async function getProducts(
  filters: ProductFilters = {},
  actor: DbActor = SYSTEM,
): Promise<ProductQueryResult> {
  const page = Math.max(1, filters.page ?? 1);
  const perPage = filters.perPage ?? DEFAULT_PER_PAGE;

  if (isDbConfigured) {
    return withActor(actor, async (client) => {
      /* --- base predicate: category + text search, before the narrowing facets --- */
      const base: string[] = [];
      const baseParams: unknown[] = [];

      /** Appends a parameter and returns its placeholder, e.g. "$3". */
      const bind = (value: unknown): string => {
        baseParams.push(value);
        return `$${baseParams.length}`;
      };

      if (!filters.includeDrafts) base.push('p.is_published');
      if (filters.category) base.push(`c.slug = ${bind(filters.category)}`);
      if (filters.q) {
        // One placeholder reused across every searchable column.
        const q = bind(filters.q);
        base.push(`(
          p.name     ilike '%' || ${q} || '%' or
          p.grade    ilike '%' || ${q} || '%' or
          p.brand    ilike '%' || ${q} || '%' or
          p.hsn_code ilike '%' || ${q} || '%' or
          p.material ilike '%' || ${q} || '%'
        )`);
      }
      const baseWhere = base.length ? `where ${base.join(' and ')}` : '';

      const poolRes = await client.query<ProductRow>(
        `select p.grade, p.diameter_mm, p.packaging, p.stock_status
           from products p join categories c on c.id = p.category_id
           ${baseWhere}`,
        baseParams as never[],
      );
      const facets = buildFacets(
        poolRes.rows.map((r) => ({
          grade: r.grade,
          diameter_mm: numOrNull(r.diameter_mm),
          packaging: r.packaging,
          stock_status: r.stock_status,
        })),
      );

      /* --- narrowing facet filters --- */
      const where = [...base];
      const params = [...baseParams];
      const bindNarrow = (value: unknown): string => {
        params.push(value);
        return `$${params.length}`;
      };

      if (filters.grades?.length) {
        where.push(`p.grade = any(${bindNarrow(filters.grades)}::text[])`);
      }
      if (filters.diameters?.length) {
        const nums = filters.diameters.map(Number).filter((n) => !Number.isNaN(n));
        where.push(`p.diameter_mm = any(${bindNarrow(nums)}::numeric[])`);
      }
      if (filters.packaging?.length) {
        where.push(`p.packaging = any(${bindNarrow(filters.packaging)}::text[])`);
      }
      if (filters.stock?.length) {
        where.push(`p.stock_status = any(${bindNarrow(filters.stock)}::stock_status[])`);
      }

      const whereSql = where.length ? `where ${where.join(' and ')}` : '';

      const countRes = await client.query<{ n: string }>(
        `select count(*) as n from products p join categories c on c.id = p.category_id ${whereSql}`,
        params as never[],
      );
      const total = Number(countRes.rows[0]?.n ?? 0);

      const orderBy = ORDER_BY[filters.sort ?? 'relevance'];
      const rows = await client.query<ProductRow>(
        `select ${PRODUCT_COLUMNS}
           from products p join categories c on c.id = p.category_id
           ${whereSql}
          order by ${orderBy}
          limit $${params.length + 1} offset $${params.length + 2}`,
        [...params, perPage, (page - 1) * perPage] as never[],
      );

      return { items: rows.rows.map(mapProductWithCategory), total, page, perPage, facets };
    });
  }

  /* ----------------------------- demo store ------------------------------ */
  const db = demoDb();
  const categoryId = filters.category
    ? (db.categories.find((c) => c.slug === filters.category)?.id ?? null)
    : null;
  if (filters.category && !categoryId) {
    return { items: [], total: 0, page, perPage, facets: buildFacets([]) };
  }

  const pool = db.products.filter((p) =>
    matches(p, { q: filters.q, includeDrafts: filters.includeDrafts }, categoryId),
  );
  const filtered = db.products.filter((p) => matches(p, filters, categoryId));
  const sorted = sortProducts(filtered, filters.sort);
  const slice = sorted.slice((page - 1) * perPage, page * perPage);

  return {
    items: slice.map((p) => withCategory(p, db.categories)),
    total: filtered.length,
    page,
    perPage,
    facets: buildFacets(pool),
  };
}

function withCategory(p: Product, categories: Category[]): ProductWithCategory {
  const c = categories.find((x) => x.id === p.category_id);
  return {
    ...p,
    category: {
      id: c?.id ?? p.category_id,
      slug: c?.slug ?? 'uncategorised',
      name: c?.name ?? 'Uncategorised',
      show_prices: c?.show_prices ?? null,
    },
  };
}

export async function getProductBySlug(
  slug: string,
  actor: DbActor = SYSTEM,
): Promise<ProductWithCategory | null> {
  if (isDbConfigured) {
    const row = await queryOneAs<ProductRow>(
      actor,
      `select ${PRODUCT_COLUMNS} from products p
         join categories c on c.id = p.category_id
        where p.slug = $1`,
      [slug],
    );
    return row ? mapProductWithCategory(row) : null;
  }
  const db = demoDb();
  const p = db.products.find((x) => x.slug === slug);
  return p ? withCategory(p, db.categories) : null;
}

export async function getProductById(
  id: string,
  actor: DbActor = SYSTEM,
): Promise<ProductWithCategory | null> {
  if (isDbConfigured) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const row = await queryOneAs<ProductRow>(
      actor,
      `select ${PRODUCT_COLUMNS} from products p
         join categories c on c.id = p.category_id
        where p.id = $1`,
      [id],
    );
    return row ? mapProductWithCategory(row) : null;
  }
  const db = demoDb();
  const p = db.products.find((x) => x.id === id);
  return p ? withCategory(p, db.categories) : null;
}

export async function getRelatedProducts(
  categoryId: string,
  excludeId: string,
  limit = 4,
  actor: DbActor = SYSTEM,
): Promise<ProductWithCategory[]> {
  if (isDbConfigured) {
    const rows = await queryAs<ProductRow>(
      actor,
      `select ${PRODUCT_COLUMNS} from products p
         join categories c on c.id = p.category_id
        where p.category_id = $1 and p.id <> $2 and p.is_published
        order by p.name limit $3`,
      [categoryId, excludeId, limit],
    );
    return rows.map(mapProductWithCategory);
  }
  const db = demoDb();
  return db.products
    .filter((p) => p.category_id === categoryId && p.id !== excludeId && p.is_published)
    .slice(0, limit)
    .map((p) => withCategory(p, db.categories));
}

/* -------------------------------------------------------------------------- */
/* Writes                                                                     */
/* -------------------------------------------------------------------------- */

const WRITABLE_PRODUCT_COLUMNS = [
  'slug', 'name', 'category_id', 'brand', 'grade', 'diameter_mm', 'length_mm',
  'material', 'flux_type', 'hsn_code', 'moq', 'moq_unit', 'pack_weight_kg',
  'packaging', 'price', 'price_min', 'price_max', 'price_visibility',
  'stock_status', 'stock_qty', 'unit', 'images', 'datasheet_url',
  'description', 'is_published',
] as const;

/** Whitelist: only known columns ever reach the SQL, whatever the caller sends. */
function pickProductColumns(input: Record<string, unknown>) {
  const cols: string[] = [];
  const values: unknown[] = [];
  for (const col of WRITABLE_PRODUCT_COLUMNS) {
    if (col in input && input[col] !== undefined) {
      cols.push(col);
      values.push(input[col]);
    }
  }
  return { cols, values };
}

export async function createProduct(
  actor: DbActor,
  input: Partial<Product>,
): Promise<Product> {
  if (isDbConfigured) {
    const { cols, values } = pickProductColumns(input as Record<string, unknown>);
    if (cols.length === 0) throw new Error('Nothing to insert.');
    const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
    const row = await queryOneAs<ProductRow>(
      actor,
      `insert into products (${cols.join(', ')}) values (${placeholders}) returning *`,
      values,
    );
    if (!row) throw new Error('The database refused this insert for your role.');
    return mapProduct(row);
  }

  const db = demoDb();
  const now = new Date().toISOString();
  const product: Product = {
    id: demoId('p'),
    slug: input.slug ?? demoId('sku'),
    name: input.name ?? 'Untitled SKU',
    category_id: input.category_id ?? db.categories[0]!.id,
    brand: input.brand ?? null,
    grade: input.grade ?? null,
    diameter_mm: input.diameter_mm ?? null,
    length_mm: input.length_mm ?? null,
    material: input.material ?? null,
    flux_type: input.flux_type ?? null,
    hsn_code: input.hsn_code ?? null,
    moq: input.moq ?? 1,
    moq_unit: input.moq_unit ?? 'kg',
    pack_weight_kg: input.pack_weight_kg ?? null,
    packaging: input.packaging ?? null,
    price: input.price ?? null,
    price_min: input.price_min ?? null,
    price_max: input.price_max ?? null,
    price_visibility: input.price_visibility ?? null,
    stock_status: input.stock_status ?? 'in_stock',
    stock_qty: input.stock_qty ?? 0,
    unit: input.unit ?? 'kg',
    images: input.images ?? [],
    datasheet_url: input.datasheet_url ?? null,
    description: input.description ?? null,
    is_published: input.is_published ?? true,
    created_at: now,
    updated_at: now,
  };
  db.products.unshift(product);
  return product;
}

export async function updateProduct(
  actor: DbActor,
  id: string,
  patch: Partial<Product>,
): Promise<Product> {
  if (isDbConfigured) {
    const { cols, values } = pickProductColumns(patch as Record<string, unknown>);
    if (cols.length === 0) {
      const current = await getProductById(id, actor);
      if (!current) throw new Error('Product not found.');
      return current;
    }
    const sets = cols.map((c, i) => `${c} = $${i + 1}`).join(', ');
    const row = await queryOneAs<ProductRow>(
      actor,
      `update products set ${sets} where id = $${cols.length + 1} returning *`,
      [...values, id],
    );
    if (!row) throw new Error('Product not found, or the database refused this change.');
    return mapProduct(row);
  }

  const db = demoDb();
  const idx = db.products.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error('Product not found');
  db.products[idx] = { ...db.products[idx]!, ...patch, updated_at: new Date().toISOString() };
  return db.products[idx]!;
}

export async function deleteProduct(actor: DbActor, id: string): Promise<void> {
  if (isDbConfigured) {
    const rows = await queryAs<{ id: string }>(
      actor,
      'delete from products where id = $1 returning id',
      [id],
    );
    if (rows.length === 0) {
      throw new Error('Product not found, or the database refused this delete.');
    }
    return;
  }
  const db = demoDb();
  db.products = db.products.filter((p) => p.id !== id);
}

export async function bulkUpsertProducts(
  actor: DbActor,
  rows: Partial<Product>[],
): Promise<number> {
  if (isDbConfigured) {
    return withActor(actor, async (client) => {
      let n = 0;
      for (const row of rows) {
        const { cols, values } = pickProductColumns(row as Record<string, unknown>);
        if (!cols.includes('slug')) continue;
        const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
        const updates = cols
          .filter((c) => c !== 'slug')
          .map((c) => `${c} = excluded.${c}`)
          .join(', ');
        const res = await client.query(
          `insert into products (${cols.join(', ')}) values (${placeholders})
             on conflict (slug) do update set ${updates}
           returning id`,
          values as never[],
        );
        n += res.rowCount ?? 0;
      }
      return n;
    });
  }

  const db = demoDb();
  let n = 0;
  for (const row of rows) {
    const existing = db.products.findIndex((p) => p.slug === row.slug);
    if (existing >= 0) {
      db.products[existing] = {
        ...db.products[existing]!,
        ...row,
        updated_at: new Date().toISOString(),
      };
    } else {
      await createProduct(actor, row);
    }
    n += 1;
  }
  return n;
}

/* ========================================================================== */
/* Inquiries                                                                  */
/* ========================================================================== */

export type NewInquiry = Pick<
  Inquiry,
  'items' | 'buyer_name' | 'buyer_company' | 'buyer_phone' | 'buyer_city' | 'message' | 'source' | 'status'
>;

export async function createInquiry(
  actor: DbActor,
  input: NewInquiry,
): Promise<Inquiry> {
  if (isDbConfigured) {
    // The id is generated here rather than with `returning *` on purpose.
    // Postgres applies the SELECT policy to a RETURNING clause, and anonymous
    // visitors are deliberately denied SELECT on inquiries — so a public lead
    // can be written but never read back. Supplying the id keeps the write
    // one statement and still gives the caller something to reference.
    const id = randomUUID();
    const createdAt = new Date().toISOString();

    await queryAs(
      actor,
      `insert into inquiries
         (id, items, buyer_name, buyer_company, buyer_phone, buyer_city, message, source, status)
       values ($1, $2::jsonb, $3, $4, $5, $6, $7, $8::inquiry_source, $9::inquiry_status)`,
      [
        id,
        JSON.stringify(input.items ?? []),
        input.buyer_name, input.buyer_company, input.buyer_phone, input.buyer_city,
        input.message, input.source ?? 'product', input.status ?? 'new',
      ],
    );

    return {
      id,
      items: input.items ?? [],
      buyer_name: input.buyer_name ?? null,
      buyer_company: input.buyer_company ?? null,
      buyer_phone: input.buyer_phone ?? null,
      buyer_city: input.buyer_city ?? null,
      message: input.message ?? null,
      source: input.source ?? 'product',
      status: input.status ?? 'new',
      notes: null,
      created_at: createdAt,
      updated_at: createdAt,
    };
  }

  const db = demoDb();
  const now = new Date().toISOString();
  const inquiry: Inquiry = {
    id: demoId('i'),
    items: input.items ?? [],
    buyer_name: input.buyer_name ?? null,
    buyer_company: input.buyer_company ?? null,
    buyer_phone: input.buyer_phone ?? null,
    buyer_city: input.buyer_city ?? null,
    message: input.message ?? null,
    source: input.source ?? 'product',
    status: input.status ?? 'new',
    notes: null,
    created_at: now,
    updated_at: now,
  };
  db.inquiries.unshift(inquiry);
  return inquiry;
}

export async function getInquiries(
  opts: { status?: InquiryStatus; q?: string } = {},
  actor: DbActor = SYSTEM,
): Promise<Inquiry[]> {
  if (isDbConfigured) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (opts.status) {
      params.push(opts.status);
      where.push(`status = $${params.length}::inquiry_status`);
    }
    const rows = await queryAs<Inquiry>(
      actor,
      `select * from inquiries
        ${where.length ? `where ${where.join(' and ')}` : ''}
        order by created_at desc`,
      params,
    );
    return opts.q ? filterInquiries(rows, opts.q) : rows;
  }

  let rows = demoDb().inquiries.slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (opts.status) rows = rows.filter((i) => i.status === opts.status);
  if (opts.q) rows = filterInquiries(rows, opts.q);
  return rows;
}

function filterInquiries(rows: Inquiry[], q: string): Inquiry[] {
  const needle = q.toLowerCase();
  return rows.filter((i) =>
    `${i.buyer_name ?? ''} ${i.buyer_company ?? ''} ${i.buyer_city ?? ''} ${i.buyer_phone ?? ''} ${(i.items ?? [])
      .map((it) => it.product_name)
      .join(' ')}`
      .toLowerCase()
      .includes(needle),
  );
}

export async function getInquiry(id: string, actor: DbActor = SYSTEM): Promise<Inquiry | null> {
  if (isDbConfigured) {
    return queryOneAs<Inquiry>(actor, 'select * from inquiries where id = $1', [id]);
  }
  return demoDb().inquiries.find((i) => i.id === id) ?? null;
}

export async function updateInquiry(
  actor: DbActor,
  id: string,
  patch: Partial<Inquiry>,
): Promise<Inquiry> {
  if (isDbConfigured) {
    const allowed = ['status', 'notes'] as const;
    const cols = allowed.filter((c) => c in patch && patch[c] !== undefined);
    if (cols.length === 0) {
      const current = await getInquiry(id, actor);
      if (!current) throw new Error('Inquiry not found.');
      return current;
    }
    const sets = cols
      .map((c, i) => (c === 'status' ? `status = $${i + 1}::inquiry_status` : `${c} = $${i + 1}`))
      .join(', ');
    const row = await queryOneAs<Inquiry>(
      actor,
      `update inquiries set ${sets} where id = $${cols.length + 1} returning *`,
      [...cols.map((c) => patch[c]), id],
    );
    if (!row) throw new Error('Inquiry not found, or the database refused this change.');
    return row;
  }

  const db = demoDb();
  const idx = db.inquiries.findIndex((i) => i.id === id);
  if (idx === -1) throw new Error('Inquiry not found');
  db.inquiries[idx] = { ...db.inquiries[idx]!, ...patch, updated_at: new Date().toISOString() };
  return db.inquiries[idx]!;
}

export async function deleteInquiry(actor: DbActor, id: string): Promise<void> {
  if (isDbConfigured) {
    const rows = await queryAs<{ id: string }>(
      actor,
      'delete from inquiries where id = $1 returning id',
      [id],
    );
    if (rows.length === 0) {
      throw new Error('Inquiry not found, or the database refused this delete.');
    }
    return;
  }
  const db = demoDb();
  db.inquiries = db.inquiries.filter((i) => i.id !== id);
}

/* ========================================================================== */
/* Users                                                                      */
/* ========================================================================== */

export async function getUsers(actor: DbActor = SYSTEM): Promise<UserRecord[]> {
  if (isDbConfigured) {
    // password_hash is deliberately never selected.
    return queryAs<UserRecord>(
      actor,
      `select id, email, full_name, role, is_active, created_at
         from user_roles order by created_at`,
    );
  }
  return demoDb().users.slice();
}

export async function updateUser(
  actor: DbActor,
  id: string,
  patch: {
    role?: Role;
    is_active?: boolean;
    full_name?: string | null;
    email?: string;
    password_hash?: string;
    password_changed_at?: Date;
  },
): Promise<UserRecord> {
  if (isDbConfigured) {
    const cols = ([
      'role', 'is_active', 'full_name', 'email', 'password_hash', 'password_changed_at',
    ] as const).filter((c) => patch[c] !== undefined);
    if (cols.length === 0) throw new Error('Nothing to update.');
    const sets = cols
      .map((c, i) => (c === 'role' ? `role = $${i + 1}::user_role` : `${c} = $${i + 1}`))
      .join(', ');

    const row = await queryOneAs<UserRecord>(
      actor,
      `update user_roles set ${sets} where id = $${cols.length + 1}
       returning id, email, full_name, role, is_active, created_at`,
      [...cols.map((c) => patch[c]), id],
    );
    if (!row) throw new Error('User not found, or the database refused this change.');
    return row;
  }

  const db = demoDb();
  const idx = db.users.findIndex((u) => u.id === id);
  if (idx === -1) throw new Error('User not found');

  // Mirrors the guard_last_owner trigger so the demo behaves like production.
  const target = db.users[idx]!;
  const losingOwner =
    target.role === 'owner' &&
    (patch.role !== undefined ? patch.role !== 'owner' : patch.is_active === false);
  if (losingOwner) {
    const others = db.users.filter((u) => u.id !== id && u.role === 'owner' && u.is_active);
    if (others.length === 0) throw new Error('Cannot remove the last active owner.');
  }

  db.users[idx] = { ...target, ...patch };
  return db.users[idx]!;
}

/** Sign-in lookup. The only place password_hash is ever read. */
export async function findUserForLogin(email: string): Promise<
  (UserRecord & { password_hash: string | null }) | null
> {
  if (!isDbConfigured) return null;
  return queryOneAs<UserRecord & { password_hash: string | null }>(
    SYSTEM,
    `select id, email, full_name, role, is_active, created_at, password_hash
       from user_roles where lower(email) = lower($1)`,
    [email],
  );
}

/**
 * The caller's own password hash, for verifying a current password before a
 * profile change. Row-level security limits this to the caller's own row (or
 * any row, for the owner) — it is never reachable for someone else's account
 * from a staff session.
 */
export async function getPasswordHash(
  actor: DbActor,
  id: string,
): Promise<string | null | undefined> {
  if (!isDbConfigured) return undefined;
  const row = await queryOneAs<{ password_hash: string | null }>(
    actor,
    'select password_hash from user_roles where id = $1',
    [id],
  );
  return row ? row.password_hash : undefined;
}

export async function recordLogin(userId: string, email: string): Promise<void> {
  if (!isDbConfigured) return;
  try {
    await queryAs({ userId, email, role: 'buyer' },
      'update user_roles set last_login_at = now() where id = $1', [userId]);
  } catch {
    // A failed timestamp write must never block a valid sign-in.
  }
}

/* ========================================================================== */
/* Audit log                                                                  */
/* ========================================================================== */

export async function getAuditLogs(limit = 100, actor: DbActor = SYSTEM): Promise<AuditLog[]> {
  if (isDbConfigured) {
    return queryAs<AuditLog>(
      actor,
      'select * from audit_logs order by created_at desc limit $1',
      [limit],
    );
  }
  return demoDb()
    .audit.slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, limit);
}

export interface AuditEntry {
  actor_email: string;
  actor_role: Role;
  action: string;
  entity: string;
  entity_id?: string | null;
  entity_label?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

/**
 * Writes an audit row from the application side.
 *
 * Price, stock, role and settings changes are ALSO recorded by database
 * triggers, so a direct psql edit still shows up. This call adds the actions
 * Postgres cannot infer — imports, deletes, exports — and never blocks the
 * mutation it is recording.
 */
export async function logAudit(actor: DbActor, entry: AuditEntry): Promise<void> {
  try {
    if (isDbConfigured) {
      await queryAs(
        actor,
        `insert into audit_logs
           (actor_id, actor_email, actor_role, action, entity, entity_id, entity_label, before, after)
         values ($1, $2, $3::user_role, $4, $5, $6, $7, $8::jsonb, $9::jsonb)`,
        [
          actor.userId,
          entry.actor_email,
          entry.actor_role,
          entry.action,
          entry.entity,
          entry.entity_id ?? null,
          entry.entity_label ?? null,
          entry.before ? JSON.stringify(entry.before) : null,
          entry.after ? JSON.stringify(entry.after) : null,
        ],
      );
      return;
    }
    demoDb().audit.unshift({
      id: demoId('a'),
      actor_email: entry.actor_email,
      actor_role: entry.actor_role,
      action: entry.action,
      entity: entry.entity,
      entity_id: entry.entity_id ?? null,
      entity_label: entry.entity_label ?? null,
      before: entry.before ?? null,
      after: entry.after ?? null,
      created_at: new Date().toISOString(),
    });
  } catch {
    // An audit failure must never roll back the business action.
  }
}

/* ========================================================================== */
/* Dashboard                                                                  */
/* ========================================================================== */

export interface DashboardStats {
  totalSkus: number;
  publishedSkus: number;
  lowStock: number;
  onOrder: number;
  inquiriesTotal: number;
  inquiriesNew: number;
  inquiriesWon: number;
  byStatus: Record<InquiryStatus, number>;
  recentInquiries: Inquiry[];
  lowStockProducts: ProductWithCategory[];
}

export async function getDashboardStats(actor: DbActor = SYSTEM): Promise<DashboardStats> {
  const [{ items: all }, inquiries] = await Promise.all([
    getProducts({ perPage: 1000, includeDrafts: true }, actor),
    getInquiries({}, actor),
  ]);

  const byStatus = {
    new: 0, whatsapp_initiated: 0, quoted: 0, won: 0, lost: 0,
  } as Record<InquiryStatus, number>;
  for (const i of inquiries) byStatus[i.status] += 1;

  return {
    totalSkus: all.length,
    publishedSkus: all.filter((p) => p.is_published).length,
    lowStock: all.filter((p) => p.stock_status === 'low_stock').length,
    onOrder: all.filter((p) => p.stock_status === 'on_order').length,
    inquiriesTotal: inquiries.length,
    inquiriesNew: byStatus.new + byStatus.whatsapp_initiated,
    inquiriesWon: byStatus.won,
    byStatus,
    recentInquiries: inquiries.slice(0, 6),
    lowStockProducts: all
      .filter((p) => p.stock_status === 'low_stock' || p.stock_status === 'on_order')
      .slice(0, 6),
  };
}
