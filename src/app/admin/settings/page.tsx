import { redirect } from 'next/navigation';

import { BulkImporter } from '@/components/admin/bulk-importer';
import { PageHeader } from '@/components/admin/page-header';
import { SettingsForm } from '@/components/admin/settings-form';
import { SettingsTabs } from '@/components/admin/settings-tabs';
import { getActor, toDbActor } from '@/lib/auth';
import { getSettings } from '@/lib/data';
import { can } from '@/lib/permissions';

export const metadata = { title: 'Settings' };

type SearchParams = Promise<{ tab?: string }>;

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const actor = await getActor();
  if (!can(actor.role, 'settings.manage')) redirect('/admin');

  const { tab } = await searchParams;
  const settings = await getSettings(toDbActor(actor));

  return (
    <>
      <PageHeader
        title="Settings"
        description="Owner-only controls. Everything here changes what buyers see on the public storefront the moment you save."
      />
      <SettingsTabs
        defaultTab={tab === 'import' ? 'import' : 'general'}
        general={<SettingsForm settings={settings} />}
        importer={<BulkImporter />}
      />
    </>
  );
}
