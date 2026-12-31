'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3, FileSearch, MessageSquare, Package, Settings, UserCircle, Users, Warehouse,
  type LucideIcon,
} from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * Icons are referenced by name, not passed as components.
 *
 * A Lucide icon is a forwardRef object, and React cannot serialise one across
 * the server/client boundary — so the Server Component that builds the nav
 * sends plain strings and this module resolves them.
 */
const ICONS = {
  dashboard: BarChart3,
  products: Package,
  stock: Warehouse,
  inquiries: MessageSquare,
  users: Users,
  settings: Settings,
  audit: FileSearch,
  profile: UserCircle,
} satisfies Record<string, LucideIcon>;

export type NavIcon = keyof typeof ICONS;

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  badge?: number;
}

export function AdminNav({
  items,
  orientation = 'vertical',
}: {
  items: NavItem[];
  orientation?: 'vertical' | 'horizontal';
}) {
  const pathname = usePathname();
  const horizontal = orientation === 'horizontal';

  return (
    <nav
      className={cn(horizontal ? 'flex min-w-max gap-1' : 'space-y-0.5')}
      aria-label="Admin sections"
    >
      {items.map(({ href, label, icon, badge }) => {
        const Icon = ICONS[icon];
        const active = href === '/admin' ? pathname === '/admin' : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'group flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors',
              horizontal && 'shrink-0 whitespace-nowrap',
              active
                ? 'bg-white/10 font-medium text-white'
                : 'text-steel-400 hover:bg-white/5 hover:text-steel-100',
            )}
          >
            <Icon
              className={cn(
                'h-4 w-4 shrink-0',
                active ? 'text-ember-500' : 'text-steel-500 group-hover:text-steel-300',
              )}
            />
            <span className={cn(!horizontal && 'flex-1 truncate')}>{label}</span>
            {badge != null && badge > 0 && (
              <span className="tnum rounded-full bg-ember-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
