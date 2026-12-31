import { Lock } from 'lucide-react';

import { ROLE_LABELS } from '@/lib/permissions';
import type { Role } from '@/lib/types';

/** Shown in place of a control the current role may not use. */
export function PermissionNotice({
  role,
  what,
  inline,
}: {
  role: Role;
  what: string;
  inline?: boolean;
}) {
  if (inline) {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <Lock className="h-3 w-3" />
        Hidden for {ROLE_LABELS[role]}
      </span>
    );
  }

  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-dashed bg-muted/40 p-4">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="text-sm">
        <p className="font-medium">{what} is restricted</p>
        <p className="mt-0.5 text-muted-foreground">
          Your role ({ROLE_LABELS[role]}) does not have this permission. The data is not
          sent to your browser at all — ask an Owner if you need access.
        </p>
      </div>
    </div>
  );
}
