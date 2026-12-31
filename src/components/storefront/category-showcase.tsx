import Link from 'next/link';
import { ArrowUpRight, Disc3, Minus, Wrench, Zap, type LucideIcon } from 'lucide-react';

import type { CategoryWithCount } from '@/lib/types';
import { cn } from '@/lib/utils';

const ICONS: Record<string, LucideIcon> = { Zap, Disc3, Minus, Wrench };

const ACCENTS: Record<string, string> = {
  'welding-electrodes': 'from-ember-500/15 to-ember-500/0 text-ember-600',
  'mig-wire': 'from-amber-500/15 to-amber-500/0 text-amber-600',
  'tig-wire': 'from-sky-500/15 to-sky-500/0 text-sky-600',
  consumables: 'from-emerald-500/15 to-emerald-500/0 text-emerald-600',
};

export function CategoryShowcase({ categories }: { categories: CategoryWithCount[] }) {
  return (
    <section className="container py-16">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Shop by category
          </h2>
          <p className="mt-2 max-w-xl text-muted-foreground">
            Four lines, one supplier — so a mixed order ships on one invoice and one lorry.
          </p>
        </div>
        <Link
          href="/products"
          className="hidden shrink-0 items-center gap-1 text-sm font-medium text-ember-700 hover:underline sm:inline-flex"
        >
          All products
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {categories.map((category) => {
          const Icon = ICONS[category.icon ?? ''] ?? Wrench;
          const accent = ACCENTS[category.slug] ?? 'from-slate-500/15 to-slate-500/0 text-slate-600';

          return (
            <Link
              key={category.id}
              href={`/products?category=${category.slug}`}
              className={cn(
                'group relative flex flex-col overflow-hidden rounded-xl border bg-card p-5',
                'transition-all duration-200 hover:-translate-y-1 hover:border-steel-300 hover:shadow-xl hover:shadow-steel-900/5',
              )}
            >
              <div
                className={cn(
                  'pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b opacity-80',
                  accent,
                )}
                aria-hidden="true"
              />
              <div className="relative">
                <span
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-lg border bg-background shadow-sm',
                    accent.split(' ').pop(),
                  )}
                >
                  <Icon className="h-5 w-5" />
                </span>

                <h3 className="mt-4 font-semibold tracking-tight">{category.name}</h3>
                <p className="mt-1.5 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                  {category.description}
                </p>
              </div>

              <div className="relative mt-5 flex items-center justify-between border-t pt-3">
                <span className="tnum text-xs font-medium text-muted-foreground">
                  {category.sku_count} {category.sku_count === 1 ? 'SKU' : 'SKUs'}
                </span>
                <span className="flex items-center gap-1 text-xs font-semibold text-foreground transition-transform group-hover:translate-x-0.5">
                  View
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
