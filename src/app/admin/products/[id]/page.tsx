import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ExternalLink } from 'lucide-react';

import { PageHeader } from '@/components/admin/page-header';
import { ProductForm } from '@/components/admin/product-form';
import { Button } from '@/components/ui/button';
import { getActor, toDbActor } from '@/lib/auth';
import { getCategories, getProductById } from '@/lib/data';
import { can, editableProductFields } from '@/lib/permissions';

type Params = Promise<{ id: string }>;

export const metadata = { title: 'Edit SKU' };

export default async function EditProductPage({ params }: { params: Params }) {
  const { id } = await params;
  const actor = await getActor();
  if (!can(actor.role, 'product.update')) redirect('/admin');

  const db = toDbActor(actor);
  const [product, categories] = await Promise.all([getProductById(id, db), getCategories(db)]);
  if (!product) notFound();

  const fields = editableProductFields(actor.role);

  return (
    <>
      <PageHeader
        title={product.name}
        description={`${product.category?.name}${product.grade ? ` · ${product.grade}` : ''}`}
        actions={
          <Button asChild variant="outline">
            <Link href={`/products/${product.slug}`} target="_blank">
              <ExternalLink className="h-4 w-4" />
              View on storefront
            </Link>
          </Button>
        }
      />
      <ProductForm
        product={product}
        categories={categories}
        role={actor.role}
        caps={{ pricing: fields.pricing, publishing: fields.publishing, stock: fields.stock }}
      />
    </>
  );
}
