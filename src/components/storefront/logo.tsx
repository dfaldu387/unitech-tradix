import Link from 'next/link';
import { cn } from '@/lib/utils';

/** Arc-and-plate mark: the weld bead that gives the brand its industrial read. */
export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <Link
      href="/"
      className={cn('group flex items-center gap-2.5 focus-visible:outline-none', className)}
      aria-label="Unitech Tradex — home"
    >
      <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-steel-900 shadow-sm ring-1 ring-steel-900/10">
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path d="M4 17.5h16" stroke="#94a3b8" strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M6.5 14.2c1.6-1.1 2.6.9 4.2-.2s2.1-2.6 3.7-3.7"
            stroke="#f97316"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="16.4" cy="8.6" r="2.3" fill="#f97316" />
          <circle cx="16.4" cy="8.6" r="4.6" stroke="#f97316" strokeOpacity=".3" strokeWidth="1.2" fill="none" />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[15px] font-bold tracking-tight text-foreground">
            Unitech <span className="text-ember-600">Tradex</span>
          </span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Welding &amp; Industrial Supply
          </span>
        </span>
      )}
    </Link>
  );
}
