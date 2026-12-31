import Image from 'next/image';
import Link from 'next/link';

import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { ProductActions } from './product-actions';
import { PriceTag, StockBadge } from './product-bits';
import { resolvePriceDisplay, resolveStockDisplay } from '@/lib/permissions';
import { formatSize } from '@/lib/whatsapp';
import type { ProductWithCategory, Role, SiteSettings } from '@/lib/types';
import { formatNumber } from '@/lib/utils';

/**
 * The B2B table view. Buyers in this trade compare grade, diameter, MOQ and
 * pack weight across a dozen SKUs at once — a grid of cards hides exactly the
 * columns they are scanning for, so the table is a peer view, not a fallback.
 */
export function ProductTable({
  products,
  settings,
  role,
}: {
  products: ProductWithCategory[];
  settings: SiteSettings;
  role: Role;
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[260px]">Product</TableHead>
            <TableHead>Grade / Spec</TableHead>
            <TableHead className="text-right">Dia.</TableHead>
            <TableHead>Packaging</TableHead>
            <TableHead className="text-right">MOQ</TableHead>
            <TableHead>Stock</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">Enquire</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((product) => {
            const price = resolvePriceDisplay(
              product, settings, role, product.category?.show_prices ?? null,
            );
            const stock = resolveStockDisplay(product, settings, role);
            const size = formatSize(product);
            const image = product.images?.[0] ?? null;

            return (
              <TableRow key={product.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded border bg-muted">
                      {image && (
                        <Image src={image} alt="" fill sizes="44px" className="object-cover" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <Link
                        href={`/products/${product.slug}`}
                        className="line-clamp-2 text-sm font-medium hover:text-ember-700 hover:underline"
                      >
                        {product.name}
                      </Link>
                      <p className="text-[11px] text-muted-foreground">{product.category?.name}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs font-medium">
                  {product.grade ?? '—'}
                </TableCell>
                <TableCell className="tnum whitespace-nowrap text-right text-xs">
                  {product.diameter_mm ? `${product.diameter_mm} mm` : '—'}
                </TableCell>
                <TableCell className="max-w-[180px] truncate text-xs text-muted-foreground">
                  {product.packaging ?? '—'}
                </TableCell>
                <TableCell className="tnum whitespace-nowrap text-right text-xs">
                  {formatNumber(product.moq)} {product.moq_unit}
                </TableCell>
                <TableCell>
                  <StockBadge stock={stock} unit={product.unit} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-right">
                  <PriceTag price={price} size="sm" />
                </TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <ProductActions
                      layout="compact"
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
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
