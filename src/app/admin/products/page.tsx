import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Package, Plus, Upload } from 'lucide-react';

import { EmptyState } from '@/components/admin/empty-state';
import { PageHeader } from '@/components/admin/page-header';
import { ProductsTable } from '@/components/admin/products-table';
import { Button } from '@/components/ui/button';
import { getActor, toDbActor } from '@/lib/auth';
import { getProducts } from '@/lib/data';
import { can } from '@/lib/permissions';

export const metadata = { title: 'Products & SKUs' };

export default async function AdminProductsPage() {
  const actor = await getActor();
  if (!can(actor.role, 'product.update')) redirect('/admin');

  const { items } = await getProducts(
    { perPage: 500, includeDrafts: true, sort: 'relevance' },
    toDbActor(actor),
  );

  return (
    <>
      <PageHeader
        title="Products & SKUs"
        description="Every SKU in the catalogue, drafts included. Pricing columns appear only for roles that may see them."
        actions={
          <>
            {can(actor.role, 'import.run') && (
              <Button asChild variant="outline">
                <Link href="/admin/settings?tab=import">
                  <Upload className="h-4 w-4" />
                  Bulk import
                </Link>
              </Button>
            )}
            {can(actor.role, 'product.create') && (
              <Button asChild>
                <Link href="/admin/products/new">
                  <Plus className="h-4 w-4" />
                  Add SKU
                </Link>
              </Button>
            )}
          </>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No SKUs yet"
          description="Add your first product, or import your IndiaMART catalogue as a CSV."
          action={
            can(actor.role, 'product.create') ? (
              <Button asChild>
                <Link href="/admin/products/new">Add the first SKU</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ProductsTable
          products={items}
          caps={{
            'price.view': can(actor.role, 'price.view'),
            'product.publish': can(actor.role, 'product.publish'),
            'product.delete': can(actor.role, 'product.delete'),
            'product.update': can(actor.role, 'product.update'),
          }}
        />
      )}
    </>
  );
}
