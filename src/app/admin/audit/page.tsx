import { redirect } from 'next/navigation';
import { FileSearch, ShieldCheck } from 'lucide-react';

import { EmptyState } from '@/components/admin/empty-state';
import { PageHeader } from '@/components/admin/page-header';
import { Badge } from '@/components/ui/badge';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { getActor, toDbActor } from '@/lib/auth';
import { getAuditLogs } from '@/lib/data';
import { can, ROLE_LABELS } from '@/lib/permissions';
import { formatDate } from '@/lib/utils';

export const metadata = { title: 'Audit Log' };

const ROLE_VARIANT = {
  owner: 'accent',
  sales: 'info',
  warehouse: 'success',
  buyer: 'neutral',
  guest: 'neutral',
} as const;

/**
 * Turns a machine action into a label an owner can scan.
 *
 * Database triggers emit combined actions when one save moved several things at
 * once — `product.price+stock.update` — so the product cases are built from the
 * parts rather than matched as whole strings.
 */
function describe(action: string) {
  if (action.includes('delete')) return { label: 'Deleted', tone: 'danger' as const };

  if (action.startsWith('product.')) {
    const parts = action.split('.')[1]?.split('+') ?? [];
    const words = parts
      .map((p) => ({ price: 'Price', stock: 'Stock', published: 'Visibility' }[p] ?? p))
      .filter(Boolean);
    if (words.length) {
      return {
        label: `${words.join(' + ')} changed`,
        tone: (parts.includes('price') ? 'accent' : 'success') as 'accent' | 'success',
      };
    }
  }

  // user.role+active.update, user.name+email.update, user.password.update …
  if (action.startsWith('user.')) {
    const parts = action.split('.')[1]?.split('+') ?? [];
    const words = parts
      .map((p) => ({
        role: 'Role', active: 'Access', name: 'Name', email: 'Email', password: 'Password',
      }[p] ?? p))
      .filter(Boolean);
    return {
      label: words.length ? `${words.join(' + ')} changed` : 'Account',
      tone: 'warning' as const,
    };
  }
  if (action.startsWith('settings')) return { label: 'Settings', tone: 'info' as const };
  if (action.includes('import')) return { label: 'Bulk import', tone: 'info' as const };
  return { label: action.replace(/\./g, ' '), tone: 'neutral' as const };
}

/** Renders a before→after pair compactly, skipping keys that did not move. */
function Delta({
  before, after,
}: {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}) {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])]
    .filter((k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]));

  if (keys.length === 0) return <span className="text-xs text-muted-foreground">—</span>;

  return (
    <div className="space-y-0.5">
      {keys.slice(0, 4).map((k) => (
        <p key={k} className="font-mono text-[11px] leading-snug">
          <span className="text-muted-foreground">{k}: </span>
          <span className="text-destructive/80 line-through">
            {format(before?.[k])}
          </span>
          <span className="mx-1 text-muted-foreground">→</span>
          <span className="font-medium text-emerald-700">{format(after?.[k])}</span>
        </p>
      ))}
      {keys.length > 4 && (
        <p className="text-[11px] text-muted-foreground">+{keys.length - 4} more</p>
      )}
    </div>
  );
}

function format(v: unknown) {
  if (v === null || v === undefined || v === '') return '∅';
  if (typeof v === 'boolean') return v ? 'on' : 'off';
  return String(v);
}

export default async function AuditPage() {
  const actor = await getActor();
  if (!can(actor.role, 'audit.view')) redirect('/admin');

  const logs = await getAuditLogs(200, toDbActor(actor));

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Who changed a price, a stock level or a permission, and when. Append-only — the database has no UPDATE or DELETE path for this table."
      />

      {logs.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="Nothing recorded yet"
          description="Price, stock, role and settings changes will appear here as soon as they happen."
        />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[150px]">When</TableHead>
                <TableHead className="w-[200px]">Who</TableHead>
                <TableHead className="w-[140px]">Action</TableHead>
                <TableHead className="min-w-[220px]">Record</TableHead>
                <TableHead>Change</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => {
                const meta = describe(log.action);
                return (
                  <TableRow key={log.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      {formatDate(log.created_at, true)}
                    </TableCell>
                    <TableCell>
                      <p className="truncate text-xs font-medium">{log.actor_email}</p>
                      <Badge variant={ROLE_VARIANT[log.actor_role]} className="mt-1">
                        {ROLE_LABELS[log.actor_role]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={meta.tone}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell>
                      <p className="line-clamp-2 text-xs font-medium">
                        {log.entity_label ?? log.entity_id ?? log.entity}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{log.entity}</p>
                    </TableCell>
                    <TableCell>
                      <Delta before={log.before} after={log.after} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <div className="flex items-start gap-2 border-t bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Price, stock and role changes are written by database triggers, not by the
              application — so a direct SQL edit outside this portal is recorded too.
            </span>
          </div>
        </div>
      )}
    </>
  );
}
