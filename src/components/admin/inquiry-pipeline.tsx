'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2, Clock, Loader2, MapPin, MessageCircle, Phone, Save, Search, Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

import { EmptyState } from '@/components/admin/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { deleteInquiry, setInquiryNotes, setInquiryStatus } from '@/actions/inquiries';
import { INQUIRY_STATUSES, type Inquiry, type InquiryStatus } from '@/lib/types';
import { cn, formatNumber, relativeTime } from '@/lib/utils';

const STATUS_META: Record<
  InquiryStatus,
  { label: string; variant: 'info' | 'warning' | 'accent' | 'success' | 'neutral' }
> = {
  new: { label: 'New', variant: 'info' },
  whatsapp_initiated: { label: 'WhatsApp Initiated', variant: 'warning' },
  quoted: { label: 'Quoted', variant: 'accent' },
  won: { label: 'Won', variant: 'success' },
  lost: { label: 'Lost', variant: 'neutral' },
};

export function InquiryPipeline({
  inquiries,
  canDelete,
}: {
  inquiries: Inquiry[];
  canDelete: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = React.useState<InquiryStatus | 'all'>('all');
  const [query, setQuery] = React.useState('');
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const counts = React.useMemo(() => {
    const c: Record<string, number> = { all: inquiries.length };
    for (const s of INQUIRY_STATUSES) c[s] = 0;
    for (const i of inquiries) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [inquiries]);

  const visible = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return inquiries.filter((i) => {
      if (tab !== 'all' && i.status !== tab) return false;
      if (!q) return true;
      return `${i.buyer_name ?? ''} ${i.buyer_company ?? ''} ${i.buyer_city ?? ''} ${i.buyer_phone ?? ''} ${i.items
        .map((it) => `${it.product_name} ${it.grade ?? ''}`)
        .join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [inquiries, tab, query]);

  function changeStatus(inquiry: Inquiry, status: InquiryStatus) {
    setBusyId(inquiry.id);
    void (async () => {
      const res = await setInquiryStatus({ id: inquiry.id, status });
      setBusyId(null);
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(`Moved to ${STATUS_META[status].label}`);
      router.refresh();
    })();
  }

  function remove(inquiry: Inquiry) {
    setBusyId(inquiry.id);
    void (async () => {
      const res = await deleteInquiry(inquiry.id);
      setBusyId(null);
      if (!res.ok) { toast.error(res.error); return; }
      toast.success('Inquiry deleted');
      router.refresh();
    })();
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Tabs value={tab} onValueChange={(v) => setTab(v as InquiryStatus | 'all')}>
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="all">
              All <Count n={counts.all ?? 0} />
            </TabsTrigger>
            {INQUIRY_STATUSES.map((s) => (
              <TabsTrigger key={s} value={s}>
                {STATUS_META[s].label} <Count n={counts[s] ?? 0} />
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="relative ml-auto w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search buyer, company or SKU…"
            className="pl-9"
            aria-label="Search inquiries"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={MessageCircle}
          title="No inquiries here"
          description={
            tab === 'all'
              ? 'Every WhatsApp tap on the storefront is logged here automatically — including the ones where the buyer never pressed send.'
              : `Nothing is sitting in ${STATUS_META[tab as InquiryStatus].label} right now.`
          }
        />
      ) : (
        <div className="space-y-3">
          {visible.map((inquiry) => (
            <InquiryCard
              key={inquiry.id}
              inquiry={inquiry}
              busy={busyId === inquiry.id}
              canDelete={canDelete}
              onStatus={(s) => changeStatus(inquiry, s)}
              onDelete={() => remove(inquiry)}
            />
          ))}
        </div>
      )}
    </>
  );
}

function Count({ n }: { n: number }) {
  return (
    <span className="tnum ml-1.5 rounded-full bg-muted-foreground/15 px-1.5 text-[10px] font-semibold">
      {n}
    </span>
  );
}

function InquiryCard({
  inquiry, busy, canDelete, onStatus, onDelete,
}: {
  inquiry: Inquiry;
  busy: boolean;
  canDelete: boolean;
  onStatus: (s: InquiryStatus) => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const [notes, setNotes] = React.useState(inquiry.notes ?? '');
  const [savingNotes, setSavingNotes] = React.useState(false);
  const notesDirty = notes !== (inquiry.notes ?? '');

  function saveNotes() {
    setSavingNotes(true);
    void (async () => {
      const res = await setInquiryNotes({ id: inquiry.id, notes });
      setSavingNotes(false);
      if (!res.ok) { toast.error(res.error); return; }
      toast.success('Note saved');
      router.refresh();
    })();
  }

  const meta = STATUS_META[inquiry.status];
  const waHref = inquiry.buyer_phone
    ? `https://wa.me/${inquiry.buyer_phone.replace(/\D/g, '')}`
    : null;

  return (
    <Card className={cn('p-4 transition-opacity', busy && 'opacity-60')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">{inquiry.buyer_name ?? 'Anonymous buyer'}</h3>
            <Badge variant={meta.variant}>{meta.label}</Badge>
            <Badge variant="outline" className="font-normal">
              {inquiry.source === 'rfq_cart' ? 'RFQ cart' : inquiry.source === 'floating' ? 'Floating button' : 'Product page'}
            </Badge>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {inquiry.buyer_company && (
              <span className="flex items-center gap-1">
                <Building2 className="h-3 w-3" />
                {inquiry.buyer_company}
              </span>
            )}
            {inquiry.buyer_city && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {inquiry.buyer_city}
              </span>
            )}
            {inquiry.buyer_phone && (
              <span className="flex items-center gap-1">
                <Phone className="h-3 w-3" />
                {inquiry.buyer_phone}
              </span>
            )}
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {relativeTime(inquiry.created_at)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {waHref && (
            <Button asChild size="sm" variant="whatsapp">
              <a href={waHref} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="h-3.5 w-3.5" />
                Reply
              </a>
            </Button>
          )}
          <Select
            value={inquiry.status}
            onValueChange={(v) => onStatus(v as InquiryStatus)}
            disabled={busy}
          >
            <SelectTrigger className="h-8 w-[170px] text-xs" aria-label="Pipeline stage">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INQUIRY_STATUSES.map((s) => (
                <SelectItem key={s} value={s} className="text-xs">
                  {STATUS_META[s].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {canDelete && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={onDelete}
              disabled={busy}
              className="text-muted-foreground hover:text-destructive"
              aria-label="Delete inquiry"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            </Button>
          )}
        </div>
      </div>

      {/* Line items — the snapshot taken when the buyer enquired */}
      <ul className="mt-3 divide-y rounded-lg border bg-muted/30">
        {inquiry.items.map((item, i) => (
          <li key={`${item.product_id}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2">
            <div className="min-w-0">
              <Link
                href={`/products/${item.slug}`}
                target="_blank"
                className="line-clamp-1 text-sm font-medium hover:underline"
              >
                {item.product_name}
              </Link>
              <p className="text-[11px] text-muted-foreground">
                {[item.category, item.grade, item.size].filter(Boolean).join(' · ')}
              </p>
            </div>
            <span className="tnum shrink-0 whitespace-nowrap rounded border bg-background px-2 py-0.5 text-xs font-semibold">
              {formatNumber(item.quantity)} {item.unit}
            </span>
          </li>
        ))}
      </ul>

      {inquiry.message && (
        <p className="mt-3 rounded-lg border-l-2 border-ember-400 bg-ember-50/60 px-3 py-2 text-sm">
          “{inquiry.message}”
        </p>
      )}

      <div className="mt-3">
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Internal note — quoted rate, credit terms, follow-up date…"
          className="text-sm"
          aria-label={`Internal notes for ${inquiry.buyer_name ?? 'this inquiry'}`}
        />
        {notesDirty && (
          <div className="mt-2 flex justify-end">
            <Button size="sm" onClick={saveNotes} disabled={savingNotes}>
              {savingNotes ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save note
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
