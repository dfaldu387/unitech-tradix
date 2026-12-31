import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { PackageSearch } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CatalogFilters, CatalogFiltersMobile } from '@/components/storefront/catalog-filters';
import { CatalogToolbar } from '@/components/storefront/catalog-toolbar';
import { ProductCard } from '@/components/storefront/product-card';
import { ProductTable } from '@/components/storefront/product-table';
import { getActor, toDbActor } from '@/lib/auth';
import { getCategories, getProducts, getSettings, type ProductFilters } from '@/lib/data';
import type { StockStatus } from '@/lib/types';

export const metadata: Metadata = {
  title: 'Catalogue — Welding Electrodes, MIG & TIG Wire, Consumables',
  description:
    'Filter the full Unitech Tradex catalogue by category, AWS grade, diameter, packaging and stock status. Request a WhatsApp quote on any SKU.',
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const many = (v: string | string[] | undefined) =>
  (one(v) ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const sp = await searchParams;

  const view = one(sp.view) === 'table' ? 'table' : 'grid';
  const sort = (one(sp.sort) ?? 'relevance') as NonNullable<ProductFilters['sort']>;
  const page = Math.max(1, Number(one(sp.page) ?? 1) || 1);

  const filters: ProductFilters = {
    q: one(sp.q) || undefined,
    category: one(sp.category) || undefined,
    grades: many(sp.grade),
    diameters: many(sp.dia),
    packaging: many(sp.pack),
    stock: many(sp.stock) as StockStatus[],
    sort,
    page,
    perPage: 24,
  };

  const actor = await getActor();
  const db = toDbActor(actor);
  const [settings, categories, result] = await Promise.all([
    getSettings(db),
    getCategories(db),
    getProducts(filters, db),
  ]);

  const activeCategory = categories.find((c) => c.slug === filters.category);
  const totalPages = Math.max(1, Math.ceil(result.total / result.perPage));
  const from = result.total === 0 ? 0 : (page - 1) * result.perPage + 1;
  const to = Math.min(page * result.perPage, result.total);

  function pageHref(n: number) {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) {
      const s = one(v);
      if (s) next.set(k, s);
    }
    next.set('page', String(n));
    return `/products?${next.toString()}`;
  }

  return (
    <div className="container py-8">
      {/* Breadcrumb + title */}
      <nav aria-label="Breadcrumb" className="mb-3 text-xs text-muted-foreground">
        <Link href="/" className="hover:underline">Home</Link>
        <span className="mx-1.5">/</span>
        <Link href="/products" className="hover:underline">Catalogue</Link>
        {activeCategory && (
          <>
            <span className="mx-1.5">/</span>
            <span className="text-foreground">{activeCategory.name}</span>
          </>
        )}
      </nav>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {activeCategory?.name ?? 'Full catalogue'}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            {activeCategory?.description ??
              'Certified welding electrodes, MIG and TIG filler wire and shop-floor consumables — filter by grade, diameter and packaging.'}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        <Suspense fallback={<FiltersSkeleton />}>
          <CatalogFilters facets={result.facets} categories={categories} />
        </Suspense>

        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card px-3 py-2">
            <div className="flex items-center gap-3">
              <Suspense fallback={null}>
                <CatalogFiltersMobile facets={result.facets} categories={categories} />
              </Suspense>
              <p className="tnum text-xs text-muted-foreground">
                {result.total === 0
                  ? 'No SKUs'
                  : `Showing ${from}–${to} of ${result.total} SKUs`}
                {filters.q && (
                  <> for <span className="font-medium text-foreground">“{filters.q}”</span></>
                )}
              </p>
            </div>
            <Suspense fallback={null}>
              <CatalogToolbar view={view} sort={sort} />
            </Suspense>
          </div>

          {result.items.length === 0 ? (
            <EmptyState query={filters.q} />
          ) : view === 'table' ? (
            <ProductTable products={result.items} settings={settings} role={actor.role} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {result.items.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  settings={settings}
                  role={actor.role}
                />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="mt-8 flex items-center justify-center gap-2"
            >
              <Button asChild variant="outline" size="sm" disabled={page <= 1}>
                <Link href={pageHref(Math.max(1, page - 1))} aria-disabled={page <= 1}>
                  Previous
                </Link>
              </Button>
              <span className="tnum px-3 text-sm text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button asChild variant="outline" size="sm" disabled={page >= totalPages}>
                <Link href={pageHref(Math.min(totalPages, page + 1))}>Next</Link>
              </Button>
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}

function FiltersSkeleton() {
  return (
    <div className="hidden lg:block">
      <div className="space-y-4 rounded-lg border bg-card p-4">
        <Skeleton className="h-4 w-20" />
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    </div>
  );
}

function EmptyState({ query }: { query?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed bg-muted/30 px-6 py-20 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-background shadow-sm">
        <PackageSearch className="h-6 w-6 text-muted-foreground" />
      </div>
      <div className="max-w-sm">
        <h2 className="font-semibold">No SKUs match those filters</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {query
            ? `We could not find anything for “${query}”. Try the AWS code (E7018, ER70S-6) or a diameter in mm.`
            : 'Try widening the grade or diameter selection — or message us, we stock more than we list.'}
        </p>
      </div>
      <Button asChild variant="outline">
        <Link href="/products">Clear all filters</Link>
      </Button>
    </div>
  );
}
