'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useTm } from './tm-provider';

// Signed-in users don't need the introduction: their home is the dashboard.
export function HomeGate() {
  const tm = useTm();
  const router = useRouter();
  useEffect(() => {
    if (tm.ready && tm.signedIn && tm.role) router.replace(tm.role === 'admin' ? '/tenders/admin' : '/tenders/dashboard');
  }, [tm.ready, tm.signedIn, tm.role, router]);
  return null;
}
