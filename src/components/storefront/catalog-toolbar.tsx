'use client';

import * as React from 'react';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { LayoutGrid, Rows3 } from 'lucide-react';

import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

const SORTS = [
  { value: 'relevance', label: 'Category order' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'newest', label: 'Newest first' },
];

type ToolbarProps = { view: 'grid' | 'table'; sort: string };

function CatalogToolbarInner({ view, sort }: ToolbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function set(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    next.set(key, value);
    next.delete('page');
    router.push(`${pathname}?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="flex items-center gap-2">
      <Select value={sort} onValueChange={(v) => set('sort', v)}>
        <SelectTrigger className="h-8 w-[172px] text-xs">
          <SelectValue placeholder="Sort" />
        </SelectTrigger>
        <SelectContent>
          {SORTS.map((s) => (
            <SelectItem key={s.value} value={s.value} className="text-xs">
              {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div
        className="flex items-center rounded-md border bg-background p-0.5"
        role="group"
        aria-label="Catalogue view"
      >
        {([
          { key: 'grid', Icon: LayoutGrid, label: 'Grid view' },
          { key: 'table', Icon: Rows3, label: 'Table view' },
        ] as const).map(({ key, Icon, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => set('view', key)}
            aria-pressed={view === key}
            aria-label={label}
            title={label}
            className={cn(
              'flex h-7 w-8 items-center justify-center rounded transition-colors',
              view === key
                ? 'bg-steel-900 text-white'
                : 'text-muted-foreground hover:bg-secondary',
            )}
          >
            <Icon className="h-4 w-4" />
          </button>
        ))}
      </div>
    </div>
  );
}
/**
 * useSearchParams() opts a component out of static prerendering unless it sits
 * inside a Suspense boundary. The boundary lives here rather than at each call
 * site so no page can forget it — a missing one fails the production build, but
 * only on routes Next decides to prerender, which made it easy to miss locally.
 */
export function CatalogToolbar(props: ToolbarProps) {
  return (
    <React.Suspense fallback={<div aria-hidden className="h-10" />}>
      <CatalogToolbarInner {...props} />
    </React.Suspense>
  );
}
