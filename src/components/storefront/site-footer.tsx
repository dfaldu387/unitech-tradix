import Link from 'next/link';
import { Mail, MapPin, Phone } from 'lucide-react';

import { Logo } from './logo';
import { formatPhoneForDisplay } from '@/lib/whatsapp';
import type { CategoryWithCount, SiteSettings } from '@/lib/types';

export function SiteFooter({
  categories,
  settings,
}: {
  categories: CategoryWithCount[];
  settings: SiteSettings;
}) {
  return (
    <footer className="mt-20 border-t bg-steel-950 text-steel-300">
      <div className="container grid gap-10 py-12 md:grid-cols-4">
        <div className="space-y-4 md:col-span-2">
          <div className="[&_span]:text-white">
            <Logo />
          </div>
          <p className="max-w-sm text-sm leading-relaxed text-steel-400">
            Bulk supplier of welding electrodes, MIG and TIG filler wire and shop-floor
            consumables to fabricators, OEMs and engineering workshops across India.
          </p>
          <div className="space-y-1.5 text-sm">
            <a
              href={`tel:+${settings.whatsapp_number}`}
              className="flex items-center gap-2 hover:text-ember-400"
            >
              <Phone className="h-3.5 w-3.5" />
              {formatPhoneForDisplay(settings.whatsapp_number)}
            </a>
            <p className="flex items-center gap-2 text-steel-400">
              <Mail className="h-3.5 w-3.5" />
              sales@unitechtradex.com
            </p>
            <p className="flex items-start gap-2 text-steel-400">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Industrial Estate, Rajkot, Gujarat, India
            </p>
          </div>
        </div>

        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white">
            Categories
          </h3>
          <ul className="space-y-2 text-sm">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/products?category=${c.slug}`} className="hover:text-ember-400">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white">
            Company
          </h3>
          <ul className="space-y-2 text-sm">
            <li><Link href="/products" className="hover:text-ember-400">Full catalogue</Link></li>
            <li><Link href="/login" className="hover:text-ember-400">Staff login</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="container flex flex-col items-center justify-between gap-2 py-5 text-xs text-steel-500 sm:flex-row">
          <p>&copy; {new Date().getFullYear()} {settings.company_name}. All rights reserved.</p>
          <p>Prices are indicative and exclusive of GST unless stated otherwise.</p>
        </div>
      </div>
    </footer>
  );
}
