import Link from 'next/link';
import { insightPublic } from '../_lib/server/public-data';
import type { makesDirectory } from '../_lib/insights';
import { Empty, LifecyclePill, SampleNotice } from '../_components/bits';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Approved makes in Indian tenders | Open Machining' };

export default async function MakesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { data, isSample } = await insightPublic<{ items: ReturnType<typeof makesDirectory> }>('makes', { q });
  const items = data?.items ?? [];
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Approved makes</h1>
      <p className="mb-4 mt-1 max-w-3xl text-sm text-slate-600">
        Brands and approved sources named in tender documents (extracted by document analysis). Manufacturers and authorised dealers can see which tenders specify their make.
      </p>
      {isSample && <div className="mb-4"><SampleNotice /></div>}
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search a brand or source…" className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <button className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Search</button>
      </form>
      {items.length ? (
        <div className="space-y-3">
          {items.map((m) => (
            <section key={m.make} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="font-semibold text-slate-900">{m.make} <span className="text-sm font-normal text-slate-500">· {m.tenders.length} tender{m.tenders.length > 1 ? 's' : ''}</span></h2>
              <ul className="mt-2 space-y-1.5 text-sm">
                {m.tenders.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-2">
                    <Link href={`/tenders/${t.id}`} className="text-slate-900 hover:text-blue-700">{t.title}</Link>
                    <span className="text-xs text-slate-500">{t.buyer}</span>
                    <LifecyclePill t={{ lifecycle: t.lifecycle, bid_end_at: null }} />
                    {t.winner && <span className="text-xs text-blue-700">won by {t.winner}</span>}
                  </li>
                ))}
              </ul>
              <Link href={`/tenders/all?make=${encodeURIComponent(m.make)}&life=open,under_evaluation,awarded`} className="mt-2 inline-block text-xs font-medium text-blue-700">Search tenders naming this make →</Link>
            </section>
          ))}
        </div>
      ) : (
        <Empty>No approved makes extracted yet. They appear as tender documents are analysed.</Empty>
      )}
    </main>
  );
}
