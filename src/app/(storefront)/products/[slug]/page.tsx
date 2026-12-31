import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FileText, Info, Lock, Truck } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ProductActions } from '@/components/storefront/product-actions';
import { PriceTag, StockBadge } from '@/components/storefront/product-bits';
import { ProductCard } from '@/components/storefront/product-card';
import { ProductGallery } from '@/components/storefront/product-gallery';
import { getActor, toDbActor } from '@/lib/auth';
import { getProductBySlug, getRelatedProducts, getSettings } from '@/lib/data';
import {
  canDownloadDatasheet, resolvePriceDisplay, resolveStockDisplay,
} from '@/lib/permissions';
import { formatSize } from '@/lib/whatsapp';
import { formatNumber } from '@/lib/utils';

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return { title: 'Product not found' };

  return {
    title: product.name,
    description:
      product.description?.slice(0, 160) ??
      `${product.name} — ${product.grade ?? ''} from Unitech Tradex. Request price and stock on WhatsApp.`,
    openGraph: {
      title: product.name,
      images: product.images?.[0] ? [product.images[0]] : undefined,
    },
  };
}

export default async function ProductDetailPage({ params }: { params: Params }) {
  const { slug } = await params;
  const actor = await getActor();
  const db = toDbActor(actor);
  const [product, settings] = await Promise.all([
    getProductBySlug(slug, db),
    getSettings(db),
  ]);

  if (!product || (!product.is_published && actor.role === 'guest')) notFound();

  const related = await getRelatedProducts(product.category_id, product.id, 4, db);

  const price = resolvePriceDisplay(
    product, settings, actor.role, product.category?.show_prices ?? null,
  );
  const stock = resolveStockDisplay(product, settings, actor.role);
  const size = formatSize(product);
  const datasheetAllowed = canDownloadDatasheet(settings, actor.role);

  const specs: { label: string; value: string | null }[] = [
    { label: 'Grade / Classification', value: product.grade },
    { label: 'Diameter', value: product.diameter_mm ? `${product.diameter_mm} mm` : null },
    { label: 'Length', value: product.length_mm ? `${product.length_mm} mm` : null },
    { label: 'Material', value: product.material },
    { label: 'Flux / Shielding', value: product.flux_type },
    { label: 'Packaging', value: product.packaging },
    {
      label: 'Pack Weight',
      value: product.pack_weight_kg ? `${product.pack_weight_kg} kg` : null,
    },
    { label: 'HSN Code', value: product.hsn_code },
    {
      label: 'Minimum Order Quantity',
      value: `${formatNumber(product.moq)} ${product.moq_unit}`,
    },
    { label: 'Brand', value: product.brand },
  ].filter((s) => s.value);

  return (
    <div className="container py-8">
      <nav aria-label="Breadcrumb" className="mb-5 text-xs text-muted-foreground">
        <Link href="/" className="hover:underline">Home</Link>
        <span className="mx-1.5">/</span>
        <Link href="/products" className="hover:underline">Catalogue</Link>
        <span className="mx-1.5">/</span>
        <Link
          href={`/products?category=${product.category?.slug}`}
          className="hover:underline"
        >
          {product.category?.name}
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-foreground">{product.name}</span>
      </nav>

      {!product.is_published && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <Info className="h-4 w-4 shrink-0" />
          This SKU is unpublished — only staff can see this page.
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-2">
        <ProductGallery images={product.images ?? []} alt={product.name} />

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{product.category?.name}</Badge>
            <StockBadge stock={stock} unit={product.unit} />
          </div>

          <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
            {product.name}
          </h1>

          {product.grade && (
            <p className="mt-2 font-mono text-sm text-muted-foreground">{product.grade}</p>
          )}

          <div className="mt-5 rounded-lg border bg-muted/40 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {price.isCta ? 'Pricing' : 'Indicative price'}
            </p>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <PriceTag price={price} size="lg" />
              {!price.isCta && (
                <span className="text-xs text-muted-foreground">
                  ex-works, exclusive of GST
                </span>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              MOQ{' '}
              <span className="tnum font-medium text-foreground">
                {formatNumber(product.moq)} {product.moq_unit}
              </span>
              {size && <> · {size}</>}
            </p>
          </div>

          <div className="mt-5">
            <ProductActions
              layout="stacked"
              requireBuyerInfo={settings.require_buyer_info}
              product={{
                id: product.id,
                slug: product.slug,
                name: product.name,
                category: product.category?.name ?? '',
                grade: product.grade,
                size,
                image: product.images?.[0] ?? null,
                unit: product.unit,
                moq: product.moq,
              }}
            />
          </div>

          {product.datasheet_url && (
            <div className="mt-3">
              {datasheetAllowed ? (
                <Button asChild variant="secondary" className="w-full">
                  <a href={product.datasheet_url} target="_blank" rel="noopener noreferrer">
                    <FileText className="h-4 w-4" />
                    Download technical datasheet (PDF)
                  </a>
                </Button>
              ) : (
                <Button asChild variant="secondary" className="w-full">
                  <Link href="/login">
                    <Lock className="h-4 w-4" />
                    Sign in to download the datasheet
                  </Link>
                </Button>
              )}
            </div>
          )}

          <div className="mt-4 flex items-start gap-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
            <Truck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Dispatched ex-Rajkot. GST invoice with every order; test certificates available
              on request for pressure-part grades.
            </span>
          </div>

          {product.description && (
            <>
              <Separator className="my-6" />
              <div className="space-y-2">
                <h2 className="text-sm font-semibold">About this product</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {product.description}
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ----------------------------- Specifications ---------------------- */}
      <section className="mt-12">
        <h2 className="text-lg font-bold tracking-tight">Technical specifications</h2>
        <div className="mt-4 overflow-hidden rounded-lg border">
          <dl className="divide-y">
            {specs.map((spec, i) => (
              <div
                key={spec.label}
                className={`grid grid-cols-1 gap-1 px-4 py-3 sm:grid-cols-[260px_minmax(0,1fr)] ${
                  i % 2 ? 'bg-muted/40' : 'bg-card'
                }`}
              >
                <dt className="text-sm font-medium text-muted-foreground">{spec.label}</dt>
                <dd className="text-sm font-medium">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-12">
          <h2 className="text-lg font-bold tracking-tight">
            Other {product.category?.name}
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} settings={settings} role={actor.role} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
