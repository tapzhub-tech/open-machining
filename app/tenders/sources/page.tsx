import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { ACCESS_LABELS, SOURCES, type TenderSource } from '../_lib/sources';
import { lastCrawl, openCountsBySource } from '../_lib/server/public-data';
import { formatDateTime } from '../_lib/format';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tender sources in India | Open Machining' };

const GROUPS: TenderSource['group'][] = ['National', 'Defence', 'Railways', 'PSU', 'State / UT'];

export default async function SourcesPage() {
  const [run, counts] = await Promise.all([lastCrawl(), openCountsBySource()]);
  const byAccess = (a: keyof typeof ACCESS_LABELS) => SOURCES.filter((s) => s.access === a).length;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-700">Coverage</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">Every Indian tender source, in one place</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        All {SOURCES.length} portals Open Machining tracks, with links to the official sites and exactly how each one reaches this platform. India only.
        Open Machining respects each portal&apos;s robots.txt and never bypasses CAPTCHAs.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(ACCESS_LABELS) as (keyof typeof ACCESS_LABELS)[]).map((a) => (
          <div key={a} className="rounded-lg border border-slate-200 bg-white p-4">
            <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ring-1 ${ACCESS_LABELS[a].tone}`}>{ACCESS_LABELS[a].label}</span>
            <p className="mt-2 text-2xl font-bold text-slate-900">{byAccess(a)}</p>
            <p className="text-xs text-slate-500">{ACCESS_LABELS[a].help}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
        <p>
          <span className="font-semibold text-slate-900">GeM crawler: </span>
          {run
            ? `${run.ok ? 'Last run' : 'Last attempt failed'} ${formatDateTime(run.started_at)} — ${run.fetched} bids read, ${run.inserted} new, ${run.updated} updated, ${run.corrigenda} date changes. ${run.ok ? '' : run.message ?? ''}`
            : 'Not run yet. It runs daily from an Indian server region once deployed.'}
        </p>
        <p className="mt-1">
          Open tenders by source:{' '}
          {Object.entries(counts)
            .filter(([, n]) => n > 0)
            .map(([s, n]) => `${s.toUpperCase()} ${n.toLocaleString('en-IN')}`)
            .join(' · ') || 'none yet'}
          .
        </p>
      </div>

      {GROUPS.map((g) => (
        <section key={g} className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-slate-900">{g}</h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Portal</th>
                  <th className="px-4 py-2.5">Covers</th>
                  <th className="px-4 py-2.5">How we get tenders</th>
                  <th className="px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {SOURCES.filter((s) => s.group === g).map((s) => (
                  <tr key={s.id} className="align-top">
                    <td className="px-4 py-3">
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline">
                        {s.name} <ExternalLink className="h-3 w-3" />
                      </a>
                      <p className="mt-0.5 break-all font-mono text-[11px] text-slate-400">{s.url.replace(/^https?:\/\//, '')}</p>
                      {s.software && <p className="text-xs text-slate-500">{s.software}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{s.covers}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium ring-1 ${ACCESS_LABELS[s.access].tone}`}>{ACCESS_LABELS[s.access].label}</span>
                    </td>
                    <td className="max-w-sm px-4 py-3 text-xs text-slate-500">
                      {s.note}
                      {s.verified && <span className="mt-1 block text-slate-600">Checked: {s.verified}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <p className="mt-8 text-sm text-slate-500">
        Buyer on one of these portals? <Link href="/tenders/post" className="font-medium text-blue-700">Publicise your tender to capable vendors</Link> — free, and bids stay on your official portal.
        Spotted a wrong link? <Link href="/contact" className="font-medium text-blue-700">Tell us</Link>.
      </p>
    </main>
  );
}
