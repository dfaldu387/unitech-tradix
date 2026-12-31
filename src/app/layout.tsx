import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Toaster } from 'sonner';

import './globals.css';
import { DemoRoleSwitcher } from '@/components/demo-role-switcher';
import { RfqProvider } from '@/components/storefront/rfq-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { getActor } from '@/lib/auth';
import { COMPANY_NAME, SITE_URL, isDemoMode } from '@/lib/config';
import { cn } from '@/lib/utils';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${COMPANY_NAME} — Welding Electrodes, MIG & TIG Wire, Industrial Consumables`,
    template: `%s | ${COMPANY_NAME}`,
  },
  description:
    'Bulk supplier of welding electrodes (E6013, E7018), MIG wire (ER70S-6), TIG filler rods (ER308L, ER316L) and shop-floor consumables. GST invoicing, pan-India dispatch, instant WhatsApp quotes.',
  keywords: [
    'welding electrodes', 'E6013', 'E7018', 'MIG wire', 'ER70S-6', 'TIG wire',
    'ER308L', 'ER316L', 'welding consumables', 'industrial supplier India',
  ],
  openGraph: {
    type: 'website',
    siteName: COMPANY_NAME,
    title: `${COMPANY_NAME} — Industrial Welding Supply`,
    description:
      'Welding electrodes, MIG & TIG wire and consumables in bulk. Request a quote on WhatsApp in seconds.',
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#1a2029',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={cn(
          inter.variable,
          mono.variable,
          'min-h-dvh font-sans',
          // Keep the demo bar from covering page content.
          isDemoMode && 'pb-14',
        )}
      >
        <TooltipProvider delayDuration={200}>
          <RfqProvider>
            {children}
            {isDemoMode && (
              <DemoRoleSwitcher currentRole={actor.role} simulated={actor.simulated} />
            )}
          </RfqProvider>
        </TooltipProvider>
        <Toaster
          position="bottom-center"
          richColors
          closeButton
          toastOptions={{ className: 'font-sans' }}
        />
      </body>
    </html>
  );
}
