import Link from 'next/link';
import { ChevronDown, LayoutDashboard, LogIn, Menu, Phone } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from '@/components/ui/sheet';
import { Logo } from './logo';
import { RfqCartButton } from './rfq-drawer';
import { SearchBar } from './search-bar';
import { homePathFor, isStaff } from '@/lib/permissions';
import { formatPhoneForDisplay } from '@/lib/whatsapp';
import type { Actor } from '@/lib/auth';
import type { CategoryWithCount, SiteSettings } from '@/lib/types';

export function SiteHeader({
  categories,
  settings,
  actor,
}: {
  categories: CategoryWithCount[];
  settings: SiteSettings;
  actor: Actor;
}) {
  const staff = isStaff(actor.role);
  // Same destination the sign-in redirect uses, so the header never sends a
  // warehouse user to a dashboard when their screen is stock control.
  const adminHref = homePathFor(actor.role);

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      {/* Utility strip */}
      <div className="hidden border-b bg-steel-900 text-steel-100 lg:block">
        <div className="container flex h-8 items-center justify-between text-[11px]">
          <p className="tracking-wide">
            Bulk supply of welding electrodes, MIG &amp; TIG wire and consumables · GST invoicing · Pan-India dispatch
          </p>
          <a
            href={`tel:+${settings.whatsapp_number}`}
            className="flex items-center gap-1.5 font-medium hover:text-ember-400"
          >
            <Phone className="h-3 w-3" />
            {formatPhoneForDisplay(settings.whatsapp_number)}
          </a>
        </div>
      </div>

      <div className="container flex h-16 items-center gap-3">
        {/* Mobile nav */}
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[290px]">
            <SheetHeader>
              <SheetTitle className="text-left">
                <Logo />
              </SheetTitle>
            </SheetHeader>
            <nav className="flex-1 space-y-1 p-3">
              <Link
                href="/products"
                className="block rounded-md px-3 py-2 text-sm font-medium hover:bg-secondary"
              >
                All Products
              </Link>
              {categories.map((c) => (
                <Link
                  key={c.id}
                  href={`/products?category=${c.slug}`}
                  className="flex items-center justify-between rounded-md px-3 py-2 text-sm hover:bg-secondary"
                >
                  {c.name}
                  <span className="tnum text-xs text-muted-foreground">{c.sku_count}</span>
                </Link>
              ))}
              <div className="my-2 h-px bg-border" />
              <Link
                href={staff ? adminHref : '/login'}
                className="block rounded-md px-3 py-2 text-sm font-medium hover:bg-secondary"
              >
                {staff ? 'Admin Portal' : 'Staff Login'}
              </Link>
            </nav>
          </SheetContent>
        </Sheet>

        <Logo className="shrink-0" />

        {/* Category dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="hidden shrink-0 lg:inline-flex">
              Categories
              <ChevronDown className="h-4 w-4 opacity-60" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            <DropdownMenuLabel>Shop by category</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {categories.map((c) => (
              <DropdownMenuItem key={c.id} asChild>
                <Link href={`/products?category=${c.slug}`} className="justify-between">
                  {c.name}
                  <span className="tnum text-xs text-muted-foreground">{c.sku_count} SKUs</span>
                </Link>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/products" className="font-medium">View full catalogue</Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Sticky search */}
        <div className="hidden min-w-0 flex-1 md:block">
          <SearchBar />
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <RfqCartButton />
          {staff ? (
            <Button asChild size="sm">
              <Link href={adminHref}>
                <LayoutDashboard className="h-4 w-4" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline" size="sm">
              <Link href="/login">
                <LogIn className="h-4 w-4" />
                <span className="hidden sm:inline">Staff Login</span>
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Mobile search row */}
      <div className="container pb-3 md:hidden">
        <SearchBar />
      </div>
    </header>
  );
}
