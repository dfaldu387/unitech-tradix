import Link from 'next/link';
import { PackageX } from 'lucide-react';

import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-5 px-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
        <PackageX className="h-7 w-7 text-muted-foreground" />
      </div>
      <div className="max-w-md">
        <h1 className="text-2xl font-bold tracking-tight">We could not find that page</h1>
        <p className="mt-2 text-muted-foreground">
          The SKU may have been renamed or withdrawn. Search the catalogue — we stock more
          grades than we list.
        </p>
      </div>
      <div className="flex gap-3">
        <Button asChild>
          <Link href="/products">Browse catalogue</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    </div>
  );
}
