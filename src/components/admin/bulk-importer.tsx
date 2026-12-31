'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import Papa from 'papaparse';
import {
  AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, Upload, X,
} from 'lucide-react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { commitImport, previewImport, type ImportPreviewRow, type ImportRow } from '@/actions/products';
import { cn } from '@/lib/utils';

const TEMPLATE_HEADERS = [
  'name', 'category', 'grade', 'size', 'packaging', 'moq', 'unit',
  'price', 'stock_status', 'stock_qty', 'hsn_code', 'image_url',
  'datasheet_url', 'description',
];

const SAMPLE = [
  'Unitech Shield 6013 Welding Electrode — 4.00 mm,Welding Electrodes,AWS A5.1 E6013,4.00 mm,5 kg carton,25,kg,88,In Stock,640,83112000,/products/e6013.svg,,All-position rutile electrode',
  'Unitech MIG ER70S-6 Copper-Coated Wire — 1.00 mm,MIG Wire,AWS A5.18 ER70S-6,1.00 mm,15 kg spool,15,spool,99,Low Stock,180,72230091,/products/mig-wire.svg,,Copper-coated solid wire',
];

/**
 * Drag-and-drop catalogue import.
 *
 * Two-phase on purpose: the file is validated server-side and shown as a
 * preview table before a single row is written. Validation runs again inside
 * the commit action, so the preview cannot be bypassed by posting straight to
 * the second step.
 */
export function BulkImporter() {
  const router = useRouter();
  const [rows, setRows] = React.useState<ImportRow[]>([]);
  const [preview, setPreview] = React.useState<ImportPreviewRow[] | null>(null);
  const [fileName, setFileName] = React.useState('');
  const [dragging, setDragging] = React.useState(false);
  const [pending, startTransition] = React.useTransition();
  const inputRef = React.useRef<HTMLInputElement>(null);

  const validCount = preview?.filter((r) => r.ok).length ?? 0;
  const errorCount = (preview?.length ?? 0) - validCount;

  function handleFile(file: File) {
    setFileName(file.name);

    const finish = (parsed: ImportRow[]) => {
      if (parsed.length === 0) {
        toast.error('That file has no rows we could read.');
        return;
      }
      setRows(parsed);
      startTransition(async () => {
        const res = await previewImport(parsed);
        if (!res.ok) { toast.error(res.error); return; }
        setPreview(res.data);
      });
    };

    if (file.name.toLowerCase().endsWith('.json')) {
      void file.text().then((text) => {
        try {
          const data = JSON.parse(text);
          finish(Array.isArray(data) ? data : [data]);
        } catch {
          toast.error('That JSON file could not be parsed.');
        }
      });
      return;
    }

    Papa.parse<ImportRow>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim().toLowerCase().replace(/\s+/g, '_'),
      complete: (result) => finish(result.data),
      error: () => toast.error('That CSV could not be parsed.'),
    });
  }

  function commit() {
    startTransition(async () => {
      const res = await commitImport(rows);
      if (!res.ok) { toast.error(res.error); return; }
      toast.success(`Imported ${res.data.imported} SKUs`, {
        description: res.data.skipped ? `${res.data.skipped} rows skipped.` : 'All rows valid.',
      });
      clear();
      router.refresh();
    });
  }

  function clear() {
    setRows([]);
    setPreview(null);
    setFileName('');
    if (inputRef.current) inputRef.current.value = '';
  }

  function downloadTemplate() {
    const csv = [TEMPLATE_HEADERS.join(','), ...SAMPLE].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'unitech-tradex-import-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4 text-ember-600" />
            Bulk catalogue import
          </CardTitle>
          <CardDescription className="mt-1.5">
            Drop a CSV or JSON export — from IndiaMART, a price list, or your own sheet.
            Rows match on <code className="rounded bg-muted px-1 text-[11px]">slug</code>, so
            re-importing updates rather than duplicates.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={downloadTemplate}>
          <Download className="h-3.5 w-3.5" />
          Template
        </Button>
      </CardHeader>

      <CardContent className="space-y-4">
        {!preview && (
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleFile(file);
            }}
            className={cn(
              'flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors',
              dragging ? 'border-ember-500 bg-ember-50' : 'border-border bg-muted/30',
            )}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-background shadow-sm">
              {pending ? (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              ) : (
                <Upload className="h-5 w-5 text-muted-foreground" />
              )}
            </div>
            <div>
              <p className="text-sm font-medium">
                {pending ? 'Validating…' : 'Drop your CSV or JSON here'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Columns: {TEMPLATE_HEADERS.slice(0, 6).join(', ')}…
              </p>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
              }}
            />
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => inputRef.current?.click()}
            >
              Choose a file
            </Button>
          </div>
        )}

        {preview && (
          <>
            <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 px-4 py-3">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate text-sm font-medium">{fileName}</span>
              <Badge variant="success" className="gap-1">
                <CheckCircle2 className="h-3 w-3" />
                {validCount} ready
              </Badge>
              {errorCount > 0 && (
                <Badge variant="danger" className="gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  {errorCount} with problems
                </Badge>
              )}
              <Button variant="ghost" size="icon-sm" onClick={clear} className="ml-auto" aria-label="Discard">
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="max-h-[420px] overflow-auto rounded-lg border scrollbar-thin">
              <Table>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead className="min-w-[240px]">Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Grade</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.map((row) => (
                    <TableRow key={row.row} className={row.ok ? '' : 'bg-red-50/60'}>
                      <TableCell className="tnum text-xs text-muted-foreground">{row.row}</TableCell>
                      <TableCell className="text-xs font-medium">
                        <p className="line-clamp-1">{row.raw.name || <em>missing</em>}</p>
                        {!row.ok && (
                          <p className="mt-1 text-[11px] font-normal leading-snug text-destructive">
                            {row.errors.join(' ')}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">{row.raw.category ?? '—'}</TableCell>
                      <TableCell className="text-xs">{row.raw.grade ?? '—'}</TableCell>
                      <TableCell className="tnum text-right text-xs">{row.raw.price ?? '—'}</TableCell>
                      <TableCell>
                        {row.ok ? (
                          <Badge variant="success">Ready</Badge>
                        ) : (
                          <Badge variant="danger">Fix</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-end gap-3">
              <Button variant="outline" onClick={clear} disabled={pending}>
                Discard
              </Button>
              <Button onClick={commit} disabled={pending || validCount === 0}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Import {validCount} {validCount === 1 ? 'SKU' : 'SKUs'}
                {errorCount > 0 && ` (skip ${errorCount})`}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
