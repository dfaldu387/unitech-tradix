import Link from 'next/link';
import { ArrowRight, FileCheck2, MessageCircle, ScrollText, Timer } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { CategoryShowcase } from '@/components/storefront/category-showcase';
import { Hero } from '@/components/storefront/hero';
import { ProductCard } from '@/components/storefront/product-card';
import { getActor, toDbActor } from '@/lib/auth';
import { getCategories, getProducts, getSettings } from '@/lib/data';
import { getGeneralInquiryUrl } from '@/lib/whatsapp';

export default async function HomePage() {
  const actor = await getActor();
  const db = toDbActor(actor);
  const [settings, categories, { items: featured, total }] = await Promise.all([
    getSettings(db),
    getCategories(db),
    getProducts({ perPage: 8, sort: 'relevance' }, db),
  ]);

  const whatsappUrl = getGeneralInquiryUrl(
    settings.whatsapp_number,
    undefined,
    settings.company_name,
  );

  return (
    <>
      <Hero whatsappUrl={whatsappUrl} skuCount={total} />

      <CategoryShowcase categories={categories} />

      {/* ------------------------------ Featured ----------------------------- */}
      <section className="border-t bg-muted/30">
        <div className="container py-16">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Moving fastest this month
              </h2>
              <p className="mt-2 text-muted-foreground">
                The grades our fabrication customers reorder most.
              </p>
            </div>
            <Button asChild variant="outline" className="hidden shrink-0 sm:inline-flex">
              <Link href="/products">
                View all {total} SKUs
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                settings={settings}
                role={actor.role}
              />
            ))}
          </div>

          <div className="mt-8 sm:hidden">
            <Button asChild variant="outline" className="w-full">
              <Link href="/products">View all {total} SKUs</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* ------------------------------ How it works ------------------------- */}
      <section className="container py-16">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          How buying from us works
        </h2>
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {[
            {
              icon: ScrollText,
              step: '01',
              title: 'Pick your grade and size',
              body: 'Filter by AWS classification, diameter and pack weight. Technical datasheets sit on every product page.',
            },
            {
              icon: MessageCircle,
              step: '02',
              title: 'Send one WhatsApp enquiry',
              body: 'Add several SKUs to the RFQ cart and send them together. Your enquiry reaches our sales desk the moment you tap.',
            },
            {
              icon: FileCheck2,
              step: '03',
              title: 'Get price, stock and GST invoice',
              body: 'We confirm availability and ex-works price, raise a GST invoice and dispatch from Rajkot.',
            },
          ].map(({ icon: Icon, step, title, body }) => (
            <div key={step} className="relative rounded-xl border bg-card p-6">
              <span className="tnum absolute right-5 top-5 text-3xl font-bold text-muted/70">
                {step}
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-steel-900 text-white">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-semibold tracking-tight">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------ CTA band ----------------------------- */}
      <section className="border-y bg-steel-900 text-white">
        <div className="container flex flex-col items-start justify-between gap-6 py-12 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              Need a price on a bulk requirement?
            </h2>
            <p className="mt-2 flex items-center gap-2 text-steel-300">
              <Timer className="h-4 w-4 text-ember-500" />
              Send your list on WhatsApp — most quotes go out the same working day.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            {whatsappUrl && (
              <Button asChild size="lg" variant="whatsapp">
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle className="h-4 w-4" />
                  Message sales desk
                </a>
              </Button>
            )}
            <Button asChild size="lg" variant="outline" className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link href="/products">Browse catalogue</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
