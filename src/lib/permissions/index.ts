/**
 * Unitech Tradex — RBAC core.
 *
 * Single source of truth for "who may do what". The same matrix is mirrored in
 * Postgres (see db/migrations/0002_rls.sql) so the UI and the database
 * agree; this module governs rendering and Server Actions, RLS governs the rows.
 *
 * Rule: never branch on a role string in a component. Branch on a capability.
 */

import type {
  PriceVisibility,
  Product,
  Role,
  SiteSettings,
  StockStatus,
} from '@/lib/types';

/* -------------------------------------------------------------------------- */
/* Capabilities                                                               */
/* -------------------------------------------------------------------------- */

export const CAPABILITIES = [
  'catalog.view',          // see published products on the storefront
  'catalog.view_draft',    // see unpublished / draft SKUs
  'product.create',
  'product.update',        // name, specs, images, datasheet
  'product.delete',
  'product.publish',
  'price.view',            // see cost/list price inside the admin
  'price.update',
  'stock.update',          // stock status + quantity, nothing else
  'category.manage',
  'inquiry.view',
  'inquiry.update',        // move pipeline stage, edit notes
  'inquiry.delete',
  'user.manage',           // invite staff, change roles, deactivate
  'settings.manage',       // global visibility toggles + WhatsApp config
  'audit.view',
  'import.run',            // bulk CSV/JSON import
  'export.run',
  'admin.access',          // may open /admin at all
  'profile.manage',        // edit one's OWN name, email and password
] as const;

export type Capability = (typeof CAPABILITIES)[number];

/* -------------------------------------------------------------------------- */
/* Role matrix                                                                */
/* -------------------------------------------------------------------------- */

const OWNER_CAPS: Capability[] = [...CAPABILITIES];

/**
 * Back-office. Owns the catalogue content and the inquiry pipeline, and quotes
 * prices — so it reads and writes price fields. It may NOT touch staff roles or
 * the global visibility switches, delete records, or read the audit trail.
 */
const SALES_CAPS: Capability[] = [
  'catalog.view',
  'catalog.view_draft',
  'product.create',
  'product.update',
  'product.publish',
  'price.view',
  'price.update',
  'inquiry.view',
  'inquiry.update',
  'export.run',
  'admin.access',
  'profile.manage',
];

/**
 * Store manager. Deliberately the narrowest staff role: stock status and
 * quantity only. Prices are not merely hidden in the UI — the capability is
 * absent, so `redactProduct` strips the columns before they reach the client.
 */
const WAREHOUSE_CAPS: Capability[] = [
  'catalog.view',
  'catalog.view_draft',
  'stock.update',
  'admin.access',
  'profile.manage',
];

// A buyer holds profile.manage but not admin.access, so they can own their
// account without the portal ever opening for them.
const BUYER_CAPS: Capability[] = ['catalog.view', 'profile.manage'];
const GUEST_CAPS: Capability[] = ['catalog.view'];

export const ROLE_CAPABILITIES: Record<Role, readonly Capability[]> = {
  owner: OWNER_CAPS,
  sales: SALES_CAPS,
  warehouse: WAREHOUSE_CAPS,
  buyer: BUYER_CAPS,
  guest: GUEST_CAPS,
};

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  sales: 'Sales',
  warehouse: 'Warehouse',
  buyer: 'Buyer',
  guest: 'Guest',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: 'Full control — catalogue, pricing, staff, settings and audit trail.',
  sales: 'Catalogue and the inquiry pipeline. No staff roles, no global settings.',
  warehouse: 'Stock status and quantities only. Pricing is never sent to the browser.',
  buyer: 'Signed-in buyer. Sees the published catalogue under the owner’s rules.',
  guest: 'Anonymous visitor. Published catalogue only.',
};

/* -------------------------------------------------------------------------- */
/* Checks                                                                     */
/* -------------------------------------------------------------------------- */

export function can(role: Role | null | undefined, capability: Capability): boolean {
  if (!role) return ROLE_CAPABILITIES.guest.includes(capability);
  return ROLE_CAPABILITIES[role]?.includes(capability) ?? false;
}

export function canAny(role: Role | null | undefined, caps: Capability[]): boolean {
  return caps.some((c) => can(role, c));
}

export function canAll(role: Role | null | undefined, caps: Capability[]): boolean {
  return caps.every((c) => can(role, c));
}

export function isStaff(role: Role | null | undefined): boolean {
  return role === 'owner' || role === 'sales' || role === 'warehouse';
}

/* -------------------------------------------------------------------------- */
/* Landing screen per role                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The screen a role is dropped on after signing in, and the screen the "Admin"
 * button in the storefront header points at.
 *
 * Each entry names the capability its destination requires, and `homePathFor`
 * re-checks it. That is not ceremony: the route guards below redirect anyone
 * without the capability back to /admin, so a landing path that drifts out of
 * step with the role matrix would produce a redirect bounce on every sign-in
 * rather than an obvious error. Checking here turns that into a quiet fallback.
 */
const ROLE_HOME: Record<Role, { href: string; capability: Capability }> = {
  // Runs the business: the dashboard is the summary of everything they own.
  owner: { href: '/admin', capability: 'admin.access' },
  // Lives in the pipeline — a new WhatsApp lead is the thing they act on.
  sales: { href: '/admin/inquiries', capability: 'inquiry.view' },
  // Store manager: stock status and quantity is the whole job.
  warehouse: { href: '/admin/stock', capability: 'stock.update' },
  // Not staff: the catalogue is their portal.
  buyer: { href: '/', capability: 'catalog.view' },
  guest: { href: '/', capability: 'catalog.view' },
};

export function homePathFor(role: Role | null | undefined): string {
  const effective: Role = role ?? 'guest';
  const home = ROLE_HOME[effective];
  if (home && can(effective, home.capability)) return home.href;
  if (can(effective, 'admin.access')) return '/admin';
  return '/';
}

/** Thrown by `assertCan`; the Server Action wrapper turns it into a clean result. */
export class PermissionError extends Error {
  readonly capability: Capability;
  readonly role: Role;
  constructor(role: Role, capability: Capability) {
    super(
      `Your role (${ROLE_LABELS[role]}) is not allowed to ${describeCapability(capability)}.`,
    );
    this.name = 'PermissionError';
    this.role = role;
    this.capability = capability;
  }
}

/** Server-side guard. Call at the top of every mutating Server Action. */
export function assertCan(role: Role | null | undefined, capability: Capability): void {
  const effective: Role = role ?? 'guest';
  if (!can(effective, capability)) throw new PermissionError(effective, capability);
}

function describeCapability(c: Capability): string {
  const map: Partial<Record<Capability, string>> = {
    'product.create': 'create products',
    'product.update': 'edit products',
    'product.delete': 'delete products',
    'product.publish': 'publish or unpublish products',
    'price.view': 'view pricing',
    'price.update': 'change pricing',
    'stock.update': 'change stock',
    'category.manage': 'manage categories',
    'inquiry.view': 'view inquiries',
    'inquiry.update': 'update inquiries',
    'inquiry.delete': 'delete inquiries',
    'user.manage': 'manage staff and roles',
    'settings.manage': 'change global settings',
    'audit.view': 'read the audit log',
    'import.run': 'run a bulk import',
    'export.run': 'export data',
    'admin.access': 'open the admin portal',
    'profile.manage': 'change your own account details',
  };
  return map[c] ?? `perform "${c}"`;
}

/* -------------------------------------------------------------------------- */
/* Owner visibility rules — what a *public* visitor is allowed to see          */
/* -------------------------------------------------------------------------- */

export interface PriceDisplay {
  mode: PriceVisibility | 'hidden';
  /** Ready-to-render string: "₹182.00 / kg", "₹165 – ₹198 / kg", "Request Price". */
  label: string;
  /** True when the UI should present it as a call-to-action rather than a figure. */
  isCta: boolean;
}

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);

/**
 * Resolves the price a visitor may see. Precedence, narrowest first:
 *   1. the SKU's own `price_visibility`
 *   2. the category's `show_prices` override
 *   3. the global `show_prices_publicly` + `default_price_visibility`
 * Staff with `price.view` always see the exact figure.
 */
export function resolvePriceDisplay(
  product: Pick<Product, 'price' | 'price_min' | 'price_max' | 'price_visibility' | 'unit'>,
  settings: Pick<SiteSettings, 'show_prices_publicly' | 'default_price_visibility'>,
  role: Role | null | undefined,
  categoryShowPrices: boolean | null = null,
): PriceDisplay {
  const unit = product.unit ?? 'kg';

  if (can(role, 'price.view')) {
    if (product.price != null) {
      return { mode: 'exact', label: `${inr(product.price)} / ${unit}`, isCta: false };
    }
    return { mode: 'request', label: 'Not set', isCta: false };
  }

  if (categoryShowPrices === false || !settings.show_prices_publicly) {
    return { mode: 'hidden', label: 'Request Price', isCta: true };
  }

  const mode: PriceVisibility = product.price_visibility ?? settings.default_price_visibility;

  if (mode === 'exact' && product.price != null) {
    return { mode, label: `${inr(product.price)} / ${unit}`, isCta: false };
  }
  if (mode === 'range' && product.price_min != null && product.price_max != null) {
    return {
      mode,
      label: `${inr(product.price_min)} – ${inr(product.price_max)} / ${unit}`,
      isCta: false,
    };
  }
  return { mode: 'request', label: 'Request Price', isCta: true };
}

export interface StockDisplay {
  status: StockStatus;
  label: string;
  /** Exact count, only when the owner allows it or the viewer is staff. */
  qty: number | null;
  tone: 'positive' | 'warning' | 'neutral';
}

const STOCK_LABELS: Record<StockStatus, string> = {
  in_stock: 'In Stock',
  low_stock: 'Low Stock',
  on_order: 'On Order',
};

const STOCK_TONES: Record<StockStatus, StockDisplay['tone']> = {
  in_stock: 'positive',
  low_stock: 'warning',
  on_order: 'neutral',
};

export function resolveStockDisplay(
  product: Pick<Product, 'stock_status' | 'stock_qty' | 'unit'>,
  settings: Pick<SiteSettings, 'show_exact_stock'>,
  role: Role | null | undefined,
): StockDisplay {
  const staffSees = can(role, 'stock.update') || can(role, 'catalog.view_draft');
  const showQty = staffSees || settings.show_exact_stock;
  return {
    status: product.stock_status,
    label: STOCK_LABELS[product.stock_status],
    qty: showQty ? product.stock_qty : null,
    tone: STOCK_TONES[product.stock_status],
  };
}

export function canDownloadDatasheet(
  settings: Pick<SiteSettings, 'require_login_for_datasheet'>,
  role: Role | null | undefined,
): boolean {
  if (!settings.require_login_for_datasheet) return true;
  return !!role && role !== 'guest';
}

export function mustCollectBuyerInfo(
  settings: Pick<SiteSettings, 'require_buyer_info'>,
): boolean {
  return settings.require_buyer_info;
}

/* -------------------------------------------------------------------------- */
/* Redaction — defence in depth                                               */
/* -------------------------------------------------------------------------- */

/** Every column that reveals commercial pricing. */
const PRICE_FIELDS = ['price', 'price_min', 'price_max', 'price_visibility'] as const;

/**
 * Strips pricing the viewer has no capability for BEFORE it is serialised into
 * the RSC payload.
 *
 * Hiding a price with CSS still ships it to the browser. Call this on any list
 * that is handed to a Client Component, so a Warehouse user's page source
 * contains no price, no range and no visibility rule.
 *
 * Storefront pages do NOT use this: there the price is resolved to a display
 * string on the server by `resolvePriceDisplay`, and only that string crosses
 * into the client.
 */
export function redactProduct<T extends Partial<Product>>(
  product: T,
  role: Role | null | undefined,
): T {
  if (can(role, 'price.view')) return product;
  const copy: Record<string, unknown> = { ...product };
  for (const field of PRICE_FIELDS) delete copy[field];
  return copy as T;
}

export function redactProducts<T extends Partial<Product>>(
  products: T[],
  role: Role | null | undefined,
): T[] {
  if (can(role, 'price.view')) return products;
  return products.map((p) => redactProduct(p, role));
}

/** Field-level guard used by the product form to decide what renders at all. */
export function editableProductFields(role: Role | null | undefined): {
  details: boolean;
  pricing: boolean;
  stock: boolean;
  publishing: boolean;
} {
  return {
    details: can(role, 'product.update'),
    pricing: can(role, 'price.update'),
    stock: can(role, 'stock.update') || can(role, 'product.update'),
    publishing: can(role, 'product.publish'),
  };
}
