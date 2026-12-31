'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ChevronUp, FlaskConical, Loader2, RotateCcw } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { resetDemoData, setDemoRole } from '@/actions/demo';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/lib/permissions';
import type { Role } from '@/lib/types';
import { cn } from '@/lib/utils';

const SWITCHABLE: Role[] = ['owner', 'sales', 'warehouse', 'guest'];

const TONE: Record<string, string> = {
  owner: 'bg-ember-500 text-white hover:bg-ember-600',
  sales: 'bg-sky-600 text-white hover:bg-sky-700',
  warehouse: 'bg-emerald-600 text-white hover:bg-emerald-700',
  guest: 'bg-slate-600 text-white hover:bg-slate-700',
};

/**
 * DEMO ONLY. Rendered solely when NEXT_PUBLIC_DEMO_MODE === 'true', and the
 * Server Action behind it refuses to act under any other value — so this is
 * disabled in production by configuration, not by hiding the UI.
 */
export function DemoRoleSwitcher({
  currentRole,
  simulated,
}: {
  currentRole: Role;
  simulated: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();
  const [open, setOpen] = React.useState(true);

  function pick(role: Role) {
    startTransition(async () => {
      await setDemoRole(role);
      router.refresh();
    });
  }

  function reset() {
    startTransition(async () => {
      await resetDemoData();
      router.refresh();
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-0 left-4 z-50 flex items-center gap-1.5 rounded-t-md bg-ember-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg"
      >
        <FlaskConical className="h-3.5 w-3.5" />
        Demo mode
        <ChevronUp className="h-3.5 w-3.5" />
      </button>
    );
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-50 border-t-2 border-ember-500 bg-steel-950/97 text-white shadow-[0_-8px_30px_rgba(0,0,0,0.25)] backdrop-blur print:hidden">
      <div className="container flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-6 items-center gap-1.5 rounded bg-ember-500 px-2 text-[10px] font-bold uppercase tracking-wider">
            <FlaskConical className="h-3 w-3" />
            Demo
          </span>
          <span className="hidden text-xs text-steel-300 sm:inline">
            Switch role to see permissions change live:
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SWITCHABLE.map((role) => {
            const active = currentRole === role;
            return (
              <button
                key={role}
                type="button"
                disabled={pending}
                onClick={() => pick(role)}
                title={ROLE_DESCRIPTIONS[role]}
                aria-pressed={active}
                className={cn(
                  'rounded-md px-3 py-1 text-xs font-semibold transition-all disabled:opacity-60',
                  active
                    ? TONE[role]
                    : 'bg-white/10 text-steel-200 hover:bg-white/20',
                )}
              >
                {ROLE_LABELS[role]}
              </button>
            );
          })}
        </div>

        <p className="hidden min-w-0 flex-1 truncate text-[11px] text-steel-400 lg:block">
          {ROLE_DESCRIPTIONS[currentRole]}
        </p>

        <div className="ml-auto flex items-center gap-2">
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin text-steel-400" />}
          {!simulated && currentRole !== 'guest' && (
            <span className="text-[10px] uppercase tracking-wide text-emerald-400">
              Real session
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={reset}
            className="h-7 text-xs text-steel-300 hover:bg-white/10 hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            Reset data
          </Button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded p-1 text-steel-400 hover:bg-white/10 hover:text-white"
            aria-label="Hide demo bar"
          >
            <ChevronUp className="h-4 w-4 rotate-180" />
          </button>
        </div>
      </div>
    </div>
  );
}
