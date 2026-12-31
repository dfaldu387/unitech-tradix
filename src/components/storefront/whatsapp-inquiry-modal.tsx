'use client';

import * as React from 'react';
import { Loader2, MessageCircle, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { initiateWhatsAppInquiry } from '@/actions/inquiries';
import { UNITS, type InquirySource, type Unit } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface InquiryLine {
  product_id: string;
  name: string;
  grade?: string | null;
  size?: string | null;
  unit: Unit;
  quantity: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lines: InquiryLine[];
  source: InquirySource;
  /** Owner setting: when true, Name and Phone are mandatory and Skip disappears. */
  requireBuyerInfo: boolean;
  onSent?: () => void;
  title?: string;
}

/**
 * Lightweight pre-WhatsApp capture.
 *
 * Deliberately optional by default: in Indian B2B trading, a form between the
 * buyer and WhatsApp costs more leads than it captures. Quantity is pre-filled
 * from MOQ, every field can be skipped, and the lead is written to the database
 * either way — so "Skip & Open WhatsApp" still leaves the owner a record.
 */
export function WhatsAppInquiryModal({
  open, onOpenChange, lines, source, requireBuyerInfo, onSent, title,
}: Props) {
  const [pending, startTransition] = React.useTransition();
  const [buyer, setBuyer] = React.useState({ name: '', company: '', phone: '', city: '', note: '' });
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  /**
   * Only the buyer's own edits are state, keyed by product.
   *
   * The products themselves are read from `lines` on every render and never
   * copied into state. Copying them was unsafe on two counts. Next reuses a
   * component instance when only a route parameter changes, so moving from
   * /products/a to /products/b keeps this modal mounted and its state would
   * still describe product a. And `lines` is a fresh array on every parent
   * render, so an effect that depended on it re-ran constantly and threw away
   * a quantity the buyer was in the middle of typing.
   *
   * Deriving the lines makes the first impossible and the second moot: the
   * enquiry can only ever name the product the page is currently showing.
   */
  const [edits, setEdits] = React.useState<Record<string, { quantity?: number; unit?: Unit }>>({});

  // Clears when the dialog opens — and only then, never on a parent re-render.
  React.useEffect(() => {
    if (!open) return;
    setEdits({});
    setErrors({});
  }, [open]);

  const items: InquiryLine[] = lines.map((line) => {
    const edit = edits[line.product_id];
    if (!edit) return line;
    return {
      ...line,
      quantity: edit.quantity ?? line.quantity,
      unit: edit.unit ?? line.unit,
    };
  });

  const single = items.length === 1;

  function validate() {
    if (!requireBuyerInfo) return true;
    const next: Record<string, string> = {};
    if (buyer.name.trim().length < 2) next.name = 'Please enter your name.';
    if (buyer.phone.replace(/\D/g, '').length < 10) next.phone = 'Please enter a valid phone number.';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function submit(skip: boolean) {
    if (!skip && !validate()) return;
    if (skip && requireBuyerInfo) return;

    startTransition(async () => {
      const result = await initiateWhatsAppInquiry({
        items: items.map((i) => ({
          product_id: i.product_id,
          quantity: i.quantity,
          unit: i.unit,
        })),
        buyer: skip ? {} : buyer,
        source,
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (!result.data.url) {
        toast.error('No WhatsApp number is configured yet. Please contact the sales desk.');
        return;
      }

      // Opened after the lead is persisted, so a closed tab never loses it.
      window.open(result.data.url, '_blank', 'noopener,noreferrer');
      onOpenChange(false);
      onSent?.();
      toast.success('Opening WhatsApp — your enquiry is saved with our sales desk.');
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1faa54]/12 text-[#1faa54]">
              <MessageCircle className="h-4 w-4" />
            </span>
            {title ?? (single ? 'Inquire on WhatsApp' : `Send RFQ — ${items.length} items`)}
          </DialogTitle>
          <DialogDescription>
            {requireBuyerInfo
              ? 'A few details so our sales desk can quote you accurately.'
              : 'Tell us the quantity and we will quote right away. Everything here is optional.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* ---- Quantities ---- */}
          <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
            {items.map((item, idx) => (
              <div key={item.product_id} className="space-y-2">
                <p className="text-sm font-medium leading-snug">{item.name}</p>
                {(item.grade || item.size) && (
                  <p className="text-xs text-muted-foreground">
                    {[item.grade, item.size].filter(Boolean).join(' · ')}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <Label htmlFor={`qty-${idx}`} className="sr-only">
                      Quantity for {item.name}
                    </Label>
                    <Input
                      id={`qty-${idx}`}
                      type="number"
                      min={0.01}
                      step="any"
                      inputMode="decimal"
                      className="tnum"
                      value={item.quantity}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setEdits((prev) => ({
                          ...prev,
                          [item.product_id]: {
                            ...prev[item.product_id],
                            quantity: Number.isFinite(v) ? v : 1,
                          },
                        }));
                      }}
                    />
                  </div>
                  <Select
                    value={item.unit}
                    onValueChange={(v) =>
                      setEdits((prev) => ({
                        ...prev,
                        [item.product_id]: { ...prev[item.product_id], unit: v as Unit },
                      }))
                    }
                  >
                    <SelectTrigger className="w-[104px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNITS.map((u) => (
                        <SelectItem key={u} value={u}>{u}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {idx < items.length - 1 && <div className="h-px bg-border" />}
              </div>
            ))}
          </div>

          {/* ---- Buyer details ---- */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              id="buyer-name"
              label="Name"
              required={requireBuyerInfo}
              error={errors.name}
              value={buyer.name}
              onChange={(v) => setBuyer((b) => ({ ...b, name: v }))}
              placeholder="Rajesh Kumar"
              autoComplete="name"
            />
            <Field
              id="buyer-phone"
              label="Phone"
              required={requireBuyerInfo}
              error={errors.phone}
              value={buyer.phone}
              onChange={(v) => setBuyer((b) => ({ ...b, phone: v }))}
              placeholder="+91 98765 43210"
              autoComplete="tel"
              inputMode="tel"
            />
            <Field
              id="buyer-company"
              label="Company"
              value={buyer.company}
              onChange={(v) => setBuyer((b) => ({ ...b, company: v }))}
              placeholder="Shakti Fabricators"
              autoComplete="organization"
            />
            <Field
              id="buyer-city"
              label="City"
              value={buyer.city}
              onChange={(v) => setBuyer((b) => ({ ...b, city: v }))}
              placeholder="Ahmedabad"
              autoComplete="address-level2"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="buyer-note" className="text-xs text-muted-foreground">
              Anything else? (optional)
            </Label>
            <Textarea
              id="buyer-note"
              rows={2}
              value={buyer.note}
              onChange={(e) => setBuyer((b) => ({ ...b, note: e.target.value }))}
              placeholder="Delivery to Rajkot by 20th, need test certificate."
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="whatsapp"
              size="lg"
              className="flex-1"
              disabled={pending}
              onClick={() => submit(false)}
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
              {pending ? 'Preparing…' : 'Open WhatsApp'}
            </Button>
            {!requireBuyerInfo && (
              <Button variant="outline" size="lg" disabled={pending} onClick={() => submit(true)}>
                Skip &amp; send
              </Button>
            )}
          </div>

          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-px h-3.5 w-3.5 shrink-0" />
            Your enquiry reaches our sales desk the moment you tap — we will respond with price,
            stock and GST invoice details.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  id, label, value, onChange, placeholder, required, error, ...rest
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
} & Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'id'>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
        {required && <span className="ml-0.5 text-destructive">*</span>}
      </Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(error && 'border-destructive focus-visible:ring-destructive')}
        {...rest}
      />
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">{error}</p>
      )}
    </div>
  );
}
