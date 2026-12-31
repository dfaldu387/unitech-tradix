import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

import { LoginForm } from '@/components/login-form';
import { Logo } from '@/components/storefront/logo';
import { getActor } from '@/lib/auth';
import { can, homePathFor, ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/lib/permissions';
import { isDemoMode, isDbConfigured } from '@/lib/config';
import { STAFF_ROLES } from '@/lib/types';

export const metadata: Metadata = {
  title: 'Staff Login',
  robots: { index: false, follow: false },
};

/**
 * Rendered per request, never prerendered at build time.
 *
 * This page reads the caller's session to send an already-signed-in user
 * straight to their own screen. With no DATABASE_URL and no demo mode present
 * during `next build`, getActor() never touches cookies, Next judges the page
 * static, and that redirect is baked away — a signed-in owner would be shown
 * the sign-in form forever. The layouts are pinned for the same reason; this
 * page sits outside both of them, so it needs its own.
 */
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const actor = await getActor();
  // Already signed in: skip the form and go straight to this role's screen.
  if (can(actor.role, 'admin.access')) redirect(homePathFor(actor.role));

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-steel-950 p-10 text-white lg:flex">
        <div className="bg-grid-dark absolute inset-0 opacity-60" aria-hidden="true" />
        <div
          className="absolute -left-20 bottom-0 h-[380px] w-[380px] rounded-full bg-ember-500/20 blur-[100px]"
          aria-hidden="true"
        />
        <div className="relative [&_span]:text-white">
          <Logo />
        </div>
        <div className="relative max-w-sm">
          <h2 className="text-2xl font-bold leading-tight tracking-tight">
            Permission-based management portal
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-steel-300">
            Every role sees exactly what it needs and nothing more — enforced in the
            interface and again by row-level security in the database.
          </p>
          <dl className="mt-6 space-y-3">
            {STAFF_ROLES.map((role) => (
              <div key={role} className="rounded-lg border border-white/10 bg-white/5 p-3">
                <dt className="text-sm font-semibold">{ROLE_LABELS[role]}</dt>
                <dd className="mt-0.5 text-xs text-steel-400">{ROLE_DESCRIPTIONS[role]}</dd>
              </div>
            ))}
          </dl>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-steel-500">
          <ShieldCheck className="h-3.5 w-3.5" />
          Sessions are signed cookies; roles are read from the database on every request, never
          from the browser.
        </p>
      </div>

      {/* Form panel */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Link
            href="/"
            className="mb-8 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to storefront
          </Link>

          <div className="lg:hidden">
            <Logo />
          </div>

          <h1 className="mt-6 text-2xl font-bold tracking-tight">Staff sign in</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Owner, sales and warehouse access to the Unitech Tradex portal.
          </p>

          <div className="mt-6">
            <LoginForm />
          </div>

          {!isDbConfigured && isDemoMode && (
            <div className="mt-6 rounded-lg border border-ember-200 bg-ember-50 p-4 text-sm">
              <p className="font-semibold text-ember-900">Running on demo data</p>
              <p className="mt-1 leading-relaxed text-ember-800">
                No database is connected, so sign-in is unavailable. Use the{' '}
                <strong>Demo Role Switcher</strong> at the bottom of the screen to view the
                portal as Owner, Sales or Warehouse.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
