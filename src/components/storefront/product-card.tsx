import Image from 'next/image';
import Link from 'next/link';

import { ProductActions } from './product-actions';
import { PriceTag, SpecChip, StockBadge } from './product-bits';
import { resolvePriceDisplay, resolveStockDisplay } from '@/lib/permissions';
import { formatSize } from '@/lib/whatsapp';
import type { ProductWithCategory, Role, SiteSettings } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';

export function ProductCard({
  product,
  settings,
  role,
  className,
}: {
  product: ProductWithCategory;
  settings: SiteSettings;
  role: Role;
  className?: string;
}) {
  const price = resolvePriceDisplay(product, settings, role, product.category?.show_prices ?? null);
  const stock = resolveStockDisplay(product, settings, role);
  const size = formatSize(product);
  const image = product.images?.[0] ?? null;

  return (
    <article
      className={cn(
        // `relative` is load-bearing. The title link below stretches an
        // ::after over the whole card so the card reads as one target, and an
        // absolutely positioned box is measured against its nearest POSITIONED
        // ancestor. Without this the overlay escaped the card and sized itself
        // to <body>, putting an invisible full-page link over the catalogue:
        // a click on the heading, on a gap, or on the page margin opened
        // whichever product happened to render last.
        'group relative flex flex-col overflow-hidden rounded-lg border bg-card transition-all duration-200',
        'hover:-translate-y-0.5 hover:border-steel-300 hover:shadow-lg hover:shadow-steel-900/5',
        className,
      )}
    >
      <Link
        href={`/products/${product.slug}`}
        className="relative block aspect-[4/3] overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {image ? (
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(min-width: 1280px) 25vw, (min-width: 768px) 33vw, 50vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            No image
          </div>
        )}
        <div className="absolute left-2 top-2">
          <StockBadge stock={stock} unit={product.unit} />
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {product.category?.name}
          </p>
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug">
            <Link
              href={`/products/${product.slug}`}
              className="after:absolute after:inset-0 hover:text-ember-700 focus-visible:outline-none"
            >
              {product.name}
            </Link>
          </h3>
        </div>

        <div className="flex flex-wrap gap-1">
          {product.grade && <SpecChip label="Grade" value={product.grade} />}
          {size && <SpecChip label="Size" value={size} />}
        </div>

        <div className="mt-auto space-y-3 pt-1">
          <div className="flex items-end justify-between gap-2">
            <PriceTag price={price} />
            <span className="whitespace-nowrap text-[11px] text-muted-foreground">
              MOQ <span className="tnum font-medium text-foreground/70">
                {formatNumber(product.moq)} {product.moq_unit}
              </span>
            </span>
          </div>

          {/* relative z-10 keeps the buttons clickable above the card-wide link overlay */}
          <div className="relative z-10">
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
                image,
                unit: product.unit,
                moq: product.moq,
              }}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
