import Link from 'next/link';
import {
  ArrowRight, Boxes, CheckCircle2, CircleDashed, MessageSquare,
  Package, TrendingUp, TriangleAlert,
} from 'lucide-react';

import { EmptyState } from '@/components/admin/empty-state';
import { PageHeader } from '@/components/admin/page-header';
import { StatCard } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { getActor, toDbActor } from '@/lib/auth';
import { getDashboardStats } from '@/lib/data';
import { can, ROLE_LABELS } from '@/lib/permissions';
import { INQUIRY_STATUSES, type InquiryStatus } from '@/lib/types';
import { formatNumber, relativeTime } from '@/lib/utils';

export const metadata = { title: 'Dashboard' };

const STATUS_META: Record<InquiryStatus, { label: string; variant: 'info' | 'warning' | 'accent' | 'success' | 'neutral' }> = {
  new: { label: 'New', variant: 'info' },
  whatsapp_initiated: { label: 'WhatsApp Initiated', variant: 'warning' },
  quoted: { label: 'Quoted', variant: 'accent' },
  won: { label: 'Won', variant: 'success' },
  lost: { label: 'Lost', variant: 'neutral' },
};

export default async function AdminDashboard() {
  const actor = await getActor();
  const stats = await getDashboardStats(toDbActor(actor));

  const seesInquiries = can(actor.role, 'inquiry.view');
  const seesStock = can(actor.role, 'stock.update') || can(actor.role, 'product.update');

  return (
    <>
      <PageHeader
        title={`Good to see you${actor.fullName ? `, ${actor.fullName.split(' ')[0]}` : ''}`}
        description={`Signed in as ${ROLE_LABELS[actor.role]}. This dashboard shows only what your role is permitted to see.`}
        actions={
          can(actor.role, 'product.create') ? (
            <Button asChild>
              <Link href="/admin/products/new">
                <Package className="h-4 w-4" />
                Add SKU
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total SKUs"
          value={formatNumber(stats.totalSkus)}
          hint={`${stats.publishedSkus} published`}
          icon={Boxes}
        />
        <StatCard
          label="Low stock"
          value={formatNumber(stats.lowStock)}
          hint="Needs a reorder decision"
          icon={TriangleAlert}
          tone="warning"
        />
        <StatCard
          label="On order"
          value={formatNumber(stats.onOrder)}
          hint="Awaiting inbound container"
          icon={CircleDashed}
          tone="info"
        />
        {seesInquiries ? (
          <StatCard
            label="Open inquiries"
            value={formatNumber(stats.inquiriesNew)}
            hint={`${stats.inquiriesTotal} total · ${stats.inquiriesWon} won`}
            icon={MessageSquare}
            tone="accent"
          />
        ) : (
          <StatCard
            label="Your remit"
            value="Stock"
            hint="Status and quantity updates"
            icon={Package}
          />
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Pipeline */}
        {seesInquiries && (
          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Inquiry pipeline</CardTitle>
              <Button asChild variant="ghost" size="sm">
                <Link href="/admin/inquiries">
                  Open pipeline
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-5 gap-2">
                {INQUIRY_STATUSES.map((status) => {
                  const count = stats.byStatus[status];
                  const pct = stats.inquiriesTotal
                    ? Math.round((count / stats.inquiriesTotal) * 100)
                    : 0;
                  return (
                    <div key={status} className="rounded-lg border p-2.5 text-center">
                      <p className="tnum text-lg font-bold">{count}</p>
                      <p className="mt-0.5 text-[10px] font-medium uppercase leading-tight tracking-wide text-muted-foreground">
                        {STATUS_META[status].label}
                      </p>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-ember-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {stats.recentInquiries.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No inquiries yet"
                  description="Every WhatsApp tap on the storefront lands here automatically — even if the buyer never presses send."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Buyer</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">When</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {stats.recentInquiries.map((inquiry) => (
                      <TableRow key={inquiry.id}>
                        <TableCell>
                          <p className="text-sm font-medium">
                            {inquiry.buyer_name ?? 'Anonymous buyer'}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {inquiry.buyer_company ?? inquiry.buyer_city ?? '—'}
                          </p>
                        </TableCell>
                        <TableCell className="max-w-[260px]">
                          <p className="truncate text-xs">
                            {inquiry.items[0]?.product_name ?? '—'}
                          </p>
                          {inquiry.items.length > 1 && (
                            <p className="text-xs text-muted-foreground">
                              +{inquiry.items.length - 1} more
                            </p>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_META[inquiry.status].variant}>
                            {STATUS_META[inquiry.status].label}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right text-xs text-muted-foreground">
                          {relativeTime(inquiry.created_at)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        )}

        {/* Stock attention */}
        {seesStock && (
          <Card className={seesInquiries ? '' : 'lg:col-span-3'}>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">Needs attention</CardTitle>
              {can(actor.role, 'stock.update') && (
                <Button asChild variant="ghost" size="sm">
                  <Link href="/admin/stock">
                    Update
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {stats.lowStockProducts.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600" />
                  <p className="text-sm font-medium">Every SKU is in stock</p>
                  <p className="text-xs text-muted-foreground">
                    Nothing is low or on back order.
                  </p>
                </div>
              ) : (
                <ul className="space-y-3">
                  {stats.lowStockProducts.map((p) => (
                    <li key={p.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {p.category?.name}
                          {can(actor.role, 'stock.update') && (
                            <>
                              {' · '}
                              <span className="tnum">
                                {formatNumber(p.stock_qty)} {p.unit}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <Badge
                        variant={p.stock_status === 'low_stock' ? 'warning' : 'neutral'}
                        className="shrink-0"
                      >
                        {p.stock_status === 'low_stock' ? 'Low' : 'On order'}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Role explainer — the demo's talking point */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4 text-ember-600" />
            What your role can do here
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Edit catalogue', allowed: can(actor.role, 'product.update') },
              { label: 'See & change pricing', allowed: can(actor.role, 'price.update') },
              { label: 'Update stock', allowed: can(actor.role, 'stock.update') },
              { label: 'Manage inquiries', allowed: can(actor.role, 'inquiry.update') },
              { label: 'Manage staff roles', allowed: can(actor.role, 'user.manage') },
              { label: 'Change global settings', allowed: can(actor.role, 'settings.manage') },
              { label: 'Bulk import catalogue', allowed: can(actor.role, 'import.run') },
              { label: 'Read audit log', allowed: can(actor.role, 'audit.view') },
            ].map(({ label, allowed }) => (
              <div
                key={label}
                className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs ${
                  allowed
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-dashed text-muted-foreground'
                }`}
              >
                {allowed ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 shrink-0" />
                )}
                {label}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </>
  );
}
