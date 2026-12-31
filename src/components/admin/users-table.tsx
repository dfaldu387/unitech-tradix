'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { setUserActive, setUserRole } from '@/actions/users';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '@/lib/permissions';
import { ROLES, type Role, type UserRecord } from '@/lib/types';
import { formatDate, initials } from '@/lib/utils';

const TONE: Record<Role, string> = {
  owner: 'bg-ember-500',
  sales: 'bg-sky-600',
  warehouse: 'bg-emerald-600',
  buyer: 'bg-slate-500',
  guest: 'bg-slate-400',
};

export function UsersTable({
  users,
  currentUserId,
}: {
  users: UserRecord[];
  currentUserId: string | null;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  function changeRole(user: UserRecord, role: Role) {
    setBusyId(user.id);
    void (async () => {
      const res = await setUserRole({ id: user.id, role });
      setBusyId(null);
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(`${user.email} is now ${ROLE_LABELS[role]}`);
      router.refresh();
    })();
  }

  function toggleActive(user: UserRecord, is_active: boolean) {
    setBusyId(user.id);
    void (async () => {
      const res = await setUserActive({ id: user.id, is_active });
      setBusyId(null);
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(is_active ? 'Account activated' : 'Account deactivated');
      router.refresh();
    })();
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[240px]">Person</TableHead>
            <TableHead className="w-[180px]">Role</TableHead>
            <TableHead className="hidden md:table-cell">Permissions</TableHead>
            <TableHead className="w-[110px]">Active</TableHead>
            <TableHead className="hidden w-[130px] text-right lg:table-cell">Added</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {users.map((user) => {
            const busy = busyId === user.id;
            const isSelf = user.id === currentUserId;

            return (
              <TableRow key={user.id} className={busy ? 'opacity-60' : ''}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${TONE[user.role]}`}
                    >
                      {initials(user.full_name ?? user.email)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {user.full_name ?? '—'}
                        {isSelf && (
                          <span className="ml-1.5 text-[10px] font-normal uppercase tracking-wide text-muted-foreground">
                            you
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                    </div>
                  </div>
                </TableCell>

                <TableCell>
                  <Select
                    value={user.role}
                    onValueChange={(v) => changeRole(user, v as Role)}
                    disabled={busy}
                  >
                    <SelectTrigger className="h-8 text-xs" aria-label={`Role for ${user.email}`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.filter((r) => r !== 'guest').map((r) => (
                        <SelectItem key={r} value={r} className="text-xs">
                          {ROLE_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>

                <TableCell className="hidden md:table-cell">
                  <p className="max-w-md text-xs text-muted-foreground">
                    {ROLE_DESCRIPTIONS[user.role]}
                  </p>
                </TableCell>

                <TableCell>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={user.is_active}
                      onCheckedChange={(v) => toggleActive(user, v)}
                      disabled={busy}
                      aria-label={`${user.is_active ? 'Deactivate' : 'Activate'} ${user.email}`}
                    />
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />}
                    {!user.is_active && <Badge variant="neutral">Off</Badge>}
                  </div>
                </TableCell>

                <TableCell className="hidden whitespace-nowrap text-right text-xs text-muted-foreground lg:table-cell">
                  {formatDate(user.created_at)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <div className="flex items-start gap-2 border-t bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          A role change takes effect on the person’s next request and is written to the audit
          log by the database itself. The last active Owner cannot be demoted or deactivated —
          the database refuses it, so the business can never lock itself out.
        </span>
      </div>
    </div>
  );
}
