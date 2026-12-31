'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { MessageCircle, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import { useRfq } from './rfq-provider';
import { WhatsAppInquiryModal } from './whatsapp-inquiry-modal';
import { UNITS, type Unit } from '@/lib/types';

/**
 * Multi-item RFQ. Buyers in this trade rarely order one SKU — an order is
 * "electrodes + wire + tips". Collecting them into one structured WhatsApp
 * message is the difference between one quote and three scattered chats.
 */
export function RfqDrawer({ requireBuyerInfo }: { requireBuyerInfo: boolean }) {
  const rfq = useRfq();
  const [inquiryOpen, setInquiryOpen] = React.useState(false);

  const lines = rfq.lines;

  return (
    <>
      <Sheet open={rfq.isOpen} onOpenChange={rfq.setOpen}>
        <SheetContent side="right" className="p-0">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              RFQ Cart
              {lines.length > 0 && (
                <span className="tnum rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
                  {lines.length}
                </span>
              )}
            </SheetTitle>
            <SheetDescription>
              Collect every SKU you need, then send one structured enquiry on WhatsApp.
            </SheetDescription>
          </SheetHeader>

          {lines.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
                <ShoppingCart className="h-6 w-6 text-muted-foreground" />
              </div>
              <div>
                <p className="font-medium">Your RFQ cart is empty</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Add electrodes, wire and consumables, then request one combined quote.
                </p>
              </div>
              <Button asChild variant="outline" onClick={rfq.close}>
                <Link href="/products">Browse catalogue</Link>
              </Button>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto scrollbar-thin px-5 py-4">
                {lines.map((line) => (
                  <div key={line.product_id} className="flex gap-3 rounded-lg border p-3">
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded border bg-muted">
                      {line.image && (
                        <Image src={line.image} alt="" fill sizes="56px" className="object-cover" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/products/${line.slug}`}
                            onClick={rfq.close}
                            className="line-clamp-2 text-sm font-medium hover:underline"
                          >
                            {line.name}
                          </Link>
                          {(line.grade || line.size) && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {[line.grade, line.size].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="shrink-0 text-muted-foreground hover:text-destructive"
                          onClick={() => rfq.remove(line.product_id)}
                          aria-label={`Remove ${line.name} from RFQ`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="icon-sm"
                          onClick={() =>
                            rfq.setQuantity(line.product_id, Math.max(1, line.quantity - (line.moq || 1)))
                          }
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-3 w-3" />
                        </Button>
                        <Input
                          type="number"
                          min={0.01}
                          step="any"
                          inputMode="decimal"
                          value={line.quantity}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            if (Number.isFinite(v)) rfq.setQuantity(line.product_id, v);
                          }}
                          className="tnum h-8 w-20 text-center"
                          aria-label={`Quantity for ${line.name}`}
                        />
                        <Button
                          variant="outline"
                          size="icon-sm"
                          onClick={() => rfq.setQuantity(line.product_id, line.quantity + (line.moq || 1))}
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-3 w-3" />
                        </Button>
                        <Select
                          value={line.unit}
                          onValueChange={(v) => rfq.setUnit(line.product_id, v as Unit)}
                        >
                          <SelectTrigger className="h-8 w-[88px]">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {UNITS.map((u) => (
                              <SelectItem key={u} value={u}>{u}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <SheetFooter className="space-y-2">
                <Button
                  variant="whatsapp"
                  size="lg"
                  className="w-full"
                  onClick={() => setInquiryOpen(true)}
                >
                  <MessageCircle className="h-4 w-4" />
                  Send Full Inquiry on WhatsApp
                </Button>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="tnum">
                    {lines.length} {lines.length === 1 ? 'item' : 'items'}
                  </span>
                  <button
                    type="button"
                    onClick={rfq.clear}
                    className="underline-offset-2 hover:text-destructive hover:underline"
                  >
                    Clear cart
                  </button>
                </div>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <WhatsAppInquiryModal
        open={inquiryOpen}
        onOpenChange={setInquiryOpen}
        source="rfq_cart"
        requireBuyerInfo={requireBuyerInfo}
        title={`Send RFQ — ${lines.length} ${lines.length === 1 ? 'item' : 'items'}`}
        onSent={() => {
          rfq.clear();
          rfq.close();
        }}
        lines={lines.map((l) => ({
          product_id: l.product_id,
          name: l.name,
          grade: l.grade,
          size: l.size,
          unit: l.unit,
          quantity: l.quantity,
        }))}
      />
    </>
  );
}

export function RfqCartButton() {
  const rfq = useRfq();
  return (
    <Button
      variant="outline"
      size="sm"
      className="relative"
      onClick={rfq.open}
      aria-label={`Open RFQ cart, ${rfq.count} items`}
    >
      <ShoppingCart className="h-4 w-4" />
      <span className="hidden sm:inline">RFQ</span>
      {rfq.hydrated && rfq.count > 0 && (
        <span className="tnum absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accent-foreground shadow-sm">
          {rfq.count}
        </span>
      )}
    </Button>
  );
}
