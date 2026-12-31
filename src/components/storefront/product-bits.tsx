import { CircleDashed, PackageCheck, TriangleAlert } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { PriceDisplay, StockDisplay } from '@/lib/permissions';
import { cn, formatNumber } from '@/lib/utils';

const STOCK_ICON = {
  in_stock: PackageCheck,
  low_stock: TriangleAlert,
  on_order: CircleDashed,
} as const;

const STOCK_VARIANT = {
  positive: 'success',
  warning: 'warning',
  neutral: 'neutral',
} as const;

export function StockBadge({
  stock,
  unit,
  className,
}: {
  stock: StockDisplay;
  unit?: string;
  className?: string;
}) {
  const Icon = STOCK_ICON[stock.status];
  return (
    <Badge variant={STOCK_VARIANT[stock.tone]} className={cn('gap-1', className)}>
      <Icon className="h-3 w-3" />
      {stock.label}
      {stock.qty != null && stock.status !== 'on_order' && (
        <span className="tnum font-normal opacity-80">
          · {formatNumber(stock.qty)} {unit}
        </span>
      )}
    </Badge>
  );
}

export function PriceTag({
  price,
  size = 'md',
  className,
}: {
  price: PriceDisplay;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  if (price.isCta) {
    return (
      <span
        className={cn(
          'inline-flex items-center rounded-md border border-dashed border-ember-300 bg-ember-50 px-2 py-0.5 font-medium text-ember-700',
          size === 'lg' ? 'text-sm' : 'text-xs',
          className,
        )}
      >
        {price.label}
      </span>
    );
  }
  return (
    <span
      className={cn(
        'tnum font-semibold tracking-tight text-foreground',
        size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-sm' : 'text-base',
        className,
      )}
    >
      {price.label}
    </span>
  );
}

export function SpecChip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded border bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground">
      <span className="font-medium text-foreground/70">{label}</span>
      <span className="tnum">{value}</span>
    </span>
  );
}
