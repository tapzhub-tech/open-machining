import Link from 'next/link';
import { parseFilters, serializeFilters, PAGE_SIZE } from '../_lib/filters';
import { searchPublic, lastCrawl, insightPublic } from '../_lib/server/public-data';
import type { Tender } from '../_lib/types';
import { SOURCES } from '../_lib/sources';
import { formatDateTime } from '../_lib/format';
import { SearchFilters } from '../_components/search-filters';
import { TenderCard } from '../_components/tender-card';
import { Empty, SampleNotice } from '../_components/bits';

export const dynamic = 'force-dynamic';

const DEFAULTS = { life: ['open'] };

export const metadata = { title: 'All tenders in India | Open Machining' };

export default async function AllTendersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const filters = parseFilters(sp, DEFAULTS);
  const looksLikeId = !!filters.q && /\d/.test(filters.q) && filters.q.replace(/[^A-Za-z0-9]/g, '').length >= 6 && !/\s/.test(filters.q.trim());
  const [{ items, total, isSample, page, error }, run, exact] = await Promise.all([
    searchPublic(filters),
    lastCrawl(),
    looksLikeId ? insightPublic<{ items: Tender[] }>('lookup', { id: filters.q }) : Promise.resolve({ data: null, isSample: false }),
  ]);
  const exactItems = exact.data?.items ?? [];
  const qs = serializeFilters({ ...filters, page: undefined }, DEFAULTS);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => `/tenders/all?${serializeFilters({ ...filters, page: p }, DEFAULTS)}`;
  const crawled = SOURCES.filter((s) => s.access === 'crawl').length;

  return (
    <main>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">All Tenders</h1>
          <p className="mt-1 max-w-3xl text-slate-600">
            Government, PSU, defence, railway and private tenders across India — filter by process, material, state, value, EMD and MSE benefits.
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {isSample && (
          <div className="mb-4">
            <SampleNotice />
          </div>
        )}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-40 max-h-[calc(100vh-11rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white px-4 py-1 shadow-sm">
              <div id="tm-filter-rail" />
            </div>
          </aside>
          <section>
            <SearchFilters filters={filters} total={total} basePath="/tenders/all" />
            {exactItems.length > 0 && (
              <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
                <p className="font-semibold">Exact tender ID match</p>
                {exactItems.map((t) => <p key={t.id}><Link href={`/tenders/${t.id}`} className="underline">{t.portal_tender_id} — {t.title}</Link> ({t.buyer})</p>)}
              </div>
            )}
            {error && <p className="mb-4 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              {items.length ? (
                <ul className="divide-y divide-slate-100">
                  {items.map((t) => (
                    <TenderCard key={t.id} t={t} from={qs} />
                  ))}
                </ul>
              ) : (
                <div className="p-5">
                  <Empty>No tenders match these filters. Try removing a filter or widening the dates.</Empty>
                </div>
              )}
            </div>
            {pages > 1 && (
              <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pagination">
                {page > 1 ? <Link href={pageHref(page - 1)} className="font-medium text-blue-700">← Previous</Link> : <span />}
                <span className="text-slate-500">
                  Page {page} of {pages.toLocaleString('en-IN')}
                </span>
                {page < pages ? <Link href={pageHref(page + 1)} className="font-medium text-blue-700">Next →</Link> : <span />}
              </nav>
            )}
            <details className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
              <summary className="cursor-pointer font-semibold text-slate-900">Coverage & sources</summary>
              <p className="mt-2">
                {crawled} source crawled automatically (GeM){run ? `, last run ${formatDateTime(run.started_at)} — ${run.ok ? `${run.fetched} bids read, ${run.inserted} new` : 'failed'}` : ''}. CPPP, defence, state and PSU portals are added by staff import
                because they require a CAPTCHA or disallow crawlers. Buyers can also list tenders directly.{' '}
                <Link href="/tenders/sources" className="font-medium text-blue-700">See all {SOURCES.length} sources →</Link>
              </p>
            </details>
          </section>
        </div>
      </div>
    </main>
  );
}
