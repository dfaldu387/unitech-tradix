import 'server-only';

import {
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_SETTINGS,
} from './seed-data';
import type {
  AuditLog,
  Category,
  Inquiry,
  Product,
  SiteSettings,
  UserRecord,
} from '@/lib/types';

/**
 * In-memory stand-in for Postgres, used only when DATABASE_URL is not set.
 *
 * Purpose: a fresh clone runs the full demo — browse, filter, RFQ, inquiry
 * logging, role switching, stock and price edits, audit trail — with no backend
 * to provision. It is NOT a database: state lives in the Node process and is
 * lost on restart. The moment real keys are present, `src/lib/data/index.ts`
 * stops touching this file entirely.
 *
 * Pinned to globalThis so Next's dev-mode module reloading does not reset the
 * data mid-demo.
 */

interface DemoDb {
  categories: Category[];
  products: Product[];
  inquiries: Inquiry[];
  settings: SiteSettings;
  users: UserRecord[];
  audit: AuditLog[];
}

const DEMO_USERS: UserRecord[] = [
  {
    id: 'b0000000-0000-4000-8000-000000000001',
    email: 'hitesh@unitechtradex.com',
    full_name: 'Hitesh Shah',
    role: 'owner',
    is_active: true,
    created_at: '2025-11-02T06:00:00.000Z',
  },
  {
    id: 'b0000000-0000-4000-8000-000000000002',
    email: 'sales@unitechtradex.com',
    full_name: 'Priya Desai',
    role: 'sales',
    is_active: true,
    created_at: '2025-11-08T06:00:00.000Z',
  },
  {
    id: 'b0000000-0000-4000-8000-000000000003',
    email: 'store@unitechtradex.com',
    full_name: 'Mahesh Rathod',
    role: 'warehouse',
    is_active: true,
    created_at: '2025-11-14T06:00:00.000Z',
  },
  {
    id: 'b0000000-0000-4000-8000-000000000004',
    email: 'buyer@deccanfab.in',
    full_name: 'Imran Shaikh',
    role: 'buyer',
    is_active: true,
    created_at: '2025-12-01T06:00:00.000Z',
  },
];

const DEMO_INQUIRIES: Inquiry[] = [
  {
    id: 'e0000000-0000-4000-8000-000000000001',
    items: [
      {
        product_id: 'd1000000-0000-4000-8000-000000000006',
        product_name: 'Unitech MIG ER70S-6 Copper-Coated Wire — 1.20 mm',
        slug: 'unitech-mig-er70s-6-1-20mm',
        category: 'MIG Wire',
        grade: 'AWS A5.18 ER70S-6',
        size: '1.2 mm (15 kg precision-layer plastic spool)',
        quantity: 300,
        unit: 'kg',
      },
    ],
    buyer_name: 'Imran Shaikh',
    buyer_company: 'Deccan Fabricators Pvt Ltd',
    buyer_phone: '919822011223',
    buyer_city: 'Pune',
    message: null,
    source: 'product',
    status: 'quoted',
    notes: 'Quoted ₹97/kg ex-works. Wants 30-day credit — pending owner approval.',
    created_at: '2026-01-12T05:20:00.000Z',
    updated_at: '2026-01-13T11:02:00.000Z',
  },
  {
    id: 'e0000000-0000-4000-8000-000000000002',
    items: [
      {
        product_id: 'd1000000-0000-4000-8000-000000000003',
        product_name: 'Unitech LoHy 7018 Low-Hydrogen Electrode — 3.15 mm',
        slug: 'unitech-lohy-7018-3-15mm',
        category: 'Welding Electrodes',
        grade: 'AWS A5.1 E7018-1',
        size: '3.15 mm x 450 mm',
        quantity: 500,
        unit: 'kg',
      },
      {
        product_id: 'd1000000-0000-4000-8000-000000000008',
        product_name: 'Unitech TIG ER308L Stainless Filler Rod — 1.60 mm',
        slug: 'unitech-tig-er308l-1-60mm',
        category: 'TIG Wire',
        grade: 'AWS A5.9 ER308L',
        size: '1.6 mm x 1000 mm',
        quantity: 50,
        unit: 'kg',
      },
    ],
    buyer_name: 'Rajesh Kumar',
    buyer_company: 'Shakti Boilers & Vessels',
    buyer_phone: '919845067788',
    buyer_city: 'Ahmedabad',
    message: null,
    source: 'rfq_cart',
    status: 'whatsapp_initiated',
    notes: null,
    created_at: '2026-01-14T09:41:00.000Z',
    updated_at: '2026-01-14T09:41:00.000Z',
  },
  {
    id: 'e0000000-0000-4000-8000-000000000003',
    items: [
      {
        product_id: 'd1000000-0000-4000-8000-000000000012',
        product_name: 'Anti-Spatter Spray — 400 ml Aerosol (Silicone Free)',
        slug: 'unitech-anti-spatter-spray-400ml',
        category: 'Industrial Consumables',
        grade: 'Silicone-free, paintable',
        size: 'Carton of 12 cans',
        quantity: 24,
        unit: 'pcs',
      },
    ],
    buyer_name: 'Sunita Patel',
    buyer_company: 'Patel Engineering Works',
    buyer_phone: '919812233445',
    buyer_city: 'Rajkot',
    message: null,
    source: 'product',
    status: 'won',
    notes: 'Repeat buyer. PO #SEW-2291 received, dispatched via VRL.',
    created_at: '2026-01-09T12:15:00.000Z',
    updated_at: '2026-01-11T07:30:00.000Z',
  },
  {
    id: 'e0000000-0000-4000-8000-000000000004',
    items: [
      {
        product_id: 'd1000000-0000-4000-8000-000000000007',
        product_name: 'Unitech CorFlux 71T-1 Flux-Cored Wire — 1.20 mm',
        slug: 'unitech-corflux-71t-1-1-20mm',
        category: 'MIG Wire',
        grade: 'AWS A5.20 E71T-1C/M',
        size: '1.2 mm (15 kg spool, VCI wrapped)',
        quantity: 150,
        unit: 'kg',
      },
    ],
    buyer_name: 'Vikram Nair',
    buyer_company: 'Coastal Shipbuilders',
    buyer_phone: '919900112233',
    buyer_city: 'Mangaluru',
    message: null,
    source: 'product',
    status: 'new',
    notes: null,
    created_at: '2026-01-15T04:05:00.000Z',
    updated_at: '2026-01-15T04:05:00.000Z',
  },
];

const DEMO_AUDIT: AuditLog[] = [
  {
    id: 'a0000000-0000-4000-8000-000000000001',
    actor_email: 'hitesh@unitechtradex.com',
    actor_role: 'owner',
    action: 'settings.update',
    entity: 'site_settings',
    entity_id: '1',
    entity_label: 'Global settings',
    before: { show_prices_publicly: false },
    after: { show_prices_publicly: true },
    created_at: '2026-01-10T06:12:00.000Z',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002',
    actor_email: 'sales@unitechtradex.com',
    actor_role: 'sales',
    action: 'product.price.update',
    entity: 'product',
    entity_id: 'd1000000-0000-4000-8000-000000000006',
    entity_label: 'Unitech MIG ER70S-6 Copper-Coated Wire — 1.20 mm',
    before: { price: 94 },
    after: { price: 97 },
    created_at: '2026-01-13T10:48:00.000Z',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003',
    actor_email: 'store@unitechtradex.com',
    actor_role: 'warehouse',
    action: 'product.stock.update',
    entity: 'product',
    entity_id: 'd1000000-0000-4000-8000-000000000004',
    entity_label: 'Unitech LoHy 7018 Low-Hydrogen Electrode — 4.00 mm',
    before: { stock_status: 'in_stock', stock_qty: 420 },
    after: { stock_status: 'low_stock', stock_qty: 185 },
    created_at: '2026-01-14T13:26:00.000Z',
  },
];

function freshDb(): DemoDb {
  return {
    categories: structuredClone(SEED_CATEGORIES),
    products: structuredClone(SEED_PRODUCTS),
    inquiries: structuredClone(DEMO_INQUIRIES),
    settings: structuredClone(SEED_SETTINGS),
    users: structuredClone(DEMO_USERS),
    audit: structuredClone(DEMO_AUDIT),
  };
}

const globalRef = globalThis as typeof globalThis & { __utxDemoDb?: DemoDb };

export function demoDb(): DemoDb {
  if (!globalRef.__utxDemoDb) globalRef.__utxDemoDb = freshDb();
  return globalRef.__utxDemoDb;
}

/** Used by the demo banner's "reset" control. */
export function resetDemoDb(): void {
  globalRef.__utxDemoDb = freshDb();
}

export function demoId(prefix = 'x'): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
