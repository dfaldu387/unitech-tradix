'use client';

import { LogOut } from 'lucide-react';
import { signOut } from '@/actions/auth';

export function SignOutButton() {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-steel-400 transition-colors hover:bg-white/5 hover:text-steel-100"
      >
        <LogOut className="h-4 w-4 shrink-0 text-steel-500" />
        Sign out
      </button>
    </form>
  );
}
