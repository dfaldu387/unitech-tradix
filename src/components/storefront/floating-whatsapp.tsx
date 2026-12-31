'use client';

import * as React from 'react';
import { MessageCircle, X } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * Floating WhatsApp button. Owner-toggleable from /admin/settings; the parent
 * renders nothing at all when the switch is off, so this never ships a hidden
 * element to the page.
 */
export function FloatingWhatsApp({ href, label }: { href: string; label: string }) {
  const [dismissed, setDismissed] = React.useState(false);
  const [expanded, setExpanded] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(() => setExpanded(true), 1800);
    return () => clearTimeout(t);
  }, []);

  if (dismissed || !href) return null;

  return (
    <div className="fixed bottom-5 right-5 z-30 flex items-end gap-2 print:hidden">
      {expanded && (
        <div className="animate-fade-up relative hidden max-w-[220px] rounded-lg border bg-card p-3 pr-7 text-xs shadow-lg sm:block">
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="absolute right-1.5 top-1.5 rounded p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="Dismiss"
          >
            <X className="h-3 w-3" />
          </button>
          <p className="font-medium">Need a quick price?</p>
          <p className="mt-0.5 text-muted-foreground">
            Message our sales desk — typical reply in under 10 minutes.
          </p>
        </div>
      )}

      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        className={cn(
          'flex h-14 w-14 items-center justify-center rounded-full bg-[#1faa54] text-white shadow-lg',
          'transition-transform duration-200 hover:scale-105 hover:bg-[#189547]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1faa54] focus-visible:ring-offset-2',
        )}
      >
        <MessageCircle className="h-6 w-6" />
      </a>
    </div>
  );
}
