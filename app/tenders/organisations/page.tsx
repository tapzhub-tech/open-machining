import Link from 'next/link';
import { insightPublic } from '../_lib/server/public-data';
import type { organisationList } from '../_lib/insights';
import { formatINR } from '../_lib/format';
import { Empty, SampleNotice } from '../_components/bits';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Buyer organisations | Open Machining Tenders' };

export default async function OrganisationsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { data, isSample } = await insightPublic<{ items: ReturnType<typeof organisationList> }>('organisations', { q });
  const items = data?.items ?? [];
  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Buyer organisations</h1>
      <p className="mb-4 mt-1 text-sm text-slate-600">Ministries, departments, PSUs and companies issuing tenders — open tenders, awards and who wins.</p>
      {isSample && <div className="mb-4"><SampleNotice /></div>}
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search an organisation…" className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm" />
        <button className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Search</button>
      </form>
      {items.length ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2.5">Organisation</th><th className="px-4 py-2.5 text-right">Tenders</th><th className="px-4 py-2.5 text-right">Open</th><th className="px-4 py-2.5 text-right">Awarded</th><th className="px-4 py-2.5 text-right">Awarded value</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((o) => (
                <tr key={o.slug}>
                  <td className="px-4 py-2.5"><Link href={`/tenders/organisations/${o.slug}`} className="font-medium text-slate-900 hover:text-blue-700">{o.name}</Link></td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{o.total}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{o.open}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{o.awarded}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(o.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>No organisations found.</Empty>
      )}
    </main>
  );
}
