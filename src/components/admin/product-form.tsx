'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';

import { PermissionNotice } from '@/components/admin/permission-notice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { saveProduct } from '@/actions/products';
import {
  PRICE_VISIBILITIES, STOCK_STATUSES, UNITS,
  type Category, type ProductWithCategory, type Role,
} from '@/lib/types';
import { slugify } from '@/lib/utils';

interface FormValues {
  name: string;
  slug: string;
  category_id: string;
  brand: string;
  grade: string;
  diameter_mm: string;
  length_mm: string;
  material: string;
  flux_type: string;
  hsn_code: string;
  moq: string;
  moq_unit: string;
  pack_weight_kg: string;
  packaging: string;
  description: string;
  datasheet_url: string;
  image_url: string;
  price: string;
  price_min: string;
  price_max: string;
  price_visibility: string;
  stock_status: string;
  stock_qty: string;
  unit: string;
  is_published: boolean;
}

const s = (v: unknown) => (v == null ? '' : String(v));

export function ProductForm({
  product,
  categories,
  role,
  caps,
}: {
  product?: ProductWithCategory;
  categories: Category[];
  role: Role;
  caps: { pricing: boolean; publishing: boolean; stock: boolean };
}) {
  const router = useRouter();
  const [pending, startTransition] = React.useTransition();

  const {
    register, handleSubmit, watch, setValue, formState: { errors, isDirty },
  } = useForm<FormValues>({
    defaultValues: {
      name: s(product?.name),
      slug: s(product?.slug),
      category_id: product?.category_id ?? categories[0]?.id ?? '',
      brand: s(product?.brand),
      grade: s(product?.grade),
      diameter_mm: s(product?.diameter_mm),
      length_mm: s(product?.length_mm),
      material: s(product?.material),
      flux_type: s(product?.flux_type),
      hsn_code: s(product?.hsn_code),
      moq: s(product?.moq ?? 1),
      moq_unit: product?.moq_unit ?? 'kg',
      pack_weight_kg: s(product?.pack_weight_kg),
      packaging: s(product?.packaging),
      description: s(product?.description),
      datasheet_url: s(product?.datasheet_url),
      image_url: s(product?.images?.[0]),
      price: s(product?.price),
      price_min: s(product?.price_min),
      price_max: s(product?.price_max),
      price_visibility: product?.price_visibility ?? 'inherit',
      stock_status: product?.stock_status ?? 'in_stock',
      stock_qty: s(product?.stock_qty ?? 0),
      unit: product?.unit ?? 'kg',
      is_published: product?.is_published ?? true,
    },
  });

  const name = watch('name');
  const slug = watch('slug');

  // Auto-slug while creating; never rewrite a live URL on an existing SKU.
  React.useEffect(() => {
    if (!product && name && !slug) setValue('slug', slugify(name));
  }, [name, slug, product, setValue]);

  const onSubmit: SubmitHandler<FormValues> = (values) => {
    startTransition(async () => {
      const res = await saveProduct({
        id: product?.id,
        name: values.name,
        slug: values.slug || slugify(values.name),
        category_id: values.category_id,
        brand: values.brand,
        grade: values.grade,
        diameter_mm: values.diameter_mm,
        length_mm: values.length_mm,
        material: values.material,
        flux_type: values.flux_type,
        hsn_code: values.hsn_code,
        moq: values.moq,
        moq_unit: values.moq_unit as FormValues['moq_unit'] & 'kg',
        pack_weight_kg: values.pack_weight_kg,
        packaging: values.packaging,
        description: values.description,
        datasheet_url: values.datasheet_url,
        images: values.image_url ? [values.image_url] : [],
        price: values.price,
        price_min: values.price_min,
        price_max: values.price_max,
        price_visibility: values.price_visibility as 'inherit',
        stock_status: values.stock_status as 'in_stock',
        stock_qty: values.stock_qty,
        unit: values.unit as 'kg',
        is_published: values.is_published,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(product ? 'SKU updated' : 'SKU created', { description: res.data.name });
      router.push('/admin/products');
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* ------------------------------ Identity --------------------- */}
          <Card>
            <CardHeader><CardTitle className="text-base">Product details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field className="sm:col-span-2" label="Product name" error={errors.name?.message} htmlFor="name">
                <Input
                  id="name"
                  {...register('name', {
                    required: 'Name is required.',
                    minLength: { value: 3, message: 'At least 3 characters.' },
                  })}
                  placeholder="Unitech LoHy 7018 Low-Hydrogen Electrode — 3.15 mm"
                />
              </Field>

              <Field label="URL slug" hint="Leave blank to generate from the name." htmlFor="slug">
                <Input id="slug" {...register('slug')} placeholder="unitech-lohy-7018-3-15mm" />
              </Field>

              <Field label="Category" error={errors.category_id?.message} htmlFor="category_id">
                <Select
                  value={watch('category_id')}
                  onValueChange={(v) => setValue('category_id', v, { shouldDirty: true })}
                >
                  <SelectTrigger id="category_id"><SelectValue placeholder="Select…" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Grade / AWS spec" htmlFor="grade">
                <Input id="grade" {...register('grade')} placeholder="AWS A5.1 E7018-1" />
              </Field>

              <Field label="Brand" htmlFor="brand">
                <Input id="brand" {...register('brand')} placeholder="Unitech" />
              </Field>

              <Field className="sm:col-span-2" label="Description" htmlFor="description">
                <Textarea
                  id="description"
                  rows={4}
                  {...register('description')}
                  placeholder="What the grade is for, how it runs, and anything a buyer should know before ordering."
                />
              </Field>
            </CardContent>
          </Card>

          {/* ---------------------------- Specification ------------------- */}
          <Card>
            <CardHeader><CardTitle className="text-base">Technical specification</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field label="Diameter (mm)" htmlFor="diameter_mm">
                <Input id="diameter_mm" type="number" step="any" className="tnum" {...register('diameter_mm')} placeholder="3.15" />
              </Field>
              <Field label="Length (mm)" htmlFor="length_mm">
                <Input id="length_mm" type="number" step="any" className="tnum" {...register('length_mm')} placeholder="450" />
              </Field>
              <Field label="Material" htmlFor="material">
                <Input id="material" {...register('material')} placeholder="Mild / Medium Tensile Steel" />
              </Field>
              <Field label="Flux / shielding" htmlFor="flux_type">
                <Input id="flux_type" {...register('flux_type')} placeholder="Basic, iron-powder low hydrogen (H4)" />
              </Field>
              <Field label="HSN code" htmlFor="hsn_code">
                <Input id="hsn_code" className="tnum" {...register('hsn_code')} placeholder="83112000" />
              </Field>
              <Field label="Packaging" htmlFor="packaging">
                <Input id="packaging" {...register('packaging')} placeholder="5 kg vacuum-sealed pouch" />
              </Field>
              <Field label="Pack weight (kg)" htmlFor="pack_weight_kg">
                <Input id="pack_weight_kg" type="number" step="any" className="tnum" {...register('pack_weight_kg')} placeholder="5" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="MOQ" htmlFor="moq">
                  <Input id="moq" type="number" step="any" className="tnum" {...register('moq')} placeholder="50" />
                </Field>
                <Field label="MOQ unit" htmlFor="moq_unit">
                  <Select
                    value={watch('moq_unit')}
                    onValueChange={(v) => setValue('moq_unit', v, { shouldDirty: true })}
                  >
                    <SelectTrigger id="moq_unit"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </CardContent>
          </Card>

          {/* ------------------------------- Media ------------------------ */}
          <Card>
            <CardHeader><CardTitle className="text-base">Media & documents</CardTitle></CardHeader>
            <CardContent className="grid gap-4">
              <Field
                label="Image URL"
                hint="A path under /public (e.g. /products/e6013.svg) or any https image link."
                htmlFor="image_url"
              >
                <Input id="image_url" {...register('image_url')} placeholder="/products/e7018.svg" />
              </Field>
              <Field
                label="Datasheet URL (PDF)"
                hint="Download can be gated behind login from Settings."
                htmlFor="datasheet_url"
              >
                <Input id="datasheet_url" {...register('datasheet_url')} placeholder="/datasheets/unitech-lohy-7018.pdf" />
              </Field>
            </CardContent>
          </Card>
        </div>

        {/* --------------------------- Side column ------------------------ */}
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle className="text-base">Pricing</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {caps.pricing ? (
                <>
                  <Field label="List price (₹ per unit)" htmlFor="price">
                    <Input id="price" type="number" step="any" className="tnum" {...register('price')} placeholder="146" />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Range from" htmlFor="price_min">
                      <Input id="price_min" type="number" step="any" className="tnum" {...register('price_min')} placeholder="138" />
                    </Field>
                    <Field label="Range to" htmlFor="price_max">
                      <Input id="price_max" type="number" step="any" className="tnum" {...register('price_max')} placeholder="162" />
                    </Field>
                  </div>
                  <Field
                    label="Public price visibility"
                    hint="Overrides the global rule for this SKU only."
                    htmlFor="price_visibility"
                  >
                    <Select
                      value={watch('price_visibility')}
                      onValueChange={(v) => setValue('price_visibility', v, { shouldDirty: true })}
                    >
                      <SelectTrigger id="price_visibility"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="inherit">Inherit global setting</SelectItem>
                        {PRICE_VISIBILITIES.map((v) => (
                          <SelectItem key={v} value={v}>
                            {v === 'exact' ? 'Show exact price' : v === 'range' ? 'Show price range' : 'Request price'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </>
              ) : (
                <PermissionNotice role={role} what="Pricing" />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Stock</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Field label="Stock status" htmlFor="stock_status">
                <Select
                  value={watch('stock_status')}
                  onValueChange={(v) => setValue('stock_status', v, { shouldDirty: true })}
                >
                  <SelectTrigger id="stock_status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STOCK_STATUSES.map((v) => (
                      <SelectItem key={v} value={v}>
                        {v === 'in_stock' ? 'In Stock' : v === 'low_stock' ? 'Low Stock' : 'On Order'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Quantity" htmlFor="stock_qty">
                  <Input id="stock_qty" type="number" step="any" className="tnum" {...register('stock_qty')} />
                </Field>
                <Field label="Selling unit" htmlFor="unit">
                  <Select
                    value={watch('unit')}
                    onValueChange={(v) => setValue('unit', v, { shouldDirty: true })}
                  >
                    <SelectTrigger id="unit"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Publishing</CardTitle></CardHeader>
            <CardContent>
              {caps.publishing ? (
                <label className="flex items-start justify-between gap-3">
                  <span>
                    <span className="block text-sm font-medium">Published</span>
                    <span className="block text-xs text-muted-foreground">
                      Visible on the public storefront.
                    </span>
                  </span>
                  <Switch
                    checked={watch('is_published')}
                    onCheckedChange={(v) => setValue('is_published', v, { shouldDirty: true })}
                  />
                </label>
              ) : (
                <PermissionNotice role={role} what="Publishing" />
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t bg-background/95 py-4 backdrop-blur">
        {isDirty && (
          <span className="mr-auto text-xs text-muted-foreground">Unsaved changes</span>
        )}
        <Button type="button" variant="outline" onClick={() => router.back()} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {product ? 'Save changes' : 'Create SKU'}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label, htmlFor, hint, error, className, children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor} className="mb-1.5 block text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint && !error && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
      {error && <p className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}
