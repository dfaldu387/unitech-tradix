'use client';

import * as React from 'react';
import type { Unit } from '@/lib/types';

export interface RfqLine {
  product_id: string;
  slug: string;
  name: string;
  category: string;
  grade: string | null;
  size: string | null;
  image: string | null;
  unit: Unit;
  quantity: number;
  moq: number;
}

interface RfqContextValue {
  lines: RfqLine[];
  count: number;
  isOpen: boolean;
  hydrated: boolean;
  open: () => void;
  close: () => void;
  setOpen: (v: boolean) => void;
  add: (line: Omit<RfqLine, 'quantity'> & { quantity?: number }) => void;
  remove: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  setUnit: (productId: string, unit: Unit) => void;
  clear: () => void;
  has: (productId: string) => boolean;
}

const RfqContext = React.createContext<RfqContextValue | null>(null);
const STORAGE_KEY = 'utx.rfq.v1';

export function RfqProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = React.useState<RfqLine[]>([]);
  const [isOpen, setOpen] = React.useState(false);
  const [hydrated, setHydrated] = React.useState(false);

  // Restore after mount so the server and first client render agree.
  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setLines(parsed);
      }
    } catch {
      /* corrupt or unavailable storage — start empty */
    }
    setHydrated(true);
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      /* quota or private mode — the cart still works for this session */
    }
  }, [lines, hydrated]);

  const add = React.useCallback<RfqContextValue['add']>((line) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.product_id === line.product_id);
      const qty = line.quantity ?? line.moq ?? 1;
      if (existing) {
        return prev.map((l) =>
          l.product_id === line.product_id ? { ...l, quantity: l.quantity + qty } : l,
        );
      }
      return [...prev, { ...line, quantity: qty }];
    });
  }, []);

  const value = React.useMemo<RfqContextValue>(
    () => ({
      lines,
      count: lines.length,
      isOpen,
      hydrated,
      open: () => setOpen(true),
      close: () => setOpen(false),
      setOpen,
      add,
      remove: (id) => setLines((p) => p.filter((l) => l.product_id !== id)),
      setQuantity: (id, quantity) =>
        setLines((p) =>
          p.map((l) =>
            l.product_id === id ? { ...l, quantity: Math.max(0.01, quantity) } : l,
          ),
        ),
      setUnit: (id, unit) =>
        setLines((p) => p.map((l) => (l.product_id === id ? { ...l, unit } : l))),
      clear: () => setLines([]),
      has: (id) => lines.some((l) => l.product_id === id),
    }),
    [lines, isOpen, hydrated, add],
  );

  return <RfqContext.Provider value={value}>{children}</RfqContext.Provider>;
}

export function useRfq() {
  const ctx = React.useContext(RfqContext);
  if (!ctx) throw new Error('useRfq must be used inside <RfqProvider>');
  return ctx;
}
