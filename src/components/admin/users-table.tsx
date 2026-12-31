'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, Pencil, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { resetUserPassword, setUserActive, setUserProfile, setUserRole } from '@/actions/users';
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
  const [editing, setEditing] = React.useState<UserRecord | null>(null);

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
    <>
    <div className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[240px]">Person</TableHead>
            <TableHead className="w-[180px]">Role</TableHead>
            <TableHead className="hidden md:table-cell">Permissions</TableHead>
            <TableHead className="w-[110px]">Active</TableHead>
            <TableHead className="hidden w-[130px] text-right lg:table-cell">Added</TableHead>
            <TableHead className="w-[90px] text-right">Edit</TableHead>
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

                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setEditing(user)}
                    aria-label={`Edit ${user.email}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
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

    <EditUserDialog
      user={editing}
      isSelf={editing?.id === currentUserId}
      onClose={() => setEditing(null)}
      onSaved={() => { setEditing(null); router.refresh(); }}
    />
    </>
  );
}

/**
 * Owner-side account editing: correct a name or email, or set a password for
 * someone who is locked out.
 *
 * Your own password is not settable here — /admin/profile asks for the current
 * one first, and that check is what keeps a stolen session from taking the
 * account over. The field is hidden rather than disabled so the reason can be
 * stated plainly.
 */
function EditUserDialog({
  user,
  isSelf,
  onClose,
  onSaved,
}: {
  user: UserRecord | null;
  isSelf: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  // Re-seed the fields each time a different person is opened.
  React.useEffect(() => {
    if (!user) return;
    setName(user.full_name ?? '');
    setEmail(user.email);
    setPassword('');
  }, [user]);

  if (!user) return null;

  async function save() {
    if (!user) return;
    setBusy(true);

    const details = await setUserProfile({ id: user.id, full_name: name, email });
    if (!details.ok) { setBusy(false); toast.error(details.error); return; }

    if (password) {
      const pw = await resetUserPassword({ id: user.id, new_password: password });
      if (!pw.ok) { setBusy(false); toast.error(pw.error); return; }
      toast.success(`Saved. ${user.email} has been signed out of every device.`);
    } else {
      toast.success('Account updated.');
    }

    setBusy(false);
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Edit account</DialogTitle>
          <DialogDescription>
            {ROLE_LABELS[user.role]} · added {formatDate(user.created_at)}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-name">Full name</Label>
            <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-email">Sign-in email</Label>
            <Input
              id="edit-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {isSelf ? (
            <p className="rounded-lg border border-dashed p-3 text-xs leading-relaxed text-muted-foreground">
              To change your own password, open <strong>Your Profile</strong>. It asks for
              your current password first, which is what stops someone with your session
              from locking you out.
            </p>
          ) : (
            <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <Label htmlFor="edit-password" className="flex items-center gap-1.5 text-amber-900">
                <KeyRound className="h-3.5 w-3.5" />
                Set a new password (optional)
              </Label>
              <Input
                id="edit-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leave blank to keep the current one"
                autoComplete="new-password"
                className="bg-background"
              />
              <p className="text-xs leading-relaxed text-amber-800">
                At least 10 characters. Saving one signs {user.full_name ?? user.email} out
                of every device, and you will need to tell them the new password yourself.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button onClick={save} disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
