'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, X } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type SearchBarProps = { className?: string; autoFocus?: boolean };

function SearchBarInner({ className, autoFocus }: SearchBarProps) {
  const router = useRouter();
  const params = useSearchParams();
  const [value, setValue] = React.useState(params.get('q') ?? '');

  // Keep the field in step when navigation changes the query (back button, a
  // category link that drops `q`, etc.).
  React.useEffect(() => {
    setValue(params.get('q') ?? '');
  }, [params]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams(params.toString());
    const term = value.trim();
    if (term) next.set('q', term);
    else next.delete('q');
    next.delete('page');
    router.push(`/products?${next.toString()}`);
  }

  return (
    <form onSubmit={submit} role="search" className={cn('relative w-full', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        name="q"
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search by product, grade or AWS code — e.g. E7018, ER70S-6, 1.2 mm"
        aria-label="Search the catalogue"
        className="h-10 pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => setValue('')}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
          aria-label="Clear search"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}
/**
 * useSearchParams() opts a component out of static prerendering unless it sits
 * inside a Suspense boundary. The boundary lives here rather than at each call
 * site so no page can forget it — a missing one fails the production build, but
 * only on routes Next decides to prerender, which made it easy to miss locally.
 */
export function SearchBar(props: SearchBarProps) {
  return (
    <React.Suspense
      fallback={
        <div
          aria-hidden
          className={cn('h-10 w-full rounded-md border border-input bg-background', props.className)}
        />
      }
    >
      <SearchBarInner {...props} />
    </React.Suspense>
  );
}
