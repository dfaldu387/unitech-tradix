import { redirect } from 'next/navigation';

import { InquiryPipeline } from '@/components/admin/inquiry-pipeline';
import { PageHeader } from '@/components/admin/page-header';
import { getActor, toDbActor } from '@/lib/auth';
import { getInquiries } from '@/lib/data';
import { can } from '@/lib/permissions';

export const metadata = { title: 'Inquiries' };

export default async function InquiriesPage() {
  const actor = await getActor();
  if (!can(actor.role, 'inquiry.view')) redirect('/admin');

  const inquiries = await getInquiries({}, toDbActor(actor));

  return (
    <>
      <PageHeader
        title="Inquiry pipeline"
        description="New → WhatsApp Initiated → Quoted → Won / Lost. Leads are captured the instant a buyer taps, even if they never press send in WhatsApp."
      />
      <InquiryPipeline inquiries={inquiries} canDelete={can(actor.role, 'inquiry.delete')} />
    </>
  );
}
