import { redirect } from 'next/navigation';
import { Warehouse } from 'lucide-react';

import { EmptyState } from '@/components/admin/empty-state';
import { PageHeader } from '@/components/admin/page-header';
import { StockTable } from '@/components/admin/stock-table';
import { getActor, toDbActor } from '@/lib/auth';
import { getProducts } from '@/lib/data';
import { can, redactProducts } from '@/lib/permissions';

export const metadata = { title: 'Stock Control' };

export default async function StockPage() {
  const actor = await getActor();
  if (!can(actor.role, 'stock.update')) redirect('/admin');

  const { items } = await getProducts(
    { perPage: 500, includeDrafts: true, sort: 'relevance' },
    toDbActor(actor),
  );

  // Strip pricing before it is serialised into the RSC payload. StockTable is a
  // Client Component, so whatever it receives lands in the page source — for a
  // Warehouse user that must contain no price, range or visibility rule.
  const products = redactProducts(items, actor.role);

  return (
    <>
      <PageHeader
        title="Stock Control"
        description="Set status and quantity per SKU. Each row saves on its own, so a stock-take can be entered as you walk the racks."
      />

      {products.length === 0 ? (
        <EmptyState
          icon={Warehouse}
          title="Nothing to count"
          description="No SKUs are in the catalogue yet."
        />
      ) : (
        <StockTable products={products} />
      )}
    </>
  );
}
