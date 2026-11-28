import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { parseFilters, serializeFilters, PAGE_SIZE } from '../_lib/filters';
import { searchPublic } from '../_lib/server/public-data';
import { formatDate, formatINR } from '../_lib/format';
import { SearchFilters } from '../_components/search-filters';
import { Empty, SampleNotice, SourceChip } from '../_components/bits';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tender results & awarded values | Open Machining' };

const DEFAULTS = { life: ['awarded'], sort: 'newest' as const };

export default async function ResultsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = parseFilters(await searchParams, DEFAULTS);
  const { items, total, isSample, page } = await searchPublic(filters);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => `/tenders/results?${serializeFilters({ ...filters, page: p }, DEFAULTS)}`;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Past Results</h1>
      <p className="mb-4 mt-1 max-w-3xl text-sm text-slate-600">
        Awarded tenders with L1 and awarded values for estimating. Only public award information (official result notices, or results recorded by the buyer) is shown, always with its source.
      </p>
      {isSample && <div className="mb-4"><SampleNotice what="results" /></div>}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">
          <div className="sticky top-40 max-h-[calc(100vh-11rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white px-4 py-1 shadow-sm">
            <div id="tm-filter-rail" />
          </div>
        </aside>
        <section>
          <SearchFilters filters={filters} total={total} basePath="/tenders/results" defaults={DEFAULTS} />
          {items.length ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Tender</th>
                    <th className="px-4 py-2.5">Award date</th>
                    <th className="px-4 py-2.5 text-right">Estimate</th>
                    <th className="px-4 py-2.5 text-right">Awarded / L1</th>
                    <th className="px-4 py-2.5 text-right">vs est.</th>
                    <th className="px-4 py-2.5 text-right">Bidders</th>
                    <th className="px-4 py-2.5">Awarded to</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((t) => {
                    const won = t.awarded_value ?? t.l1_value;
                    const pct = t.value && won ? ((won - t.value) / t.value) * 100 : null;
                    return (
                      <tr key={t.id} className="align-top">
                        <td className="max-w-sm px-4 py-3">
                          <Link href={`/tenders/${t.id}`} className="font-medium text-slate-900 hover:text-blue-700">{t.title}</Link>
                          <p className="mt-0.5 text-xs text-slate-500">{t.buyer}</p>
                          <div className="mt-1 flex items-center gap-2"><SourceChip t={t} />
                            {t.result_source_url && <a href={t.result_source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-xs text-blue-700">source <ExternalLink className="h-3 w-3" /></a>}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatDate(t.award_date, '—')}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatINR(t.value || null)}</td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatINR(won)}</td>
                        <td className={`px-4 py-3 text-right tabular-nums ${pct !== null && pct < 0 ? 'text-emerald-700' : 'text-slate-700'}`}>{pct === null ? '—' : `${pct.toFixed(1)}%`}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{t.bidder_count ?? '—'}</td>
                        <td className="px-4 py-3 text-slate-700">{t.awarded_to ?? t.l1_bidder ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>No results match these filters yet.</Empty>
          )}
          {pages > 1 && (
            <nav className="mt-4 flex items-center justify-between text-sm">
              {page > 1 ? <Link href={pageHref(page - 1)} className="font-medium text-blue-700">← Previous</Link> : <span />}
              <span className="text-slate-500">Page {page} of {pages}</span>
              {page < pages ? <Link href={pageHref(page + 1)} className="font-medium text-blue-700">Next →</Link> : <span />}
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
