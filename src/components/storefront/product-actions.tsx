'use client';

import * as React from 'react';
import { Check, MessageCircle, Plus } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { useRfq } from './rfq-provider';
import { WhatsAppInquiryModal } from './whatsapp-inquiry-modal';
import type { Unit } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface ActionProduct {
  id: string;
  slug: string;
  name: string;
  category: string;
  grade: string | null;
  size: string | null;
  image: string | null;
  unit: Unit;
  moq: number;
}

/**
 * The two CTAs that appear on every product surface. Client-side because both
 * open UI, but the inquiry itself is written by a Server Action — the browser
 * never builds the wa.me link from an un-logged state.
 */
export function ProductActions({
  product,
  requireBuyerInfo,
  layout = 'stacked',
  className,
}: {
  product: ActionProduct;
  requireBuyerInfo: boolean;
  /**
   * `stacked` — two full-width buttons, one above the other. The only layout
   * that keeps both labels readable in a grid card, where a row of
   * "Inquire on WhatsApp" + "Add to RFQ Cart" needs about 340px and gets 310.
   * `compact` — one short row for a table cell.
   *
   * There was an `inline` in between. It is gone because it could not fit: it
   * ran the second button off the edge of every card in the catalogue.
   */
  layout?: 'stacked' | 'compact';
  className?: string;
}) {
  const rfq = useRfq();
  const [open, setOpen] = React.useState(false);
  const inCart = rfq.hydrated && rfq.has(product.id);

  function addToRfq() {
    rfq.add({
      product_id: product.id,
      slug: product.slug,
      name: product.name,
      category: product.category,
      grade: product.grade,
      size: product.size,
      image: product.image,
      unit: product.unit,
      moq: product.moq,
    });
    toast.success('Added to RFQ', {
      description: product.name,
      action: { label: 'View RFQ', onClick: () => rfq.open() },
    });
  }

  const compact = layout === 'compact';

  return (
    <>
      <div
        className={cn(
          'flex min-w-0 gap-2',
          layout === 'stacked' ? 'flex-col' : 'flex-row items-center',
          className,
        )}
      >
        <Button
          variant="whatsapp"
          size={compact ? 'sm' : 'default'}
          className={layout === 'stacked' ? 'w-full' : ''}
          onClick={() => setOpen(true)}
        >
          <MessageCircle className="h-4 w-4" />
          {compact ? 'Inquire' : 'Inquire on WhatsApp'}
        </Button>
        <Button
          variant="outline"
          size={compact ? 'sm' : 'default'}
          className={layout === 'stacked' ? 'w-full' : ''}
          onClick={addToRfq}
          aria-label={`Add ${product.name} to RFQ cart`}
        >
          {inCart ? <Check className="h-4 w-4 text-emerald-600" /> : <Plus className="h-4 w-4" />}
          {compact ? 'RFQ' : inCart ? 'In RFQ Cart' : 'Add to RFQ Cart'}
        </Button>
      </div>

      <WhatsAppInquiryModal
        open={open}
        onOpenChange={setOpen}
        source="product"
        requireBuyerInfo={requireBuyerInfo}
        lines={[
          {
            product_id: product.id,
            name: product.name,
            grade: product.grade,
            size: product.size,
            unit: product.unit,
            quantity: product.moq,
          },
        ]}
      />
    </>
  );
}
