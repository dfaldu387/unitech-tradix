import { redirect } from 'next/navigation';
import { KeyRound, ShieldCheck } from 'lucide-react';

import { PageHeader } from '@/components/admin/page-header';
import { ProfileForm } from '@/components/admin/profile-form';
import { Card, CardContent } from '@/components/ui/card';
import { getActor } from '@/lib/auth';
import { can, ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/lib/permissions';
import { isDbConfigured } from '@/lib/config';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Your profile' };

export default async function ProfilePage() {
  const actor = await getActor();
  if (!can(actor.role, 'profile.manage')) redirect('/admin');

  // A demo-switcher role borrows a real person's identity; editing it here
  // would change their account, so the page refuses rather than pretending.
  const editable = isDbConfigured && !actor.simulated && Boolean(actor.userId);

  return (
    <>
      <PageHeader
        title="Your profile"
        description="Your name, your sign-in email and your password. Your role is set by the Owner and is shown here for reference."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          {editable ? (
            <ProfileForm
              fullName={actor.fullName ?? ''}
              email={actor.email ?? ''}
            />
          ) : (
            <Card>
              <CardContent className="p-5 text-sm">
                <p className="font-medium">This account cannot be edited here</p>
                <p className="mt-1 leading-relaxed text-muted-foreground">
                  {actor.simulated
                    ? 'You are viewing the portal through the Demo Role Switcher, which borrows a real staff member’s identity. Sign in with your own credentials to edit your account.'
                    : 'This build is running on demo data with no database attached, so there is no account to change.'}
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        <aside className="space-y-4">
          <Card>
            <CardContent className="space-y-3 p-5">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Your role
                </p>
                <p className="mt-1 text-sm font-semibold">{ROLE_LABELS[actor.role]}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {ROLE_DESCRIPTIONS[actor.role]}
                </p>
              </div>
              <div className="border-t pt-3">
                <p className="text-xs text-muted-foreground">
                  Only an Owner can change a role. Yours was last confirmed on{' '}
                  {formatDate(new Date().toISOString())}.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start gap-3 p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                <KeyRound className="h-4 w-4 text-muted-foreground" />
              </span>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Changing your password signs you out everywhere else immediately. This
                browser stays signed in.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-start gap-3 p-5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                <ShieldCheck className="h-4 w-4 text-muted-foreground" />
              </span>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Your email is your sign-in name, so changing it asks for your current
                password. Every change here is written to the audit log by the database.
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}
