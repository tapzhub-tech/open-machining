'use client';

import Link from 'next/link';
import { ROLE_LABELS } from '../_lib/taxonomy';
import { btn, cx, Pill } from '../_components/bits';
import { useTm } from '../_components/tm-provider';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const tm = useTm();

  if (!tm.ready) return <div className="mx-auto max-w-7xl px-4 py-16 text-center text-slate-500">Loading…</div>;
  if (!tm.signedIn) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">Sign in to open your dashboard</h1>
        <p className="mt-2 text-sm text-slate-600">Or explore every screen with sample data in demo mode.</p>
        <Link href="/tenders/signin" className={cx(btn.primary, 'mt-6')}>Sign in or explore the demo</Link>
      </div>
    );
  }
  if (tm.mode === 'live' && !tm.profile && !tm.isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">Finish setting up your account</h1>
        <Link href="/tenders/signin" className={cx(btn.primary, 'mt-6')}>Continue setup</Link>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{tm.profile?.org_name ?? tm.email}</p>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            Dashboard {tm.role && <Pill tone="blue">{ROLE_LABELS[tm.role]}</Pill>}
            {tm.profile?.verification_status === 'pending' && (tm.role === 'govt_buyer' || tm.role === 'private_buyer') && <Pill tone="amber">Verification pending</Pill>}
          </h1>
        </div>
        {(tm.role === 'govt_buyer' || tm.role === 'private_buyer') && (
          <Link href="/tenders/post" className={btn.primary}>{tm.role === 'govt_buyer' ? 'Publicise a tender' : 'Post an RFQ'}</Link>
        )}
      </div>
      {children}
    </main>
  );
}
