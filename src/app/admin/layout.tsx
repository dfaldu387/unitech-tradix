import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ExternalLink } from 'lucide-react';

import { AdminNav, type NavItem } from '@/components/admin/admin-nav';
import { SignOutButton } from '@/components/admin/sign-out-button';
import { Logo } from '@/components/storefront/logo';
import { Badge } from '@/components/ui/badge';
import { getActor, toDbActor } from '@/lib/auth';
import { can, ROLE_LABELS } from '@/lib/permissions';
import { getInquiries } from '@/lib/data';
import { initials } from '@/lib/utils';

const ROLE_TONE = {
  owner: 'bg-ember-500',
  sales: 'bg-sky-600',
  warehouse: 'bg-emerald-600',
  buyer: 'bg-slate-500',
  guest: 'bg-slate-500',
} as const;

/**
 * Rendered per request, never prerendered at build time.
 *
 * Without this, Next decides static-vs-dynamic from whatever environment
 * happens to be present during `next build`. Building with no DATABASE_URL and
 * no demo mode makes these pages statically prerenderable, and the resulting
 * bundle would keep serving that build-time snapshot even after a database is
 * attached — a signed-in owner would get a cached guest view. Pinning it here
 * means one build artifact behaves correctly in every environment.
 */
export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();

  // Gate the whole section once, here. Every page below can then assume the
  // actor holds admin.access, and still re-checks its own capability.
  if (!can(actor.role, 'admin.access')) redirect('/login');

  const openInquiries = can(actor.role, 'inquiry.view')
    ? (await getInquiries({}, toDbActor(actor))).filter(
        (i) => i.status === 'new' || i.status === 'whatsapp_initiated',
      ).length
    : 0;

  // Built from capabilities, so a role never sees a link it cannot open.
  const items: NavItem[] = [
    { href: '/admin', label: 'Dashboard', icon: 'dashboard' },
    ...(can(actor.role, 'product.update')
      ? ([{ href: '/admin/products', label: 'Products & SKUs', icon: 'products' }] as NavItem[])
      : []),
    ...(can(actor.role, 'stock.update')
      ? ([{ href: '/admin/stock', label: 'Stock Control', icon: 'stock' }] as NavItem[])
      : []),
    ...(can(actor.role, 'inquiry.view')
      ? ([{
          href: '/admin/inquiries',
          label: 'Inquiries',
          icon: 'inquiries',
          badge: openInquiries,
        }] as NavItem[])
      : []),
    ...(can(actor.role, 'user.manage')
      ? ([{ href: '/admin/users', label: 'Staff & Roles', icon: 'users' }] as NavItem[])
      : []),
    ...(can(actor.role, 'settings.manage')
      ? ([{ href: '/admin/settings', label: 'Settings', icon: 'settings' }] as NavItem[])
      : []),
    ...(can(actor.role, 'audit.view')
      ? ([{ href: '/admin/audit', label: 'Audit Log', icon: 'audit' }] as NavItem[])
      : []),
    ...(can(actor.role, 'profile.manage')
      ? ([{ href: '/admin/profile', label: 'Your Profile', icon: 'profile' }] as NavItem[])
      : []),
  ];

  return (
    <div className="flex min-h-dvh bg-muted/40">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-white/5 bg-steel-950 lg:flex">
        <div className="border-b border-white/5 px-4 py-4 [&_span]:text-white">
          <Logo />
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-3">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-steel-600">
            Portal
          </p>
          <AdminNav items={items} />
        </div>

        <div className="border-t border-white/5 p-3">
          {/* The person's own name is the most natural way in to their account. */}
          <Link
            href="/admin/profile"
            className="mb-2 flex items-center gap-2.5 rounded-md px-3 py-2 transition-colors hover:bg-white/5"
          >
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${ROLE_TONE[actor.role]}`}
            >
              {initials(actor.fullName ?? actor.email ?? 'Guest')}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">
                {actor.fullName ?? actor.email ?? 'Signed out'}
              </p>
              <p className="text-[10px] uppercase tracking-wide text-steel-500">
                {ROLE_LABELS[actor.role]}
                {actor.simulated && ' · simulated'}
              </p>
            </div>
          </Link>
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-steel-400 transition-colors hover:bg-white/5 hover:text-steel-100"
          >
            <ExternalLink className="h-4 w-4 shrink-0 text-steel-500" />
            View storefront
          </Link>
          <SignOutButton />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b bg-background px-4 py-3 lg:hidden">
          <Logo compact />
          <span className="text-sm font-semibold">Admin</span>
          <Badge variant="secondary" className="ml-auto">
            {ROLE_LABELS[actor.role]}
          </Badge>
        </header>

        {/* Mobile nav strip */}
        <div className="sticky top-[57px] z-20 overflow-x-auto border-b bg-steel-950 px-2 py-2 scrollbar-thin lg:hidden">
          <AdminNav items={items} orientation="horizontal" />
        </div>

        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
