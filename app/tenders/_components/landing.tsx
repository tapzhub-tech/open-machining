// Shared layout for SEO landing pages (state / process).
import Link from 'next/link';
import type { TenderFilters } from '../_lib/filters';
import { serializeFilters } from '../_lib/filters';
import { searchPublic } from '../_lib/server/public-data';
import { TenderCard } from './tender-card';
import { Empty, SampleNotice } from './bits';

export async function LandingList({ title, intro, filters, related }: { title: string; intro: string; filters: TenderFilters; related: { href: string; label: string }[] }) {
  const { items, total, isSample } = await searchPublic({ ...filters, life: ['open'] });
  const qs = serializeFilters({ ...filters }, {});
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">{title}</h1>
      <p className="mb-4 mt-2 max-w-3xl text-slate-600">{intro}</p>
      {isSample && <div className="mb-4"><SampleNotice /></div>}
      <div className="mb-3 flex items-center justify-between text-sm">
        <span className="font-semibold text-slate-900">{total.toLocaleString('en-IN')} open tender{total === 1 ? '' : 's'}</span>
        <Link href={`/tenders/all?${qs}`} className="font-medium text-blue-700">Refine with all filters →</Link>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {items.length ? <ul className="divide-y divide-slate-100">{items.map((t) => <TenderCard key={t.id} t={t} />)}</ul> : <div className="p-5"><Empty>No open tenders right now. Save a search to be alerted when one is published.</Empty></div>}
      </div>
      {related.length > 0 && (
        <nav className="mt-8 text-sm">
          <p className="mb-2 font-semibold text-slate-900">Related</p>
          <div className="flex flex-wrap gap-2">{related.map((r) => <Link key={r.href} href={r.href} className="rounded-full border border-slate-300 bg-white px-3 py-1 text-slate-700 hover:border-blue-400">{r.label}</Link>)}</div>
        </nav>
      )}
    </main>
  );
}
