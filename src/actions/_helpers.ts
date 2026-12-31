import 'server-only';

import { z } from 'zod';
import { PermissionError } from '@/lib/permissions';
import type { ActionResult } from '@/lib/types';

/**
 * Wraps a Server Action body so every mutation returns the same shape and a
 * thrown PermissionError becomes a readable message instead of a 500.
 */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (err) {
    if (err instanceof PermissionError) {
      return { ok: false, error: err.message };
    }
    if (err instanceof z.ZodError) {
      const flat = z.flattenError(err);
      return {
        ok: false,
        error: 'Please correct the highlighted fields.',
        fieldErrors: flat.fieldErrors as Record<string, string[]>,
      };
    }
    const message = err instanceof Error ? err.message : 'Something went wrong.';
    // Postgres "insufficient privilege" — an RLS policy refused the write.
    if (/42501|row-level security|insufficient/i.test(message)) {
      return { ok: false, error: 'The database refused this change for your role.' };
    }
    return { ok: false, error: message };
  }
}

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function fail(error: string, fieldErrors?: Record<string, string[]>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}
