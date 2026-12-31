'use client';

import * as React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FilterX, SlidersHorizontal } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from '@/components/ui/sheet';
import type { FacetOption, ProductFacets } from '@/lib/data';
import type { CategoryWithCount } from '@/lib/types';
import { cn } from '@/lib/utils';

const GROUPS = [
  { key: 'grade', label: 'Grade / AWS Spec', facet: 'grades' },
  { key: 'dia', label: 'Diameter / Size', facet: 'diameters' },
  { key: 'pack', label: 'Packaging / Spool', facet: 'packaging' },
  { key: 'stock', label: 'Stock Status', facet: 'stock' },
] as const;

interface FilterProps {
  facets: ProductFacets;
  categories: CategoryWithCount[];
}

/**
 * All filter state lives in the URL, never in component state. A buyer can
 * send a colleague "ER70S-6, 1.2 mm, in stock" as a link, the back button
 * behaves, and the server renders the filtered page directly.
 */
function useFilterState() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const activeCount =
    GROUPS.reduce((n, g) => n + (params.get(g.key)?.split(',').filter(Boolean).length ?? 0), 0) +
    (params.get('category') ? 1 : 0);

  const update = React.useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      const next = new URLSearchParams(params.toString());
      mutate(next);
      next.delete('page');
      router.push(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  return { params, activeCount, update };
}

function FilterBody({ facets, categories }: FilterProps) {
  const { params, activeCount, update } = useFilterState();

  function toggle(key: string, value: string) {
    update((next) => {
      const current = next.get(key)?.split(',').filter(Boolean) ?? [];
      const after = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      if (after.length) next.set(key, after.join(','));
      else next.delete(key);
    });
  }

  function setCategory(slug: string | null) {
    update((next) => {
      if (slug) next.set('category', slug);
      else next.delete('category');
      // Facet values are category-specific — carrying them over returns nothing.
      for (const g of GROUPS) next.delete(g.key);
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Filters</h2>
        {activeCount > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs"
            onClick={() =>
              update((next) => {
                for (const g of GROUPS) next.delete(g.key);
                next.delete('category');
              })
            }
          >
            <FilterX className="h-3.5 w-3.5" />
            Clear ({activeCount})
          </Button>
        )}
      </div>

      <fieldset className="space-y-1">
        <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Category
        </legend>
        <button
          type="button"
          onClick={() => setCategory(null)}
          className={cn(
            'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm transition-colors',
            !params.get('category') ? 'bg-secondary font-medium' : 'hover:bg-secondary/60',
          )}
        >
          All categories
        </button>
        {categories.map((c) => {
          const active = params.get('category') === c.slug;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(active ? null : c.slug)}
              className={cn(
                'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-sm transition-colors',
                active ? 'bg-secondary font-medium' : 'hover:bg-secondary/60',
              )}
            >
              <span className="truncate text-left">{c.name}</span>
              <span className="tnum ml-2 shrink-0 text-xs text-muted-foreground">
                {c.sku_count}
              </span>
            </button>
          );
        })}
      </fieldset>

      {GROUPS.map((group) => {
        const options = facets[group.facet] as FacetOption[];
        if (!options?.length) return null;
        const selected = params.get(group.key)?.split(',').filter(Boolean) ?? [];

        return (
          <fieldset key={group.key} className="space-y-2 border-t pt-5">
            <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {group.label}
            </legend>
            <div className="max-h-56 space-y-1.5 overflow-y-auto scrollbar-thin pr-1">
              {options.map((opt) => {
                const id = `${group.key}-${opt.value.replace(/\W+/g, '-')}`;
                return (
                  <div key={opt.value} className="flex items-center gap-2.5">
                    <Checkbox
                      id={id}
                      checked={selected.includes(opt.value)}
                      onCheckedChange={() => toggle(group.key, opt.value)}
                    />
                    <Label
                      htmlFor={id}
                      className="flex flex-1 cursor-pointer items-center justify-between gap-2 py-0.5 text-sm font-normal"
                    >
                      <span className="truncate" title={opt.label}>{opt.label}</span>
                      <span className="tnum shrink-0 text-xs text-muted-foreground">
                        {opt.count}
                      </span>
                    </Label>
                  </div>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

/** Desktop rail. */
function CatalogFiltersInner(props: FilterProps & { className?: string }) {
  const { className, ...rest } = props;
  return (
    <aside className={cn('hidden lg:block', className)}>
      <div className="sticky top-32 max-h-[calc(100dvh-10rem)] overflow-y-auto scrollbar-thin rounded-lg border bg-card p-4">
        <FilterBody {...rest} />
      </div>
    </aside>
  );
}

/** Mobile trigger — lives inside the results toolbar so it is thumb-reachable. */
function CatalogFiltersMobileInner(props: FilterProps) {
  const { activeCount } = useFilterState();

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="lg:hidden">
          <SlidersHorizontal className="h-4 w-4" />
          Filters
          {activeCount > 0 && (
            <Badge variant="default" className="ml-1 h-5 px-1.5 text-[10px]">
              {activeCount}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-[320px] p-0">
        <SheetHeader>
          <SheetTitle>Filter catalogue</SheetTitle>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-5">
          <FilterBody {...props} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
/**
 * useSearchParams() opts a component out of static prerendering unless it sits
 * inside a Suspense boundary. The boundary lives here rather than at each call
 * site so no page can forget it — a missing one fails the production build, but
 * only on routes Next decides to prerender, which made it easy to miss locally.
 */
export function CatalogFilters(props: FilterProps & { className?: string }) {
  return (
    <React.Suspense fallback={<aside aria-hidden className={props.className} />}>
      <CatalogFiltersInner {...props} />
    </React.Suspense>
  );
}

export function CatalogFiltersMobile(props: FilterProps) {
  return (
    <React.Suspense fallback={<div aria-hidden className="h-10" />}>
      <CatalogFiltersMobileInner {...props} />
    </React.Suspense>
  );
}
