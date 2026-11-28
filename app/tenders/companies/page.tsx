import Link from 'next/link';
import { insightPublic } from '../_lib/server/public-data';
import type { CompanySummary } from '../_lib/insights';
import { formatDate, formatINR } from '../_lib/format';
import { Empty, SampleNotice } from '../_components/bits';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Bidder companies and win rates | Open Machining' };

export default async function CompaniesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { data, isSample } = await insightPublic<{ items: CompanySummary[] }>('companies', { q });
  const items = data?.items ?? [];
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Companies</h1>
      <p className="mb-4 mt-1 max-w-3xl text-sm text-slate-600">Track records built from public tender results: bids, wins, win rate and value won. A win means awarded, or L1 where the award is not yet published.</p>
      {isSample && <div className="mb-4"><SampleNotice what="results" /></div>}
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search a company…" className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <button className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Search</button>
      </form>
      {items.length ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-2.5">Company</th><th className="px-4 py-2.5 text-right">Bids</th><th className="px-4 py-2.5 text-right">Wins</th><th className="px-4 py-2.5 text-right">Win rate</th><th className="px-4 py-2.5 text-right">Value won</th><th className="px-4 py-2.5">Sectors</th><th className="px-4 py-2.5">Last seen</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((c) => (
                <tr key={c.slug}>
                  <td className="px-4 py-2.5"><Link href={`/tenders/companies/${c.slug}`} className="font-medium text-slate-900 hover:text-blue-700">{c.name}</Link></td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{c.bids}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{c.wins}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{Math.round(c.winRate * 100)}%</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(c.wonValue)}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{c.sectors.join(', ')}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{formatDate(c.lastSeen, '—')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No companies found. Track records appear as tender results are published.</Empty>
      )}
    </main>
  );
}
