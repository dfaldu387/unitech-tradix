'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Eye, Loader2, MessageCircle, Save } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { saveSettings } from '@/actions/settings';
import { formatPhoneForDisplay, normalisePhone } from '@/lib/whatsapp';
import { PRICE_VISIBILITIES, type SiteSettings } from '@/lib/types';

type Values = {
  company_name: string;
  whatsapp_number: string;
  whatsapp_greeting: string;
  show_prices_publicly: boolean;
  default_price_visibility: string;
  show_exact_stock: boolean;
  require_login_for_datasheet: boolean;
  require_buyer_info: boolean;
  floating_whatsapp_enabled: boolean;
};

export function SettingsForm({ settings }: { settings: SiteSettings }) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const { register, handleSubmit, watch, setValue, reset, formState: { isDirty, errors } } =
    useForm<Values>({
      defaultValues: {
        company_name: settings.company_name,
        whatsapp_number: formatPhoneForDisplay(settings.whatsapp_number),
        whatsapp_greeting: settings.whatsapp_greeting,
        show_prices_publicly: settings.show_prices_publicly,
        default_price_visibility: settings.default_price_visibility,
        show_exact_stock: settings.show_exact_stock,
        require_login_for_datasheet: settings.require_login_for_datasheet,
        require_buyer_info: settings.require_buyer_info,
        floating_whatsapp_enabled: settings.floating_whatsapp_enabled,
      },
    });

  const showPrices = watch('show_prices_publicly');
  const waNumber = watch('whatsapp_number');
  const greeting = watch('whatsapp_greeting');

  function onSubmit(values: Values) {
    startTransition(async () => {
      const res = await saveSettings({
        ...values,
        default_price_visibility: values.default_price_visibility as 'range',
      });
      if (!res.ok) { toast.error(res.error); return; }
      toast.success('Settings saved', {
        description: 'The storefront updates for every visitor immediately.',
      });
      reset({
        ...values,
        whatsapp_number: formatPhoneForDisplay(res.data.whatsapp_number),
      });
      router.refresh();
    });
  }

  const previewUrl = `https://wa.me/${normalisePhone(waNumber)}?text=${encodeURIComponent(
    `${greeting || 'Hello Unitech Tradex,'}\n\nI would like to enquire about…`,
  )}`;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* ------------------------- Visibility --------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Eye className="h-4 w-4 text-ember-600" />
            Public visibility
          </CardTitle>
          <CardDescription>
            What an anonymous visitor is allowed to see. These switches are enforced on the
            server — a hidden price is never sent to the browser at all.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          <Toggle
            label="Show prices publicly"
            hint="Off means every SKU reads “Request Price” to visitors, whatever is stored."
            checked={showPrices}
            onChange={(v) => setValue('show_prices_publicly', v, { shouldDirty: true })}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0 max-w-md">
              <p className="text-sm font-medium">Default price display</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Applies to every SKU that does not override it. A range is the usual choice
                in trading — it anchors the buyer without committing you to a rate.
              </p>
            </div>
            <Select
              value={watch('default_price_visibility')}
              onValueChange={(v) => setValue('default_price_visibility', v, { shouldDirty: true })}
              disabled={!showPrices}
            >
              <SelectTrigger className="w-[190px]" aria-label="Default price display">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRICE_VISIBILITIES.map((v) => (
                  <SelectItem key={v} value={v}>
                    {v === 'exact' ? 'Exact price' : v === 'range' ? 'Price range' : 'Request price'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Toggle
            label="Show exact stock count"
            hint="Off shows only the In Stock / Low Stock / On Order badge, never the quantity."
            checked={watch('show_exact_stock')}
            onChange={(v) => setValue('show_exact_stock', v, { shouldDirty: true })}
          />
          <Toggle
            label="Require login to download datasheets"
            hint="Gates the PDF button behind a signed-in account."
            checked={watch('require_login_for_datasheet')}
            onChange={(v) => setValue('require_login_for_datasheet', v, { shouldDirty: true })}
          />
          <Toggle
            label="Require buyer name & phone before WhatsApp"
            hint="On makes the inquiry form mandatory and removes the Skip button. Captures more detail, but costs some leads — most traders leave this off."
            checked={watch('require_buyer_info')}
            onChange={(v) => setValue('require_buyer_info', v, { shouldDirty: true })}
          />
        </CardContent>
      </Card>

      {/* -------------------------- WhatsApp ---------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageCircle className="h-4 w-4 text-[#1faa54]" />
            WhatsApp &amp; business details
          </CardTitle>
          <CardDescription>
            The number every inquiry button uses. Stored here, never hard-coded.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="company_name" className="mb-1.5 block text-xs text-muted-foreground">
                Company name
              </Label>
              <Input id="company_name" {...register('company_name', { required: 'Required.' })} />
              {errors.company_name && (
                <p className="mt-1 text-xs text-destructive">{errors.company_name.message}</p>
              )}
            </div>
            <div>
              <Label htmlFor="whatsapp_number" className="mb-1.5 block text-xs text-muted-foreground">
                WhatsApp Business number
              </Label>
              <Input
                id="whatsapp_number"
                className="tnum"
                placeholder="+91 93278 82133"
                {...register('whatsapp_number', { required: 'Required.' })}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Saved as {normalisePhone(waNumber) || '—'}
              </p>
            </div>
          </div>

          <div>
            <Label htmlFor="whatsapp_greeting" className="mb-1.5 block text-xs text-muted-foreground">
              Default greeting line
            </Label>
            <Textarea id="whatsapp_greeting" rows={2} {...register('whatsapp_greeting', { required: 'Required.' })} />
          </div>

          <Toggle
            label="Floating WhatsApp button"
            hint="The round button on every storefront page."
            checked={watch('floating_whatsapp_enabled')}
            onChange={(v) => setValue('floating_whatsapp_enabled', v, { shouldDirty: true })}
          />

          <div className="rounded-lg border bg-muted/40 p-3">
            <p className="text-xs font-medium">Live preview</p>
            <p className="mt-1 break-all font-mono text-[11px] leading-relaxed text-muted-foreground">
              {previewUrl.slice(0, 180)}
              {previewUrl.length > 180 && '…'}
            </p>
            <Button asChild size="sm" variant="outline" className="mt-2">
              <a href={previewUrl} target="_blank" rel="noopener noreferrer">
                Test this link
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t bg-background/95 py-4 backdrop-blur">
        {isDirty && <span className="mr-auto text-xs text-muted-foreground">Unsaved changes</span>}
        <Button type="submit" disabled={pending || !isDirty}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save settings
        </Button>
      </div>
    </form>
  );
}

function Toggle({
  label, hint, checked, onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = React.useId();
  return (
    <div className="flex items-start justify-between gap-4 py-4">
      <div className="min-w-0 max-w-xl">
        <Label htmlFor={id} className="cursor-pointer text-sm font-medium">{label}</Label>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} className="mt-0.5 shrink-0" />
    </div>
  );
}
