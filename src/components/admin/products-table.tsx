'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Ellipsis, ExternalLink, Eye, EyeOff, Loader2, Pencil, Search, Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { deleteProduct, togglePublished } from '@/actions/products';
import type { Capability } from '@/lib/permissions';
import type { ProductWithCategory } from '@/lib/types';
import { formatINR, formatNumber } from '@/lib/utils';

const STOCK_BADGE = {
  in_stock: { label: 'In Stock', variant: 'success' },
  low_stock: { label: 'Low', variant: 'warning' },
  on_order: { label: 'On Order', variant: 'neutral' },
} as const;

export function ProductsTable({
  products,
  caps,
}: {
  products: ProductWithCategory[];
  /** Pre-resolved on the server so the client never re-derives permissions. */
  caps: Record<Extract<Capability, 'price.view' | 'product.publish' | 'product.delete' | 'product.update'>, boolean>;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const [pending, startTransition] = React.useTransition();
  const [confirm, setConfirm] = React.useState<ProductWithCategory | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name} ${p.grade ?? ''} ${p.category?.name ?? ''} ${p.hsn_code ?? ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [products, query]);

  function onToggle(product: ProductWithCategory) {
    startTransition(async () => {
      const res = await togglePublished(product.id, !product.is_published);
      if (res.ok) {
        toast.success(product.is_published ? 'Unpublished' : 'Published', {
          description: product.name,
        });
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  function onDelete() {
    if (!confirm) return;
    const target = confirm;
    startTransition(async () => {
      const res = await deleteProduct(target.id);
      if (res.ok) {
        toast.success('SKU deleted', { description: target.name });
        setConfirm(null);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by name, grade or HSN…"
            className="pl-9"
            aria-label="Filter products"
          />
        </div>
        <p className="tnum text-xs text-muted-foreground">
          {filtered.length} of {products.length}
        </p>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[280px]">SKU</TableHead>
              <TableHead>Grade</TableHead>
              <TableHead className="text-right">Dia.</TableHead>
              <TableHead className="text-right">MOQ</TableHead>
              {caps['price.view'] && <TableHead className="text-right">Price</TableHead>}
              <TableHead className="text-right">Stock</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((product) => {
              const stock = STOCK_BADGE[product.stock_status];
              return (
                <TableRow key={product.id} className={product.is_published ? '' : 'opacity-60'}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded border bg-muted">
                        {product.images?.[0] && (
                          <Image
                            src={product.images[0]}
                            alt=""
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/admin/products/${product.id}`}
                          className="line-clamp-1 text-sm font-medium hover:underline"
                        >
                          {product.name}
                        </Link>
                        <p className="text-[11px] text-muted-foreground">
                          {product.category?.name}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs">
                    {product.grade ?? '—'}
                  </TableCell>
                  <TableCell className="tnum whitespace-nowrap text-right text-xs">
                    {product.diameter_mm ? `${product.diameter_mm} mm` : '—'}
                  </TableCell>
                  <TableCell className="tnum whitespace-nowrap text-right text-xs">
                    {formatNumber(product.moq)} {product.moq_unit}
                  </TableCell>
                  {caps['price.view'] && (
                    <TableCell className="tnum whitespace-nowrap text-right text-xs font-medium">
                      {formatINR(product.price)}
                    </TableCell>
                  )}
                  <TableCell className="tnum whitespace-nowrap text-right text-xs">
                    {formatNumber(product.stock_qty)} {product.unit}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant={stock.variant}>{stock.label}</Badge>
                      {!product.is_published && <Badge variant="outline">Draft</Badge>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${product.name}`}>
                          <Ellipsis className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {caps['product.update'] && (
                          <DropdownMenuItem asChild>
                            <Link href={`/admin/products/${product.id}`}>
                              <Pencil className="h-4 w-4" />
                              Edit SKU
                            </Link>
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem asChild>
                          <Link href={`/products/${product.slug}`} target="_blank">
                            <ExternalLink className="h-4 w-4" />
                            View on storefront
                          </Link>
                        </DropdownMenuItem>
                        {caps['product.publish'] && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => onToggle(product)}
                              disabled={pending}
                            >
                              {product.is_published ? (
                                <><EyeOff className="h-4 w-4" /> Unpublish</>
                              ) : (
                                <><Eye className="h-4 w-4" /> Publish</>
                              )}
                            </DropdownMenuItem>
                          </>
                        )}
                        {caps['product.delete'] && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setConfirm(product)}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this SKU?</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-foreground">{confirm?.name}</span> will be
              removed from the catalogue and the storefront. Inquiries that already
              reference it keep their own snapshot, so quote history stays intact.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)} disabled={pending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={onDelete} disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete SKU
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
