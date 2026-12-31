import { redirect } from 'next/navigation';

import { PageHeader } from '@/components/admin/page-header';
import { ProductForm } from '@/components/admin/product-form';
import { getActor, toDbActor } from '@/lib/auth';
import { getCategories } from '@/lib/data';
import { can, editableProductFields } from '@/lib/permissions';

export const metadata = { title: 'Add SKU' };

export default async function NewProductPage() {
  const actor = await getActor();
  if (!can(actor.role, 'product.create')) redirect('/admin/products');

  const categories = await getCategories(toDbActor(actor));
  const fields = editableProductFields(actor.role);

  return (
    <>
      <PageHeader
        title="Add a new SKU"
        description="Specification, pricing and stock. Sections your role cannot edit are not rendered."
      />
      <ProductForm
        categories={categories}
        role={actor.role}
        caps={{ pricing: fields.pricing, publishing: fields.publishing, stock: fields.stock }}
      />
    </>
  );
}
