'use client';

import Link from 'next/link';
import { VendorHome } from '../_components/vendor-home';
import { BuyerHome } from '../_components/buyer-home';
import { btn } from '../_components/bits';
import { useTm } from '../_components/tm-provider';

export default function DashboardPage() {
  const tm = useTm();
  if (tm.role === 'manufacturer' || tm.role === 'contractor') return <VendorHome />;
  if (tm.role === 'govt_buyer' || tm.role === 'private_buyer') return <BuyerHome />;
  if (tm.isAdmin)
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <p className="text-slate-700">You are signed in as an Open Machining admin.</p>
        <Link href="/tenders/admin" className={`${btn.primary} mt-4`}>Open matchmaking console</Link>
      </div>
    );
  return null;
}
