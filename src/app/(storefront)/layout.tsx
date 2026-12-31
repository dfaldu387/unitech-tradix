import { FloatingWhatsApp } from '@/components/storefront/floating-whatsapp';
import { RfqDrawer } from '@/components/storefront/rfq-drawer';
import { SiteFooter } from '@/components/storefront/site-footer';
import { SiteHeader } from '@/components/storefront/site-header';
import { getActor, toDbActor } from '@/lib/auth';
import { getCategories, getSettings } from '@/lib/data';
import { getGeneralInquiryUrl } from '@/lib/whatsapp';

export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getActor();
  const db = toDbActor(actor);
  const [settings, categories] = await Promise.all([getSettings(db), getCategories(db)]);

  const floatingUrl = settings.floating_whatsapp_enabled
    ? getGeneralInquiryUrl(settings.whatsapp_number, undefined, settings.company_name)
    : '';

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader categories={categories} settings={settings} actor={actor} />
      <main className="flex-1">{children}</main>
      <SiteFooter categories={categories} settings={settings} />

      <RfqDrawer requireBuyerInfo={settings.require_buyer_info} />
      {floatingUrl && (
        <FloatingWhatsApp
          href={floatingUrl}
          label={`Chat with ${settings.company_name} on WhatsApp`}
        />
      )}
    </div>
  );
}
