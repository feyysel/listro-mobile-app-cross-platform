'use client';

import { useEffect, useState } from 'react';

const BRANCH_KEY = 'listro_branch';
export const BRANCH_EVENT = 'listro:branch';

export function getSelectedBranchId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(BRANCH_KEY)?.trim() || null;
}

export function setSelectedBranchId(branchId: string | null): void {
  if (typeof window === 'undefined') return;
  if (branchId) window.localStorage.setItem(BRANCH_KEY, branchId);
  else window.localStorage.removeItem(BRANCH_KEY);
  window.dispatchEvent(new Event(BRANCH_EVENT));
}

export function clearSelectedBranch(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(BRANCH_KEY);
}

export function useSelectedBranchId(): string | null {
  const [branchId, setBranchId] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setBranchId(getSelectedBranchId());
    sync();
    window.addEventListener(BRANCH_EVENT, sync);
    return () => window.removeEventListener(BRANCH_EVENT, sync);
  }, []);

  return branchId;
}

export function useBranchRefresh(callback: () => void): void {
  useEffect(() => {
    const handle = () => callback();
    window.addEventListener(BRANCH_EVENT, handle);
    return () => window.removeEventListener(BRANCH_EVENT, handle);
  }, [callback]);
}
