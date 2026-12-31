'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { changeMyPassword, updateMyProfile } from '@/actions/profile';
import { cn } from '@/lib/utils';

function FieldError({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="text-xs text-destructive">{children}</p>;
}

/**
 * Two independent forms on one page.
 *
 * Kept separate on purpose: saving a corrected name should not require the
 * password fields to be filled in, and changing a password should not quietly
 * resubmit the email alongside it.
 */
export function ProfileForm({
  fullName,
  email,
}: {
  fullName: string;
  email: string;
}) {
  const router = useRouter();

  /* ------------------------------- details ------------------------------- */
  const [name, setName] = React.useState(fullName);
  const [mail, setMail] = React.useState(email);
  const [currentForEmail, setCurrentForEmail] = React.useState('');
  const [detailErrors, setDetailErrors] = React.useState<Record<string, string>>({});
  const [savingDetails, setSavingDetails] = React.useState(false);

  const emailChanged = mail.trim().toLowerCase() !== email.toLowerCase();
  const detailsDirty = name.trim() !== fullName || emailChanged;

  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    setSavingDetails(true);
    setDetailErrors({});
    const res = await updateMyProfile({
      full_name: name,
      email: mail,
      current_password: currentForEmail || undefined,
    });
    setSavingDetails(false);

    if (!res.ok) {
      if (res.fieldErrors) {
        setDetailErrors(
          Object.fromEntries(
            Object.entries(res.fieldErrors).map(([k, v]) => [k, v?.[0] ?? '']),
          ),
        );
      }
      toast.error(res.error);
      return;
    }
    setCurrentForEmail('');
    toast.success('Your details are saved.');
    router.refresh();
  }

  /* ------------------------------- password ------------------------------ */
  const [current, setCurrent] = React.useState('');
  const [next, setNext] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [pwErrors, setPwErrors] = React.useState<Record<string, string>>({});
  const [savingPw, setSavingPw] = React.useState(false);

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setSavingPw(true);
    setPwErrors({});
    const res = await changeMyPassword({
      current_password: current,
      new_password: next,
      confirm_password: confirm,
    });
    setSavingPw(false);

    if (!res.ok) {
      if (res.fieldErrors) {
        setPwErrors(
          Object.fromEntries(
            Object.entries(res.fieldErrors).map(([k, v]) => [k, v?.[0] ?? '']),
          ),
        );
      }
      toast.error(res.error);
      return;
    }
    setCurrent('');
    setNext('');
    setConfirm('');
    toast.success('Password changed. Other devices have been signed out.');
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Your details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveDetails} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="full_name">Full name</Label>
                <Input
                  id="full_name"
                  name="full_name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  aria-invalid={!!detailErrors.full_name}
                />
                <FieldError>{detailErrors.full_name}</FieldError>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Sign-in email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={mail}
                  onChange={(e) => setMail(e.target.value)}
                  autoComplete="email"
                  aria-invalid={!!detailErrors.email}
                />
                <FieldError>{detailErrors.email}</FieldError>
              </div>
            </div>

            {emailChanged && (
              <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <Label htmlFor="current_for_email" className="text-amber-900">
                  Current password
                </Label>
                <p className="text-xs leading-relaxed text-amber-800">
                  Your email is how you sign in, so confirm it is you. You will sign in
                  with <strong>{mail.trim()}</strong> from now on.
                </p>
                <Input
                  id="current_for_email"
                  type="password"
                  value={currentForEmail}
                  onChange={(e) => setCurrentForEmail(e.target.value)}
                  autoComplete="current-password"
                  className="bg-background"
                  required
                />
              </div>
            )}

            <div className="flex items-center gap-3">
              <Button type="submit" disabled={savingDetails || !detailsDirty}>
                {savingDetails ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Save details
              </Button>
              {!detailsDirty && (
                <span className="text-xs text-muted-foreground">Nothing changed yet.</span>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={savePassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="current_password">Current password</Label>
              <Input
                id="current_password"
                type="password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                autoComplete="current-password"
                aria-invalid={!!pwErrors.current_password}
              />
              <FieldError>{pwErrors.current_password}</FieldError>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new_password">New password</Label>
                <Input
                  id="new_password"
                  type="password"
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                  autoComplete="new-password"
                  aria-invalid={!!pwErrors.new_password}
                  aria-describedby="new_password_hint"
                />
                <p
                  id="new_password_hint"
                  className={cn(
                    'text-xs',
                    next && next.length < 10 ? 'text-destructive' : 'text-muted-foreground',
                  )}
                >
                  At least 10 characters.
                </p>
                <FieldError>{pwErrors.new_password}</FieldError>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirm_password">Confirm new password</Label>
                <Input
                  id="confirm_password"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  aria-invalid={!!pwErrors.confirm_password}
                />
                <FieldError>{pwErrors.confirm_password}</FieldError>
              </div>
            </div>

            <Button
              type="submit"
              disabled={savingPw || !current || !next || !confirm}
              variant="secondary"
            >
              {savingPw ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Change password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
