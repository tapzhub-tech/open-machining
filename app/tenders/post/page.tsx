'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Building2, Landmark } from 'lucide-react';
import { toast } from 'sonner';
import type { Tender } from '../_lib/types';
import { TenderForm, type TenderFormResult } from '../_components/tender-form';
import { btn, cx } from '../_components/bits';
import { useTm } from '../_components/tm-provider';

function PostInner() {
  const tm = useTm();
  const router = useRouter();
  const sp = useSearchParams();
  const role = tm.role;
  const allowed: ('official' | 'private')[] = role === 'govt_buyer' ? ['official'] : role === 'private_buyer' ? ['private'] : role === 'admin' ? ['official', 'private'] : [];
  const requested = sp.get('mode') as 'official' | 'private' | null;
  const mode = requested && allowed.includes(requested) ? requested : allowed[0];

  if (!tm.ready) return <p className="text-slate-500">Loading…</p>;
  if (!allowed.length) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <Landmark className="h-6 w-6 text-blue-700" />
          <h2 className="mt-2 font-semibold text-slate-900">Government buyers</h2>
          <p className="mt-1 text-sm text-slate-600">
            Publicise a tender already published on CPPP, GeM, defence or a state portal. We match it to capable vendors and notify them neutrally — bids stay on your portal.
            You get aggregate reach counts and an outreach report for your file. Free.
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <Building2 className="h-6 w-6 text-blue-700" />
          <h2 className="mt-2 font-semibold text-slate-900">Private companies</h2>
          <p className="mt-1 text-sm text-slate-600">
            Post an RFQ — public or invite-only — invite matched vendors, answer clarifications once, and compare quotes that stay sealed until your deadline. Free.
          </p>
        </div>
        <div className="md:col-span-2">
          {tm.signedIn ? (
            <p className="text-sm text-slate-600">Posting is for buyer accounts. You are signed in as a {role?.replace('_', ' ')}. {tm.mode === 'demo' && 'Switch persona in the demo bar above.'}</p>
          ) : (
            <Link href="/tenders/signin" className={btn.primary}>Sign in as a buyer (or try the demo)</Link>
          )}
        </div>
      </div>
    );
  }

  async function onSubmit(r: TenderFormResult) {
    const res = await tm.call<{ tender: Tender }>('createTender', { mode, ...r });
    toast.success(
      r.draft ? 'Draft saved' : res.tender.moderation_status === 'approved' ? 'Published — matched vendors can now see it' : 'Submitted for review',
      { description: res.tender.moderation_status === 'pending' ? 'Our team reviews new buyers’ tenders, usually within a working day.' : undefined }
    );
    router.push(`/tenders/dashboard/tenders/${res.tender.id}`);
  }

  return (
    <>
      {allowed.length > 1 && (
        <div className="mb-4 inline-flex rounded-md border border-slate-300 bg-white p-0.5">
          {allowed.map((m) => (
            <Link key={m} href={`/tenders/post?mode=${m}`} className={cx('rounded px-3 py-1 text-sm', m === mode ? 'bg-slate-900 text-white' : 'text-slate-600')}>
              {m === 'official' ? 'Official tender' : 'Private RFQ'}
            </Link>
          ))}
        </div>
      )}
      <TenderForm key={mode} mode={mode} submitLabel={mode === 'official' ? 'Publicise tender' : 'Post RFQ'} onSubmit={onSubmit} />
    </>
  );
}

export default function PostPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Post a tender</h1>
      <p className="mb-5 mt-1 text-sm text-slate-600">Free for government and private buyers. Matched to manufacturers and contractors by capability — no paid ranking.</p>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <PostInner />
      </Suspense>
    </main>
  );
}
