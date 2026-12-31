/**
 * Unitech Tradex — shared domain types.
 * Mirrors db/migrations/0001_schema.sql one-for-one.
 */

export const ROLES = ['owner', 'sales', 'warehouse', 'buyer', 'guest'] as const;
export type Role = (typeof ROLES)[number];

export const STAFF_ROLES = ['owner', 'sales', 'warehouse'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const STOCK_STATUSES = ['in_stock', 'low_stock', 'on_order'] as const;
export type StockStatus = (typeof STOCK_STATUSES)[number];

export const PRICE_VISIBILITIES = ['exact', 'range', 'request'] as const;
export type PriceVisibility = (typeof PRICE_VISIBILITIES)[number];

export const INQUIRY_STATUSES = [
  'new',
  'whatsapp_initiated',
  'quoted',
  'won',
  'lost',
] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const INQUIRY_SOURCES = ['product', 'rfq_cart', 'floating'] as const;
export type InquirySource = (typeof INQUIRY_SOURCES)[number];

export const UNITS = ['kg', 'box', 'spool', 'pcs'] as const;
export type Unit = (typeof UNITS)[number];

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
  /** Owner override: hide prices for this whole category. null = inherit global. */
  show_prices: boolean | null;
  created_at: string;
}

export interface CategoryWithCount extends Category {
  sku_count: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  brand: string | null;
  /** AWS / IS classification, e.g. "AWS E7018", "AWS ER70S-6". */
  grade: string | null;
  diameter_mm: number | null;
  length_mm: number | null;
  material: string | null;
  /** Flux coating (electrodes) or shielding note (wires). */
  flux_type: string | null;
  hsn_code: string | null;
  moq: number;
  moq_unit: Unit;
  pack_weight_kg: number | null;
  packaging: string | null;
  price: number | null;
  price_min: number | null;
  price_max: number | null;
  /** Per-SKU override of the global price rule. null = inherit. */
  price_visibility: PriceVisibility | null;
  stock_status: StockStatus;
  stock_qty: number;
  unit: Unit;
  images: string[];
  datasheet_url: string | null;
  description: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductWithCategory extends Product {
  category: Pick<Category, 'id' | 'slug' | 'name' | 'show_prices'>;
}

export interface InquiryItem {
  product_id: string;
  product_name: string;
  slug: string;
  category: string;
  grade: string | null;
  size: string | null;
  quantity: number;
  unit: Unit;
}

export interface Inquiry {
  id: string;
  items: InquiryItem[];
  buyer_name: string | null;
  buyer_company: string | null;
  buyer_phone: string | null;
  buyer_city: string | null;
  message: string | null;
  source: InquirySource;
  status: InquiryStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SiteSettings {
  id: number;
  company_name: string;
  whatsapp_number: string;
  whatsapp_greeting: string;
  /** Global switches the owner controls from /admin/settings. */
  show_prices_publicly: boolean;
  default_price_visibility: PriceVisibility;
  show_exact_stock: boolean;
  require_login_for_datasheet: boolean;
  require_buyer_info: boolean;
  floating_whatsapp_enabled: boolean;
  updated_at: string;
}

export interface UserRecord {
  id: string;
  email: string;
  full_name: string | null;
  role: Role;
  is_active: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_email: string;
  actor_role: Role;
  action: string;
  entity: string;
  entity_id: string | null;
  entity_label: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  created_at: string;
}

/** Uniform result shape returned by every Server Action. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };
