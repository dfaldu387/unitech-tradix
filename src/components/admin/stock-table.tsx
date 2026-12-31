'use client';

import * as React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Check, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { updateStock } from '@/actions/products';
import { STOCK_STATUSES, type ProductWithCategory, type StockStatus } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';

const LABEL: Record<StockStatus, string> = {
  in_stock: 'In Stock',
  low_stock: 'Low Stock',
  on_order: 'On Order',
};

const VARIANT = {
  in_stock: 'success',
  low_stock: 'warning',
  on_order: 'neutral',
} as const;

interface Draft {
  status: StockStatus;
  qty: string;
}

/**
 * Inline stock editing — the warehouse role's entire workspace.
 *
 * Each row saves on its own so a stock-take can be entered one SKU at a time
 * without a bulk form that loses work on a refresh. The action behind it can
 * only write stock_status and stock_qty, and the database refuses anything
 * wider for this role.
 */
export function StockTable({ products }: { products: ProductWithCategory[] }) {
  const router = useRouter();
  const [query, setQuery] = React.useState('');
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [savedId, setSavedId] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.name} ${p.grade ?? ''} ${p.category?.name ?? ''}`.toLowerCase().includes(q),
    );
  }, [products, query]);

  function draftFor(p: ProductWithCategory): Draft {
    return drafts[p.id] ?? { status: p.stock_status, qty: String(p.stock_qty) };
  }

  function setDraft(id: string, patch: Partial<Draft>, base: Draft) {
    setDrafts((prev) => ({ ...prev, [id]: { ...base, ...patch } }));
    setSavedId(null);
  }

  function isDirty(p: ProductWithCategory) {
    const d = drafts[p.id];
    if (!d) return false;
    return d.status !== p.stock_status || Number(d.qty) !== p.stock_qty;
  }

  function save(p: ProductWithCategory) {
    const d = draftFor(p);
    setSavingId(p.id);
    void (async () => {
      const res = await updateStock({
        id: p.id,
        stock_status: d.status,
        stock_qty: Number(d.qty) || 0,
      });
      setSavingId(null);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[p.id];
        return next;
      });
      setSavedId(p.id);
      toast.success('Stock updated', { description: p.name });
      router.refresh();
    })();
  }

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a SKU…"
            className="pl-9"
            aria-label="Find a SKU"
          />
        </div>
        <p className="tnum text-xs text-muted-foreground">{filtered.length} SKUs</p>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[280px]">SKU</TableHead>
              <TableHead>Current</TableHead>
              <TableHead className="w-[170px]">New status</TableHead>
              <TableHead className="w-[140px]">Quantity</TableHead>
              <TableHead className="w-[110px] text-right">Save</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((p) => {
              const d = draftFor(p);
              const dirty = isDirty(p);
              const saving = savingId === p.id;

              return (
                <TableRow key={p.id} className={cn(dirty && 'bg-ember-50/50')}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded border bg-muted">
                        {p.images?.[0] && (
                          <Image src={p.images[0]} alt="" fill sizes="40px" className="object-cover" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-1 text-sm font-medium">{p.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {p.category?.name}
                          {p.grade && ` · ${p.grade}`}
                        </p>
                      </div>
                    </div>
                  </TableCell>

                  <TableCell>
                    <Badge variant={VARIANT[p.stock_status]}>{LABEL[p.stock_status]}</Badge>
                    <p className="tnum mt-1 text-[11px] text-muted-foreground">
                      {formatNumber(p.stock_qty)} {p.unit}
                    </p>
                  </TableCell>

                  <TableCell>
                    <Select
                      value={d.status}
                      onValueChange={(v) => setDraft(p.id, { status: v as StockStatus }, d)}
                    >
                      <SelectTrigger
                        className="h-8 text-xs"
                        aria-label={`Stock status for ${p.name}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STOCK_STATUSES.map((st) => (
                          <SelectItem key={st} value={st} className="text-xs">
                            {LABEL[st]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min={0}
                        step="any"
                        value={d.qty}
                        onChange={(e) => setDraft(p.id, { qty: e.target.value }, d)}
                        className="tnum h-8 w-24"
                        aria-label={`Stock quantity for ${p.name}`}
                      />
                      <span className="text-xs text-muted-foreground">{p.unit}</span>
                    </div>
                  </TableCell>

                  <TableCell className="text-right">
                    {savedId === p.id && !dirty ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                        <Check className="h-3.5 w-3.5" />
                        Saved
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant={dirty ? 'default' : 'ghost'}
                        disabled={!dirty || saving}
                        onClick={() => save(p)}
                      >
                        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Save
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
