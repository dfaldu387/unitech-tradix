import Link from 'next/link';
import { ArrowRight, BadgeCheck, MessageCircle, Package, Truck } from 'lucide-react';

import { Button } from '@/components/ui/button';

const STATS = [
  {
    icon: BadgeCheck,
    value: 'AWS / IS',
    label: 'Certified grades',
    hint: 'E6013 · E7018 · ER70S-6 · ER308L',
  },
  {
    icon: Package,
    value: 'Bulk',
    label: 'Tonne-scale supply',
    hint: 'Container stock, allocation on request',
  },
  {
    icon: Truck,
    value: 'Pan-India',
    label: 'Dispatch',
    hint: 'Ex-Rajkot, 24–72h to most metros',
  },
];

export function Hero({
  whatsappUrl,
  skuCount,
}: {
  whatsappUrl: string;
  skuCount: number;
}) {
  return (
    <section className="relative overflow-hidden border-b bg-steel-950 text-white">
      <div className="bg-grid-dark absolute inset-0 opacity-70" aria-hidden="true" />
      {/* Arc glow — the welding reference, kept to one quiet gradient */}
      <div
        className="absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full bg-ember-500/20 blur-[100px]"
        aria-hidden="true"
      />
      <div
        className="absolute -bottom-32 left-1/4 h-[320px] w-[320px] rounded-full bg-sky-500/10 blur-[100px]"
        aria-hidden="true"
      />

      <div className="container relative py-16 lg:py-24">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium tracking-wide text-steel-200">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ember-500" />
            {skuCount} SKUs in stock · Welding Electrodes · MIG · TIG · Consumables
          </span>

          <h1 className="mt-5 text-balance text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
            Welding consumables,
            <span className="block text-ember-500">quoted in minutes.</span>
          </h1>

          <p className="mt-5 max-w-xl text-pretty text-base leading-relaxed text-steel-300 sm:text-lg">
            Unitech Tradex supplies fabricators, OEMs and engineering workshops with
            certified electrodes and filler wire in bulk. Pick your grade and diameter,
            send one WhatsApp message, get price and stock the same day.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="xl" variant="accent" className="shadow-lg shadow-ember-900/30">
              <Link href="/products">
                Browse Catalog
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            {whatsappUrl && (
              <Button asChild size="xl" variant="whatsapp">
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" />
                  Quick WhatsApp Inquiry
                </a>
              </Button>
            )}
          </div>
        </div>

        <dl className="mt-14 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-3">
          {STATS.map(({ icon: Icon, value, label, hint }) => (
            <div key={label} className="bg-steel-950/80 p-5 backdrop-blur">
              <Icon className="h-5 w-5 text-ember-500" />
              <dt className="mt-3 text-xl font-bold tracking-tight text-white">{value}</dt>
              <dd className="text-sm font-medium text-steel-200">{label}</dd>
              <dd className="mt-1 text-xs text-steel-400">{hint}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
