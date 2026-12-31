'use client';

import * as React from 'react';
import Image from 'next/image';

import { cn } from '@/lib/utils';

export function ProductGallery({ images, alt }: { images: string[]; alt: string }) {
  const [active, setActive] = React.useState(0);
  const list = images.length ? images : [];

  return (
    <div className="space-y-3">
      <div className="relative aspect-square overflow-hidden rounded-xl border bg-muted">
        {list[active] ? (
          <Image
            src={list[active]!}
            alt={alt}
            fill
            priority
            sizes="(min-width: 1024px) 48vw, 100vw"
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            No image available
          </div>
        )}
      </div>

      {list.length > 1 && (
        <div className="flex gap-2" role="group" aria-label="Product images">
          {list.map((src, i) => (
            <button
              key={src + i}
              type="button"
              onClick={() => setActive(i)}
              aria-label={`View image ${i + 1}`}
              aria-pressed={i === active}
              className={cn(
                'relative h-16 w-16 overflow-hidden rounded-lg border-2 transition-colors',
                i === active ? 'border-ember-500' : 'border-transparent hover:border-steel-300',
              )}
            >
              <Image src={src} alt="" fill sizes="64px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
