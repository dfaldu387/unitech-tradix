import { redirect } from 'next/navigation';
import { UserPlus } from 'lucide-react';

import { PageHeader } from '@/components/admin/page-header';
import { UsersTable } from '@/components/admin/users-table';
import { Card, CardContent } from '@/components/ui/card';
import { getActor, toDbActor } from '@/lib/auth';
import { getUsers } from '@/lib/data';
import { can } from '@/lib/permissions';
import { isDbConfigured } from '@/lib/config';

export const metadata = { title: 'Staff & Roles' };

export default async function UsersPage() {
  const actor = await getActor();
  if (!can(actor.role, 'user.manage')) redirect('/admin');

  const users = await getUsers(toDbActor(actor));

  return (
    <>
      <PageHeader
        title="Staff & Roles"
        description="Who can do what inside the portal. Changes apply in the interface and in the database’s row-level security at the same time. Your own name, email and password live under Your Profile."
      />

      <UsersTable users={users} currentUserId={actor.userId} />

      <Card className="mt-6">
        <CardContent className="flex items-start gap-3 p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
            <UserPlus className="h-4 w-4 text-muted-foreground" />
          </span>
          <div className="text-sm">
            <p className="font-medium">Adding a new staff member</p>
            <p className="mt-1 leading-relaxed text-muted-foreground">
              {isDbConfigured ? (
                <>
                  Create the account from the server with{' '}
                  <code className="rounded bg-muted px-1 py-0.5 text-xs">
                    npm run db:passwd &lt;email&gt;
                  </code>
                  , which sets a password and prints it once. New accounts start as a{' '}
                  <strong>Buyer</strong>; promote them to Sales, Warehouse or Owner above.
                  Once the account exists, use <strong>Edit</strong> on its row to correct
                  the name or email, or to set a new password when someone is locked out —
                  the command line is only needed to bring an account into being.
                </>
              ) : (
                <>
                  This build is running on demo data, so accounts cannot be created.
                  Set <code className="rounded bg-muted px-1 py-0.5 text-xs">DATABASE_URL</code>{' '}
                  and run <code className="rounded bg-muted px-1 py-0.5 text-xs">npm run setup</code>{' '}
                  to use a real database.
                </>
              )}
            </p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
